import { normalizeWorkspace, validateWorkspace } from "../domain/model.ts";
import { validateCycleBudgets } from "../domain/cycles.ts";
import { validateProjects } from "../domain/projects.ts";
import { syncWidgets } from "../platform/files";
import { useCallback, useEffect, useRef, useState } from "react";
import { client } from "./client.ts";
import type { User } from "@supabase/supabase-js";
import type { NotificationStatus } from "../notifications.ts";
import type { Settings, Workspace } from "../domain/types.ts";
import type { EntryInput } from "./workspace.ts";
import { errorMessage } from "../guards.ts";
import * as runtime from "../platform/runtime";
import { demoState } from "../finance.ts";
import { normalizePlanning } from "../planning.ts";
import {
  DEMO_STORAGE_KEY,
  LANGUAGE_STORAGE_KEY,
  displayLanguage,
  requireBahrainWorkspace,
} from "../locale.ts";
import { databaseError, signInError } from "../service-errors.ts";
import { say } from "../sentences.ts";
import { translate } from "./appearance.tsx";
import { createNotifications } from "../notifications.ts";
import { finishNativeAuth } from "../auth.ts";
import { applyEntry, newWorkspace, togglePlan } from "./workspace.ts";
import { aiOptions } from "./assistantClient.ts";
type PushState = Pick<NotificationStatus, "supported" | "enabled" | "busy"> &
  Partial<NotificationStatus>;
export type WorkspaceController = ReturnType<typeof useWorkspace>;
/** Which workspace a route belongs to. The pages of one workspace share what was loaded. */
const spaceOf = (route: string) =>
  route.startsWith("demo/") ? "demo" : route.startsWith("app/") ? "app" : "none";
/** What the demo last saved on this device, or null when there is nothing usable. */
async function savedDemo(): Promise<Workspace | null> {
  let saved: unknown;
  try {
    // String() is the same conversion JSON.parse applies to a stored null.
    saved = JSON.parse(String(await runtime.preferences.get(DEMO_STORAGE_KEY)));
  } catch {
    return null;
  }
  return saved ? normalizeWorkspace(requireBahrainWorkspace(saved)) : null;
}
/** What the server holds for a person, or null before their first save. */
async function savedWorkspace(owner: string): Promise<Workspace | null> {
  if (!client) return null;
  const result = await client
    .from("northline_workspaces")
    .select("data")
    .eq("user_id", owner)
    .maybeSingle();
  if (result.error) throw databaseError(result.error);
  const stored: unknown = result.data?.data;
  return stored ? normalizeWorkspace(requireBahrainWorkspace(stored)) : null;
}
/** An empty workspace for the sign-in screen, which stays in the language used until then. */
const signedOutState = (previous: Workspace) =>
  newWorkspace(previous.settings.language);
