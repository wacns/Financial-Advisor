// The workspaces that are open on this device. They are kept apart from the screens, which can be
// drawn from the start after a failure, so changes that are not saved yet are not lost with them.
import type { Preferences } from "../notifications.ts";
import type { Copies } from "./sync-copy.ts";
import { keepChanges } from "./sync-keep.ts";
import { createSync } from "./sync.ts";
import type { Clock, Keep, Report, Server, Sync } from "./sync.ts";

export type Opened = {
  /** The id of the person, or null for the demo. */
  owner: string | null;
  sync: Sync;
  /** What happened while it was not on screen. */
  held: Report[];
};
/** What shows the workspaces. */
export type Screen = {
  changed: (from: Opened) => void;
  /** False when this workspace is not the one on screen. */
  told: (from: Opened, report: Report) => boolean;
};
export function createWorkspaces({
  cloud,
  demo: demoServer,
  store,
  copies = null,
  clock,
  uuid,
}: {
  cloud: (owner: string) => Server;
  demo: () => Server;
  /** Where unsaved changes are kept through a restart, or null where nothing is encrypted. */
  store: Preferences | null;
  /** The copy of a phone, which opens without a connection. */
  copies?: Copies | null;
  clock: Clock;
  uuid: () => string;
}) {
  let screen: Screen | null = null,
    person: Opened | null = null,
    demo: Opened | null = null,
    closing: Promise<unknown> = Promise.resolve();
  function create(owner: string | null, server: Server, keep: Keep | null): Opened {
    const opened: Opened = {
      owner,
      held: [],
      sync: createSync({
        server,
        keep,
        copy:
          copies && owner !== null
            ? {
                load: () => copies.load(owner),
                save: (row) => copies.save(owner, row),
                clear: copies.clear,
              }
            : null,
        clock,
        uuid,
        changed: () => screen?.changed(opened),
        report: (report) => {
          if (!screen?.told(opened, report)) opened.held.push(report);
        },
      }),
    };
    return opened;
  }
  // What is read next waits for it.
  const forgetCopy = () => {
    closing = Promise.allSettled([closing, copies?.clear()]);
    return closing;
  };
  const unsavedIn = (opened: Opened | null) => opened?.sync.snapshot().unsaved ?? 0;
  /** The same, with what is on its way and would be lost when the page closes. */
  const openIn = (opened: Opened | null) => unsavedIn(opened) + (opened?.sync.snapshot().making ? 1 : 0);
  /** Gives up what one person has not saved, also on the device. */
  function end() {
    if (person) closing = Promise.allSettled([closing, person.sync.close()]);
    person = null;
  }
  return {
    listen(next: Screen) {
      screen = next;
      return () => {
        if (screen === next) screen = null;
      };
    },
    /** The workspace of one person. `lost` counts what someone else, who was here before, had not saved. */
    async openPerson(owner: string): Promise<{ opened: Opened; lost: number }> {
      const other = person && person.owner !== owner,
        lost = other ? unsavedIn(person) : 0;
      if (other) end();
      const opened = (person ??= create(owner, cloud(owner), store && keepChanges(store, owner)));
      // The device keeps one list, so the other person's is deleted before this one is read.
      await closing;
      return { opened, lost };
    },
    openDemo(): Opened {
      // Read from the device each time, unless that would leave a change behind.
      if (!demo || !unsavedIn(demo)) demo = create(null, demoServer(), null);
      return demo;
    },
    /** The person whose workspace is open, also while the demo is on screen. */
    person: () => person,
    unsaved: () => openIn(person) + openIn(demo),
    /** What happened to a workspace before it came on screen, as far as it still matters. */
    heard: (opened: Opened) =>
      opened.held
        .splice(0)
        .filter(({ type }) => {
          if (type === "saved") return false;
          // Someone who signed in again since then has the workspace open.
          if (type === "over") return !opened.sync.snapshot().workspace;
          return type !== "waiting" && type !== "refused" ? true : unsavedIn(opened) > 0;
        }),
    /** The connection or the app came back. */
    wake(shown: Opened | null) {
      for (const opened of [person, demo])
        if (opened && (opened === shown || unsavedIn(opened))) void opened.sync.wake();
    },
    /** The app goes to the background, where it can be closed at any time. */
    putAway() {
      void copies?.flush();
    },
    /** Nobody is signed in on this device, so no copy stays on it. */
    forgetCopy,
    /** The session ended by itself. Returns how many changes wait for the person to sign in again. */
    rest(): number {
      const unsaved = unsavedIn(person),
        undeleted = person?.sync.undeleted();
      person?.sync.rest();
      void forgetCopy();
      if (!unsaved && !undeleted) person = null;
      return unsaved;
    },
    /** The person signed out. */
    async leave() {
      end();
      // There can be a copy without an open workspace, for example when that could not be opened.
      await forgetCopy();
    },
  };
}
