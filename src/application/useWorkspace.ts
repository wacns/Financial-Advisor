import { normalizeWorkspace } from "../domain/model.ts";
import { syncWidgets } from "../platform/files";
import { useCallback, useEffect, useRef, useState } from "react";
import { client } from "./client.ts";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import type { NotificationStatus } from "../notifications.ts";
import type { FreshStart } from "../domain/fresh.ts";
import type { Settings, Workspace } from "../domain/types.ts";
import type { EntryInput } from "./workspace.ts";
import { errorMessage, field, must } from "../guards.ts";
import * as runtime from "../platform/runtime";
import { demoState } from "../finance.ts";
import { LANGUAGE_STORAGE_KEY, displayLanguage } from "../locale.ts";
import { signInError } from "../service-errors.ts";
import { say } from "../sentences.ts";
import { fullDate } from "./plans.ts";
import { translate } from "./appearance.tsx";
import { createNotifications } from "../notifications.ts";
import { finishNativeAuth } from "../auth.ts";
import { newWorkspace } from "./workspace.ts";
import { aiOptions } from "./assistantClient.ts";
import { check, entryStep, planStep, sameData, undoStep, wholeStep } from "./sync-changes.ts";
import type { Step } from "./sync-changes.ts";
import { changeName, noticeAfter, noticeWhenSaved, reportNotice, unsavedText } from "./sync-notices.ts";
import type { Notice } from "./sync-notices.ts";
import { createCopies } from "./sync-copy.ts";
import { forgetForms } from "./formState.ts";
import { cloudServer, demoServer } from "./sync-servers.ts";
import { NotReached } from "./sync.ts";
import type { Clock, Report, SyncState } from "./sync.ts";
import { createWorkspaces } from "./sync-workspaces.ts";
import type { Opened } from "./sync-workspaces.ts";
type PushState = Pick<NotificationStatus, "supported" | "enabled" | "busy"> &
  Partial<NotificationStatus>;
export type WorkspaceController = ReturnType<typeof useWorkspace>;
/** How long a sign-out waits for changes that are still on their way. */
const signOutPatience = 5000;
/** How long starting fresh waits for the server to answer. */
const freshPatience = 15_000;
const clock: Clock = {
  now: () => Date.now(),
  later(ms, run) {
    const timer = setTimeout(run, ms);
    return () => clearTimeout(timer);
  },
};
/** The changes behind the screens go on when these are drawn from the start after a failure. */
const workspaces = createWorkspaces({
  cloud: (owner) => cloudServer(must(client, "Supabase client"), owner),
  demo: () => demoServer(runtime.preferences),
  store: runtime.unsavedStore,
  // Nothing is read before a workspace opens, which is after the app was unlocked.
  copies: runtime.copyStore && createCopies(runtime.copyStore, clock),
  clock,
  uuid: () => crypto.randomUUID(),
});
/** Which workspace a route belongs to. The pages of one workspace share what was loaded. */
const spaceOf = (route: string) =>
  route.startsWith("demo/") ? "demo" : route.startsWith("app/") ? "app" : "none";
const t = (text: string) => translate(text, displayLanguage());
/** Whether undoDelete can take a command back: all that delete a record or an item of a project. */
export const isDelete = (kind: string) => kind.startsWith("delete") || kind === "projectDeleteItem";
/** An empty workspace for the sign-in screen, which stays in the language used until then. */
const signedOutState = (previous: Workspace) =>
  newWorkspace(previous.settings.language);