export function useWorkspace(startLanguage: Settings["language"]) {
  const [route, setRoute] = useState(runtime.currentRoute),
    [ready, setReady] = useState(false),
    [loading, setLoading] = useState(true);
  // Screens can render once more while navigation is pending after sign-out.
  const [state, setState] = useState(() => newWorkspace(startLanguage)),
    [user, setUser] = useState<User | null>(null),
    [message, setMessage] = useState<string | undefined>(""),
    [saving, setSaving] = useState(false);
  const [push, setPush] = useState<PushState>({
    supported: runtime.native,
    enabled: false,
    busy: false,
  });
  const identity = useRef<User | null>(null),
    stateRef = useRef(state),
    writeLock = useRef(false),
    // Counts the workspaces opened and the saves begun, to tell an answer that is out of date.
    generation = useRef(0),
    saves = useRef(0),
    loadedRoute = useRef<string | null>(null);
  const lastLanguage = useRef(startLanguage),
    { language } = state.settings;
  useEffect(() => {
    if (language === lastLanguage.current) return;
    lastLanguage.current = language;
    // Only the next start needs it, so the workspace works on if the device can't save it.
    runtime.preferences.set(LANGUAGE_STORAGE_KEY, language).catch(() => {});
  }, [language]);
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
  useEffect(
    () => runtime.subscribeRoutes(() => setRoute(runtime.currentRoute())),
    [],
  );
  useEffect(() => {
    let active = true;
    runtime
      .finishRedirect(client)
      .catch((error: unknown) => {
        if (active) setMessage(errorMessage(error));
      })
      .finally(() => {
        if (active) {
          setRoute(runtime.currentRoute());
          setReady(true);
        }
      });
    const stopActive = runtime.subscribeActive((active) => {
      if (!client) return;
      if (active) {
        client.auth.startAutoRefresh();
        if (identity.current) notifications.restore();
      } else client.auth.stopAutoRefresh();
    });
    const stopLinks = runtime.subscribeAuthLinks(async (url) => {
      try {
        await finishNativeAuth(client, url);
        runtime.navigate("app/overview");
      } catch (error) {
        if (active) setMessage(errorMessage(error));
      }
    });
    const subscription = client?.auth.onAuthStateChange((event) => {
      if (
        event === "SIGNED_OUT" &&
        !runtime.currentRoute().startsWith("demo/")
      ) {
        identity.current = null;
        setUser(null);
        stateRef.current = signedOutState(stateRef.current);
        setState(stateRef.current);
        notifications.reset();
        runtime.navigate("login");
      }
    });
    return () => {
      active = false;
      stopActive();
      stopLinks();
      subscription?.data.subscription.unsubscribe();
    };
  }, [notifications]);
  // Opens a workspace. Its pages don't open it again: that would show them a loading screen, and
  // would put back what the server held before a save that is still on its way.
  useEffect(() => {
    if (!ready) return;
    const attempt = ++generation.current;
    let active = true;
    loadedRoute.current = null;
    async function load() {
      setLoading(true);
      try {
        if (space === "demo") {
          identity.current = null;
          setUser(null);
          notifications.reset();
          const next =
            (await savedDemo()) ??
            newWorkspace(stateRef.current.settings.language, demoState());
          if (active && attempt === generation.current) {
            stateRef.current = next;
            setState(next);
          }
        } else if (space === "app") {
          if (!client) {
            runtime.navigate("login");
            return;
          }
          const verified = await client.auth.getUser();
          if (!active || attempt !== generation.current) return;
          if (verified.error || !verified.data.user) {
            identity.current = null;
            setUser(null);
            runtime.navigate("login");
            return;
          }
          const verifiedUser = verified.data.user;
          const saved = await savedWorkspace(verifiedUser.id);
          if (!active || attempt !== generation.current) return;
          const next = saved ?? newWorkspace(stateRef.current.settings.language);
          identity.current = verifiedUser;
          setUser(verifiedUser);
          stateRef.current = next;
          setState(next);
          notifications.restore();
        } else {
          identity.current = null;
          setUser(null);
          stateRef.current = signedOutState(stateRef.current);
          setState(stateRef.current);
        }
        loadedRoute.current = runtime.currentRoute();
      } catch (error) {
        if (active) {
          setMessage(
            say("Unable to load your workspace: {problem}", {
              problem: translate(String(errorMessage(error)), displayLanguage()),
            }),
          );
          runtime.navigate("login");
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [space, ready, notifications]);
  /** Brings in what another device saved, without a loading screen. Gives way to any save. */
  const refresh = useCallback(async () => {
    const attempt = generation.current,
      before = saves.current,
      owner = identity.current?.id;
    if (writeLock.current || (!demo && !owner)) return;
    try {
      const next = demo ? await savedDemo() : await savedWorkspace(String(owner));
      if (
        !next ||
        attempt !== generation.current ||
        before !== saves.current ||
        owner !== identity.current?.id ||
        JSON.stringify(next) === JSON.stringify(stateRef.current)
      )
        return;
      stateRef.current = next;
      setState(next);
    } catch {
      // Without a connection, the pages go on with what is already open.
    }
  }, [demo]);
  useEffect(() => {
    if (loadedRoute.current === null || loadedRoute.current === route) return;
    loadedRoute.current = route;
    void refresh();
  }, [route, refresh]);
  const persist = useCallback(
    async (next: Workspace) => {
      requireBahrainWorkspace(next);
      validateWorkspace(next);
      validateCycleBudgets(next);
      validateProjects(next);
      if (writeLock.current) throw Error("Please wait for the current save.");
      writeLock.current = true;
      saves.current++;
      setSaving(true);
      const attempt = generation.current,
        owner = identity.current?.id;
      try {
        if (demo)
          await runtime.preferences.set(DEMO_STORAGE_KEY, JSON.stringify(next));
        else {
          if (!client || !owner) throw Error("Sign in before saving.");
          const { error } = await client
            .from("northline_workspaces")
            .upsert({ user_id: owner, data: next }, { onConflict: "user_id" });
          if (error) throw databaseError(error);
        }
        if (attempt === generation.current) {
          stateRef.current = next;
          setState(next);
        }
      } finally {
        writeLock.current = false;
        setSaving(false);
      }
    },
    [demo],
  );
  useEffect(() => {
    syncWidgets(state, !demo ? user?.id : null).catch(() => {});
  }, [state, user?.id, demo]);
  async function replace(next: unknown) {
    await persist(normalizeWorkspace(next));
    setMessage("Workspace restored. Check your balances.");
  }
  async function save(kind: string, data: EntryInput, id?: string | null) {
    await persist(applyEntry(stateRef.current, kind, data, id));
    setMessage("Saved. A little step forward.");
  }
  async function toggle(kind: string, id: string | null | undefined) {
    try {
      await persist(togglePlan(stateRef.current, kind, id));
      setMessage("Plan updated. Your transaction history is preserved.");
    } catch (error) {
      setMessage(errorMessage(error));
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
  async function signout() {
    try {
      if (!demo && client) {
        await notifications.disable();
        const { error } = await client.auth.signOut();
        if (error) throw signInError(error);
      }
      identity.current = null;
      setUser(null);
      stateRef.current = signedOutState(stateRef.current);
      setState(stateRef.current);
      notifications.reset();
      runtime.navigate("login");
    } catch (error) {
      setMessage(errorMessage(error));
    }
  }
  async function reset() {
    if (await runtime.confirmReset()) {
      try {
        await persist(
          newWorkspace(stateRef.current.settings.language, demoState()),
        );
        setMessage("Sample data restored.");
      } catch (error) {
        setMessage(errorMessage(error));
      }
    }
  }
  return {
    route,
    demo,
    state,
    user,
    loading: loading || !ready,
    saving,
    message,
    setMessage,
    push,
    notifications,
    navigate,
    save,
    toggle,
    authenticate,
    signout,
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