/** Who is signed in, by the service. Without a connection, the one whose workspace is open stays. */
async function signedInUser(auth: SupabaseClient["auth"]): Promise<User | null> {
  const { data, error } = await auth.getUser();
  if (data.user) return data.user;
  if (field(error, "name") !== "AuthRetryableFetchError") return null;
  const { session } = (await auth.getSession()).data,
    open = workspaces.person();
  if (session && open?.owner === session.user.id && open.sync.snapshot().workspace)
    return session.user;
  throw signInError(error);
}
export function useWorkspace(startLanguage: Settings["language"]) {
  const [route, setRoute] = useState(runtime.currentRoute),
    [ready, setReady] = useState(false),
    // The space whose workspace is on screen, or null while there is none.
    [loaded, setLoaded] = useState<string | null>(null),
    // Counts the times another person signed in while a workspace was open.
    [people, setPeople] = useState(0);
  // Screens can render once more while navigation is pending after sign-out.
  const [state, setState] = useState(() => newWorkspace(startLanguage)),
    [sync, setSync] = useState<SyncState>("saved"),
    [unsaved, setUnsaved] = useState(() => workspaces.unsaved() > 0),
    [user, setUser] = useState<User | null>(null),
    [notice, showNotice] = useState<Notice | null>(null),
    [signingOut, setSigningOut] = useState(false);
  const [push, setPush] = useState<PushState>({
    supported: runtime.native,
    enabled: false,
    busy: false,
  });
  const identity = useRef<User | null>(null),
    stateRef = useRef(state),
    noticeRef = useRef(notice),
    // The workspace on screen, and whose it is or will be.
    shown = useRef<Opened | null>(null),
    owner = useRef<string | null>(null),
    // The person in the session, as last told by the sign-in service.
    session = useRef<string | null>(null),
    leaving = useRef(false),
    // Counts the workspaces opened, to tell an answer that is out of date.
    generation = useRef(0),
    loadedRoute = useRef<string | null>(null);
  const lastLanguage = useRef(startLanguage),
    { language } = state.settings;
  useEffect(() => {
    if (language === lastLanguage.current) return;
    lastLanguage.current = language;
    // Only the next start needs it, so the workspace works on if the device can't save it.
    runtime.preferences.set(LANGUAGE_STORAGE_KEY, language).catch(() => {});
  }, [language]);
  const putNotice = useCallback((next: Notice | null) => {
    noticeRef.current = next;
    showNotice(next);
  }, []);
  /**
   * Shows a notice beside a problem that is still there. A minor one gives way to it.
   * It is translated here: the dictionary does not know two texts together.
   */
  const tell = useCallback(
    (next: Notice, minor = false) =>
      putNotice(noticeAfter(noticeRef.current, { ...next, text: t(next.text) }, minor)),
    [putNotice],
  );
  const setNotice = useCallback(
      (next: Notice | null) => (next ? tell(next) : putNotice(null)),
      [tell, putNotice],
    ),
    setMessage = useCallback(
      (text: string | undefined) => setNotice(text ? { text, tone: "good" } : null),
      [setNotice],
    ),
    tellProblem = useCallback(
      (error: unknown) =>
        tell({
          text: errorMessage(error) || "The request could not be completed. Please try again.",
          tone: "problem",
        }),
      [tell],
    ),
    retry = useCallback(() => workspaces.wake(shown.current), []);
  const space = spaceOf(route),
    demo = space === "demo";
  const notifyRef = useRef<ReturnType<typeof createNotifications> | null>(null);
  if (!notifyRef.current)
    notifyRef.current = createNotifications({
      native: runtime.native,
      platform: runtime.platform,
      preferences: runtime.preferences,
      getMessaging: runtime.getMessaging,
      client,
      getUser: () => identity.current,
      onChange: setPush,
      onNavigate: (page) => runtime.navigate(`app/${page}`),
      onMessage: setMessage,
    });
  const notifications = notifyRef.current;
  const navigate = useCallback(
    (page: string) => runtime.navigate(`${demo ? "demo" : "app"}/${page}`),
    [demo],
  );
  const draw = useCallback((opened: Opened) => {
      const { workspace, sync } = opened.sync.snapshot();
      if (workspace) {
        stateRef.current = workspace;
        setState(workspace);
      }
      setSync(sync);
      setUnsaved(workspaces.unsaved() > 0);
    }, []),
    /** Takes a workspace off the screen, with what a notice says about it. */
    clear = useCallback(() => {
      if (shown.current) putNotice(null);
      shown.current = null;
      owner.current = null;
      setLoaded(null);
      identity.current = null;
      setUser(null);
      stateRef.current = signedOutState(stateRef.current);
      setState(stateRef.current);
      setSync("saved");
      setUnsaved(workspaces.unsaved() > 0);
      notifications.reset();
    }, [notifications, putNotice]);
  useEffect(
    () => runtime.subscribeRoutes(() => setRoute(runtime.currentRoute())),
    [],
  );
  const hear = useCallback(
    (report: Report) => {
      const next = reportNotice(report, t, retry);
      if (report.type === "over") {
        // The server ended the session of a workspace that was opened from the copy.
        clear();
        runtime.navigate("login");
      }
      if (report.type === "saved") putNotice(noticeWhenSaved(noticeRef.current, next));
      else tell(next);
    },
    [clear, putNotice, tell, retry],
  );
  useEffect(
    () =>
      workspaces.listen({
        changed(from) {
          setUnsaved(workspaces.unsaved() > 0);
          if (from === shown.current) draw(from);
        },
        told(from, report) {
          if (from !== shown.current) return false;
          hear(report);
          return true;
        },
      }),
    [draw, hear],
  );
  // Where nothing encrypted can keep them, closing the page would lose what is not saved yet.
  useEffect(
    () =>
      unsaved
        ? runtime.guardClose(() =>
            tell({
              text: "Some changes are not saved yet. Close again to leave without them.",
              tone: "problem",
              passing: true,
            }),
          )
        : undefined,
    [unsaved, tell],
  );
  useEffect(() => {
    let active = true;
    runtime
      .finishRedirect(client)
      .catch((error: unknown) => {
        if (active) tellProblem(error);
      })
      .finally(() => {
        if (active) {
          setRoute(runtime.currentRoute());
          setReady(true);
        }
      });
    const stopActive = runtime.subscribeActive((active) => {
      if (active) retry();
      else workspaces.putAway();
      // In a browser the client looks after its session itself, and these calls would end that.
      if (!client || !runtime.native) return;
      if (active) {
        client.auth.startAutoRefresh();
        if (identity.current) notifications.restore();
      } else client.auth.stopAutoRefresh();
    });
    const stopOnline = runtime.subscribeOnline(retry);
    const stopLinks = runtime.subscribeAuthLinks(async (url) => {
      try {
        await finishNativeAuth(client, url);
        runtime.navigate("app/overview");
      } catch (error) {
        if (active) tellProblem(error);
      }
    });
    // The client waits for this function, so nothing here may wait for the client.
    const subscription = client?.auth.onAuthStateChange((event, next) => {
      const here = spaceOf(runtime.currentRoute());
      if (event === "SIGNED_OUT") {
        session.current = null;
        // Someone who signs out is taken care of there.
        if (leaving.current) return;
        const waiting = workspaces.rest();
        if (here !== "demo") {
          clear();
          runtime.navigate("login");
        }
        if (waiting)
          tell({
            text: "You were signed out before your last changes were saved. Sign in again to save them.",
            tone: "problem",
          });
      } else if (next) {
        session.current = next.user.id;
        if (here !== "app" || !owner.current) return;
        if (owner.current !== next.user.id) {
          // Another person signed in, for example in another tab.
          clear();
          setPeople((count) => count + 1);
        } else if (workspaces.unsaved() || shown.current?.sync.snapshot().sync === "waiting")
          setTimeout(retry, 0);
      }
    });
    return () => {
      active = false;
      stopActive();
      stopOnline();
      stopLinks();
      subscription?.data.subscription.unsubscribe();
    };
  }, [notifications, clear, retry, tell, tellProblem]);
  // Opens a workspace. Its pages don't open it again: that would show them a loading screen.
  useEffect(() => {
    if (!ready) return;
    const attempt = ++generation.current;
    let active = true;
    const current = () => active && attempt === generation.current;
    loadedRoute.current = null;
    // What a delete took away belongs to the workspace that was on screen.
    if (noticeRef.current?.tone === "good" && noticeRef.current.action) putNotice(null);
    /** The workspace of this space, or null when the person goes to the sign-in screen instead. */
    async function openSpace(): Promise<Opened | null> {
      if (space === "demo") {
        identity.current = null;
        setUser(null);
        notifications.reset();
        const opened = workspaces.openDemo();
        await opened.sync.open(newWorkspace(stateRef.current.settings.language, demoState()));
        return opened;
      }
      const empty = newWorkspace(stateRef.current.settings.language),
        held = client && (await runtime.heldUser().catch(() => null));
      if (!current()) return null;
      if (held) {
        // The phone's own copy comes first, and the server is asked behind it.
        const opened = await openPerson(held.id);
        if (await opened.sync.openCopy(empty)) return present(held, opened);
        if (!current()) return null;
      }
      const person = client && (await signedInUser(client.auth));
      if (!current()) return null;
      if (!person) {
        clear();
        runtime.navigate("login");
        return null;
      }
      const opened = await openPerson(person.id);
      await opened.sync.open(empty);
      return present(person, opened);
    }
    async function openPerson(id: string): Promise<Opened> {
      owner.current = id;
      const { opened, lost } = await workspaces.openPerson(id);
      if (lost)
        tell({
          text: "Another account was opened before the last changes of the one before it were saved.",
          tone: "problem",
        });
      return opened;
    }
    /** The opened workspace with its person, unless someone else came in meanwhile. */
    function present(person: User, opened: Opened): Opened | null {
      if (!current()) return null;
      if (session.current && session.current !== person.id) {
        // Someone else signed in meanwhile.
        session.current = null;
        setPeople((count) => count + 1);
        return null;
      }
      identity.current = person;
      setUser(person);
      notifications.restore();
      return opened;
    }
    async function load() {
      setLoaded(null);
      shown.current = null;
      owner.current = null;
      try {
        if (space === "none") {
          clear();
          // A sign-out that was cut short can have left the copy of someone who is gone.
          if (!(await runtime.heldUser().catch(() => true))) void workspaces.forgetCopy();
          if (!current()) return;
        } else {
          const opened = await openSpace();
          if (!opened || !current()) return;
          shown.current = opened;
          draw(opened);
          for (const report of workspaces.heard(opened)) hear(report);
          setLoaded(space);
        }
        loadedRoute.current = runtime.currentRoute();
      } catch (error) {
        if (current()) {
          tell({
            text: say("Unable to load your workspace: {problem}", {
              problem: t(String(errorMessage(error))),
            }),
            tone: "problem",
          });
          runtime.navigate("login");
        }
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [space, ready, people, notifications, clear, draw, hear, putNotice, tell]);
  // Another page of the same workspace brings in what another device saved, without a loading screen.
  useEffect(() => {
    if (loadedRoute.current === null || loadedRoute.current === route) return;
    loadedRoute.current = route;
    void shown.current?.sync.refresh();
  }, [route]);
  useEffect(() => {
    syncWidgets(state, !demo ? user?.id : null).catch(() => {});
  }, [state, user?.id, demo]);
  /** The workspace that a change goes to, and how it is on screen. */
  function target() {
    const opened = shown.current,
      workspace = opened?.sync.snapshot().workspace;
    if (!opened || !workspace || leaving.current) throw Error("Sign in before saving.");
    return { opened, workspace, sync: opened.sync };
  }
  /** Confirms a change, unless the last try to save failed: then a notice says that it waits. */
  function confirm(text: string) {
    if (!shown.current?.sync.snapshot().behind) tell({ text, tone: "good" }, true);
  }
  function undo(opened: Opened, step: Step) {
    const now = noticeRef.current;
    // Once only: a second press would find the record in its place.
    if (now?.action) putNotice(now.tone === "good" ? null : { ...now, action: undefined });
    if (shown.current !== opened) return;
    try {
      opened.sync.save(step);
      confirm("Restored.");
    } catch (error) {
      tellProblem(error);
    }
  }
  async function replace(next: unknown) {
    const { sync, workspace } = target(),
      whole = check(normalizeWorkspace(next)),
      // A file import was worked out from the workspace as this page showed it.
      steps = [workspace, state].map((from) => wholeStep(from, whole));
    sync.save(steps.find(({ type }) => type === "add") ?? { type: "replace", workspace: whole });
    confirm("Workspace restored. Check your balances.");
  }
  async function save(kind: string, data: EntryInput, id?: string | null) {
    const { opened, sync, workspace } = target(),
      change = sync.save(entryStep(kind, data, id)),
      after = sync.snapshot().workspace;
    if (!isDelete(kind) || !after) return confirm("Saved.");
    const step = undoStep(change, workspace, after);
    // It was gone already, and there may still be an Undo on screen that brings it back.
    if (step.type === "undo" && sameData(step.before, step.after)) return;
    const bill = workspace.transactions.find((t) => t.id === id)?.recurringId,
      schedule = after.recurring.find((r) => r.id === bill);
    tell({
      // Otherwise a bill that was recorded by mistake would silently count as paid.
      text:
        kind === "deleteTransaction" && schedule
          ? say("Deleted. The next due date is still {date}.", { date: fullDate(schedule.nextDue) })
          : "Deleted.",
      tone: "good",
      action: { label: "Undo", onPress: () => undo(opened, step) },
    });
  }
  /**
   * Takes away the history, or everything, at once or not at all: a phone without a connection
   * would later take away what was added on other devices in the meantime. False, and nothing done,
   * when the workspace is no longer what the person saw.
   */
  async function startFresh(kind: FreshStart, seen: Workspace): Promise<boolean> {
    const { opened } = target(),
      made = await opened.sync.now(entryStep(kind, {}), freshPatience, seen);
    if (!made) return false;
    if (shown.current !== opened) return true;
    forgetForms();
    const step = undoStep(made.change, made.before, made.after),
      text =
        kind === "newStart"
          ? "Your history is gone. Your balances are as they were."
          : "Everything is cleared.";
    tell({
      text,
      tone: "good",
      action: { label: "Undo", onPress: () => void bringBack(opened, step, text) },
    });
    return true;
  }
  /**
   * Undoes a fresh start, at once as well: until the server has it, it is not on screen either.
   * `said` is what offered it, which goes from the notice. A problem that is told beside it stays.
   */
  async function bringBack(opened: Opened, step: Step, said: string) {
    if (shown.current !== opened) return putNotice(null);
    const now = noticeRef.current,
      left = now?.text.split("\n").filter((line) => line !== t(said)).join("\n");
    putNotice(
      now && left
        ? { ...now, text: left, action: undefined }
        : { text: t("Bringing your records back…"), tone: "good" },
    );
    try {
      await opened.sync.now(step, freshPatience);
      if (shown.current === opened) tell({ text: "Restored.", tone: "good" });
    } catch (error) {
      if (shown.current !== opened) return;
      if (!(error instanceof NotReached)) return tellProblem(error);
      const text = error.message;
      tell({
        text,
        tone: "problem",
        action: { label: "Undo", onPress: () => void bringBack(opened, step, text) },
      });
    }
  }
  async function toggle(kind: string, id: string | null | undefined) {
    try {
      const { sync, workspace } = target();
      sync.save(planStep(workspace, kind, id));
      confirm("Plan updated. Your transaction history is preserved.");
    } catch (error) {
      tellProblem(error);
    }
  }
  async function authenticate(email: string, password: string, signup = false) {
    if (!client) throw Error("Live sign-in is pending Supabase setup.");
    if (!email || password.length < 8)
      throw Error("Enter your email and a password of at least 8 characters.");
    const result = signup
      ? await client.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: runtime.emailRedirect() },
        })
      : await client.auth.signInWithPassword({ email, password });
    if (result.error) throw signInError(result.error);
    if (result.data.session) runtime.navigate("app/overview");
    else
      setMessage(
        "Check your email to confirm your account. Open the confirmation link on this device.",
      );
  }
  /**
   * Signs out, or says what that would lose and leaves the choice to the person. `givenUp` holds
   * the changes they were told of and chose to lose; one made since is told first.
   */
  async function signout(
    givenUp: string[] = [],
  ): Promise<{ signedOut: boolean; unsaved: string[] }> {
    const waiting = await notSaved(givenUp.length ? 0 : signOutPatience);
    if (waiting.every(({ id }) => givenUp.includes(id))) return leave(givenUp);
    putNotice({
      text: unsavedText(waiting, t),
      tone: "problem",
      passing: true,
      action: {
        label: "Sign out anyway",
        onPress: () => void signout(waiting.map(({ id }) => id)),
      },
    });
    return { signedOut: false, unsaved: waiting.map((change) => changeName(change, t)) };
  }
  /** What is still not saved after waiting for it. */
  const notSaved = async (patience: number) =>
    demo ? [] : ((await workspaces.person()?.sync.flush(patience)) ?? []);
  async function leave(givenUp: string[]): Promise<{ signedOut: boolean; unsaved: string[] }> {
    try {
      if (!demo && client) {
        await notifications.disable();
        // One can have been made while the notifications were switched off.
        if ((await notSaved(0)).some(({ id }) => !givenUp.includes(id))) return await signout(givenUp);
        leaving.current = true;
        const { error } = await client.auth.signOut();
        // Without a connection the session still ends on this device.
        if (error) {
          if ((await client.auth.getSession()).data.session) throw signInError(error);
          await runtime.forgetSession();
        }
        await workspaces.leave();
      }
      putNotice(null);
      clear();
      runtime.navigate("login");
      return { signedOut: true, unsaved: [] };
    } catch (error) {
      tellProblem(error);
      return { signedOut: false, unsaved: [] };
    } finally {
      leaving.current = false;
    }
  }
  async function reset() {
    if (await runtime.confirmReset()) {
      try {
        target().sync.save({
          type: "replace",
          workspace: newWorkspace(stateRef.current.settings.language, demoState()),
        });
        confirm("Sample data restored.");
      } catch (error) {
        tellProblem(error);
      }
    }
  }
  return {
    route,
    demo,
    state,
    user,
    /** True in the first render of another space already. The sign-in screen waits for nothing. */
    loading: !ready || (space !== "none" && loaded !== space),
    /** A save is on screen at once and never makes the next one wait. See sync for the server. */
    saving: false,
    /** "waiting" means not on the server yet, and tried again later or with retry. */
    sync,
    retry,
    notice,
    setNotice,
    /** The text of the notice. A text set here is a good one, and an empty one dismisses it. */
    message: notice?.text ?? "",
    setMessage,
    /** Says what went wrong, until someone closes it. */
    tellProblem,
    push,
    notifications,
    navigate,
    save,
    startFresh,
    toggle,
    authenticate,
    /** Ending a session waits for changes on their way, and longer without a connection. */
    signingOut,
    async signout() {
      setSigningOut(true);
      try {
        return await signout();
      } finally {
        setSigningOut(false);
      }
    },
    reset,
    replace,
    clientConfigured: !!client,
    googleSignIn: () => runtime.googleSignIn(client),
    chatgptSignIn: async (link = false) => {
      const options = await aiOptions();
      return runtime.chatgptSignIn(client, options.chatgpt.signInConfigured, link);
    },
  };
}
