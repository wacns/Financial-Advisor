// Shows a change at once and brings it to the server behind it: one write at a time, on top of
// what other devices saved, and never the same change twice.
import { normalizeWorkspace } from "../domain/model.ts";
import type { Workspace } from "../domain/types.ts";
import { errorMessage } from "../guards.ts";
import { requireBahrainWorkspace } from "../locale.ts";
import {
  alreadyDone,
  applyAgain,
  check,
  firstTime,
  freshStartTook,
  idsIn,
  missesTransaction,
  sameData,
} from "./sync-changes.ts";
import type { Change, Source, Step } from "./sync-changes.ts";

/** The server answered no, so asking again by itself would not help. */
export class Refused extends Error {}
/** The person is no longer signed in here. A missing connection does not tell that. */
export class SessionOver extends Refused {}
/** The server did not answer, so what had to be done at once was not, as far as is known. */
export class NotReached extends Error {}
/**
 * A workspace as it is saved: with the ids of the changes that were last written into it. In front of
 * them is when that was, with the ids from before those. Versions up to 1.10.1 pass over anything
 * that is not an id and leave it out when they save, so for them nothing is different.
 */
export type SavedWorkspace = Workspace & { savedChanges: [{ at: number; older: string[] }, ...string[]] };
export interface Server {
  /** Asks whether the person is still signed in. Throws SessionOver, or anything else to try again. */
  confirm?(): Promise<void>;
  /** The saved row, or null before the first save. Throws Refused, or anything else to try again. */
  read(): Promise<unknown>;
  /** False when the row is no longer the one that was read; it is then read again. */
  write(next: SavedWorkspace, read: unknown): Promise<boolean>;
}
/** What is needed to name a change to the person who made it. */
export type Named = Pick<Change, "id" | "name"> & { type: Step["type"] };
/** A change that the server has, or only its id when it was too large to keep. */
export type Settled = { id: string; change: Change | null };
/** Keeps changes that are not on the server yet through a restart. */
export interface Keep {
  /** The changes, the names of those that were too large to keep, and what the server has. */
  load(): Promise<{ changes: Change[]; lost: Named[]; settled: Settled[] }>;
  /** False when the change is too large or the device cannot keep it. */
  add(change: Change): Promise<boolean>;
  /** The server has these. They stay until they are removed, to be shown but not sent. */
  settle(ids: string[]): Promise<void>;
  /** Also deletes what an earlier removal could not. */
  remove(ids: string[]): Promise<void>;
  clear(): Promise<void>;
}
/** The copy of what the server last had, on a device that keeps one. */
export interface Copy {
  load(): Promise<unknown>;
  /** Keeps a row, soon. False when that failed. */
  save(row: unknown): Promise<boolean>;
  clear(): Promise<void>;
}
export interface Clock {
  now(): number;
  /** Runs something later. The result cancels it. */
  later(ms: number, run: () => void): () => void;
}
/**
 * "waiting" means not on the server yet and not being written at the moment, or shown from the copy
 * on this device while the server does not answer.
 */
export type SyncState = "saved" | "saving" | "waiting";
export type Report =
  | { type: "dropped"; changes: { change: Named; problem: string }[] }
  | { type: "refused"; problem: string }
  | { type: "waiting"; kept: boolean }
  | { type: "saved" }
  | { type: "lost"; changes: Named[] }
  /** Too large to keep, and not known yet whether the server has them. */
  | { type: "unsure"; changes: Named[] }
  /** The server does not give the workspace, so the copy stays open. */
  | { type: "unread"; problem: string }
  /** The session is over, and with it the workspace was closed. */
  | { type: "over"; problem: string; unsaved: number };
export type Snapshot = {
  workspace: Workspace | null;
  sync: SyncState;
  unsaved: number;
  /** Whether the last try to save failed. */
  behind: boolean;
  /** Whether a step is on its way that is given up when the workspace closes. See `now`. */
  making: boolean;
};

/** A step that is on the server, with the workspace right before and after it. */
export type Written = { change: Change; before: Workspace; after: Workspace };
const noConnection = "There is no connection, so nothing was changed. Try again when there is one.",
  notSaved = "Your last changes are not saved yet. Try again once they are.",
  notKnown =
    "The connection was lost, so it is not known whether this was done. Look at your records when there is a connection.";
const longestPause = 60_000,
  /** How many of the last changes a saved workspace always names. Version 1.10.1 names no others. */
  remembered = 200,
  /** How long a written change is still looked for, in case an older copy was saved over it. */
  watched = 10 * 60_000,
  /** How long nobody may have saved before the older names go. Clocks can differ, so it is longer. */
  quiet = 2 * watched,
  /** How long an answer may take before a workspace from the copy shows as waiting. */
  patience = 3000,
  /** How many saved changes the device keeps for a copy that cannot be written. */
  mostSettled = 50;
const named = ({ id, name, step }: Change): Named => ({ id, name, type: step.type });
const problemOf = (error: unknown) =>
  errorMessage(error) || "The request could not be completed. Please try again.";
/** What a saved workspace says about the changes in it. */
const listOf = (names: string[], at: number): SavedWorkspace["savedChanges"] => [
  { at, older: names.slice(0, -remembered) },
  ...names.slice(-remembered),
];
/** A saved row as the workspace it holds, the changes that are in it, and when it was saved. */
function openRow(row: unknown): { workspace: Workspace; done: string[]; at: number } {
  try {
    const { savedChanges, ...workspace }: Workspace & { savedChanges?: unknown } =
      normalizeWorkspace(requireBahrainWorkspace(row));
    const list: unknown[] = Array.isArray(savedChanges) ? savedChanges : [],
      { at, older }: { at?: unknown; older?: unknown } = Object(list[0]);
    return {
      workspace,
      done: [...(Array.isArray(older) ? older : []), ...list].filter((id) => typeof id === "string"),
      at: typeof at === "number" ? at : -Infinity,
    };
  } catch (error) {
    throw new Refused(problemOf(error));
  }
}
const passes = (workspace: Workspace) => {
  try {
    check(workspace);
    return true;
  } catch {
    return false;
  }
};

export type Sync = ReturnType<typeof createSync>;
export function createSync({
  server,
  keep,
  copy,
  clock,
  uuid,
  changed,
  report,
}: {
  server: Server;
  keep?: Keep | null;
  copy?: Copy | null;
  clock: Clock;
  uuid: () => string;
  changed: (snapshot: Snapshot) => void;
  report: (report: Report) => void;
}) {
  const source: Source = { uuid, now: clock.now };
  // What the server held when last read or written, and what is on screen: that with every
  // pending change on top.
  let base: Workspace | null = null,
    shown: Workspace | null = null,
    done: string[] = [],
    // When the server's row was saved, by the clock of the device that did it.
    doneAt = -Infinity,
    rowExists = false,
    blank: Workspace | null = null;
  let pending: Change[] = [],
    written: { change: Change; until: number }[] = [];
  let keeping: Keep | null = null,
    lost: Named[] = [],
    closed = false,
    resting = false,
    running: Promise<void> | null = null,
    // The changes that were sent, or can have been before a restart. They can still arrive.
    tried = new Set<string>(),
    // Whether the server is still to be asked for its row, although nothing waits to be written.
    looking = false,
    // Counts saves and writes, to tell an answer that is out of date.
    turn = 0,
    failures = 0,
    hurry = false,
    behind = false,
    // Whether to say again that changes wait, as there are new ones.
    say = true,
    cancelPause = () => {};
  // False from when the copy is shown until the server has answered.
  let confirmed = true,
    unreached = false,
    cancelPatience = () => {};
  // What the server has and the copy does not have yet. From an earlier start it is only shown.
  let accepted: Settled[] = [],
    settled: string[] = [],
    copied: { workspace: Workspace; done: string[] } | null = null,
    copying: Promise<boolean> = Promise.resolve(true);
  // The step that `now` is making, and one of which the answer was lost.
  let making: Named | null = null,
    unknown: Written | null = null,
    // Transactions that a fresh start took from the screen.
    taken = new Set<string>();
  const unkept = new Set<string>();
  // Whether something is still on the device that it has to delete.
  let undeleted = false,
    // The deletes that were let go of, as long as the device can still have them.
    undoneDeletes: string[] = [],
    removals = 0,
    cancelDeleting = () => {};
  let keptUntilNow: Promise<unknown> = Promise.resolve();
  const sync = (): SyncState =>
      unreached ? "waiting" : !pending.length ? "saved" : running ? "saving" : "waiting",
    snapshot = (): Snapshot => ({
      workspace: shown,
      sync: sync(),
      unsaved: pending.length,
      behind: behind || unreached,
      making: !!making,
    });
  let last: Snapshot = snapshot();
  function announce() {
    const now = snapshot();
    if (
      closed ||
      (now.workspace === last.workspace &&
        now.sync === last.sync &&
        now.unsaved === last.unsaved &&
        now.making === last.making)
    )
      return;
    last = now;
    changed(now);
  }
  /** Deletes changes from the device that will never be in the workspace. */
  const forget = (changes: Change[]) => {
    if (!changes.length) return;
    for (const { id } of changes) unkept.delete(id);
    deleteKept(changes.map((change) => change.id));
  };
  /**
   * What stays on the device is sent at the next start. So when the device cannot delete it, this goes
   * on until it can, while this person is signed in: the next one uses the same storage.
   */
  function deleteKept(ids: string[], pause = 0) {
    if (!keeping) return;
    const removal = ++removals;
    undeleted = true;
    keeping.remove(ids).then(
      () => {
        // A later one can still fail.
        if (removal !== removals) return;
        undeleted = false;
        undoneDeletes = [];
      },
      () => {
        undeleted = true;
        if (closed || resting) return;
        cancelDeleting();
        cancelDeleting = clock.later(pause, () => deleteKept([], Math.min(longestPause, pause * 2 || 1000)));
      },
    );
  }
  /**
   * The server has these. They stay on the device until the copy has them too: without them, a start
   * without a connection would not show them, and the person would enter them again.
   */
  function settle(changes: Change[]) {
    if (!copy || resting) return forget(changes);
    if (!changes.length) return;
    const ids = changes.map(({ id }) => id);
    for (const id of ids) unkept.delete(id);
    settled.push(...ids);
    keeping?.settle(ids).catch(() => {});
  }
  /** Puts a row of the server in the copy, and lets go of the changes that are in it. */
  function keepCopy(row: unknown, workspace: Workspace) {
    if (!copy || row === null || closed || resting) return;
    if (!copied || !sameData(copied.done, done) || !sameData(copied.workspace, workspace)) {
      copied = { workspace, done };
      copying = copy.save(row);
    }
    const from = copied,
      inIt = settled.splice(0);
    void copying.then((kept) => {
      // Another device can have saved over one since then, so it waits again.
      const over = inIt.filter((id) => !pending.some((change) => change.id === id));
      // After the session ended there is no copy to wait for.
      if (kept || resting) {
        if (over.length) keeping?.remove(over).catch(() => {});
        return;
      }
      settled.unshift(...over);
      // So the next row is kept, also when it is the same.
      if (copied === from) copied = null;
      if (settled.length <= mostSettled) return;
      // The device cannot keep a copy. The old one goes with them, as alone it would hide them.
      const all = settled.splice(0);
      copy.clear().then(
        () => keeping?.remove(all).catch(() => {}),
        () => settled.unshift(...all),
      );
    });
  }
  function remember(change: Change) {
    unkept.add(change.id);
    if (!keeping) return;
    const kept = keeping.add(change).then(
      (whole) => {
        if (whole) unkept.delete(change.id);
      },
      () => {},
    );
    keptUntilNow = Promise.all([keptUntilNow, kept]);
  }
  /** Says that changes wait, once it is known whether they would survive a restart. */
  async function reportWaiting() {
    await keptUntilNow;
    // Keeping them can take longer than saving them.
    if (!closed && !resting && behind && pending.length)
      report({ type: "waiting", kept: !!keeping && !unkept.size });
  }

  /** Says it before the try that is under way has failed, which can take the client half a minute. */
  function sayNow() {
    behind = true;
    say = false;
    void reportWaiting();
  }
  /** Nothing waits any more, which is said when it was said that something did. */
  function allSaved() {
    if (behind && !closed) report({ type: "saved" });
    behind = false;
    say = true;
  }
  /**
   * Lets go of a delete that was taken back before it was ever sent. Sending both would put an old
   * copy over what another device saved since. And on a phone the undo can be too large to keep, so
   * the delete would go alone after a restart.
   */
  function letGo(deleted: Change) {
    pending = pending.filter((change) => change !== deleted);
    if (keeping) undoneDeletes.push(deleted.id);
    forget([deleted]);
    // The delete made an answer that was on its way out of date, so that one is asked for again.
    looking = true;
    // The server can have answered since the delete, with a newer record than the undo holds.
    if (base) rebuild(base);
    if (!pending.length && !lost.length) allSaved();
  }
  /**
   * What a saved workspace names once it has these changes too. A device takes one of its changes that
   * is not named for one that an older copy was saved over, and makes it again. So all names stay
   * while a device can look for them. The last ones are those that version 1.10.1 would write, as it
   * sees no others. An undone delete is named as well: if the app closes before the device could
   * delete it, the next start knows that it is over.
   */
  const namesWith = (ids: string[]) => {
    const last = done.slice(-remembered),
      unnamed = undoneDeletes.filter((id) => !last.includes(id)),
      older = Math.abs(clock.now() - doneAt) < quiet ? done.slice(0, -remembered) : [];
    return [...older.filter((id) => !unnamed.includes(id)), ...last, ...unnamed, ...ids];
  };
  /** Puts the pending changes on top of the base, and says which no longer fit there. */
  function rebuild(from: Workspace): void {
    let next = from;
    const dropped: { change: Change; problem: string }[] = [];
    for (const change of pending)
      try {
        if (!alreadyDone(next, change)) next = check(applyAgain(next, change, uuid));
      } catch (error) {
        // The fault is in what was saved, not in the change, so the change waits.
        if (next === from && change.step.type !== "replace" && !passes(from)) {
          shown ??= from;
          // So the next try builds it again, instead of writing what is on screen.
          base = null;
          throw new Refused(problemOf(error));
        }
        // What was deleted and brought back before the server knew of it never went.
        const { step } = change,
          deleted = step.type === "undo" && pending.find(({ id }) => id === step.of);
        if (deleted) {
          const both = [deleted, change];
          pending = pending.filter((one) => !both.includes(one));
          forget(both);
          return rebuild(from);
        }
        dropped.push({ change, problem: problemOf(error) });
      }
    if (dropped.length) {
      const gone = dropped.map(({ change }) => change);
      pending = pending.filter((change) => !gone.includes(change));
      forget(gone);
      report({
        type: "dropped",
        changes: dropped.map(({ change, problem }) => ({ change: named(change), problem })),
      });
    }
    if (!shown || !sameData(next, shown)) shown = next;
  }
  /**
   * Shows the copy with the kept changes on top. Only the server's row decides about them: one that
   * does not fit here waits for it, and nothing is dropped, reported as lost or let go. False when
   * the copy cannot be shown.
   */
  function preview(row: unknown): boolean {
    let from: ReturnType<typeof openRow>;
    try {
      from = openRow(row);
    } catch {
      void copy?.clear().catch(() => {});
      return false;
    }
    const names = new Set(from.done),
      ids = idsIn(from.workspace);
    // It is known to miss something that is not here to show.
    if (accepted.some(({ id, change }) => !change && !names.has(id))) return false;
    let next = from.workspace;
    for (const change of [...accepted.flatMap(({ change }) => change ?? []), ...pending])
      if (!names.has(change.id) && !change.ids.some((id) => ids.has(id)))
        try {
          if (!alreadyDone(next, change)) next = check(applyAgain(next, change, uuid));
        } catch {
          // Perhaps it is about a record that came after this copy.
        }
    shown = next;
    copied = from;
    rowExists = true;
    if (lost.length) {
      report({ type: "unsure", changes: lost });
      // So it is said when the server turns out to have them.
      behind = true;
    }
    return true;
  }
  /** The server answered, so what is on screen is no longer only the copy. */
  function confirm() {
    confirmed = true;
    looking = unreached = false;
    cancelPatience();
    if (undeleted && !resting) deleteKept([]);
  }
  /** The session is over, so of what is on the device only the unsaved changes stay. */
  function pauseAll() {
    resting = true;
    cancelPause();
    cancelPatience();
    cancelDeleting();
    copied = null;
    const ids = [...settled.splice(0), ...accepted.splice(0).map(({ id }) => id)];
    if (ids.length || undeleted) deleteKept(ids);
    void copy?.clear().catch(() => {});
  }
  /** Closes the workspace. What is pending waits for the person, also on the device. */
  function end(problem: string) {
    const unsaved = pending.length;
    pauseAll();
    confirm();
    base = shown = null;
    report({ type: "over", problem, unsaved });
  }
  /** Remembers what a fresh start took, as a form can still be open for one of those. */
  function noteTaken(next: Workspace) {
    const { freshStart } = next.settings;
    if (!shown || !freshStart || freshStart.id === shown.settings.freshStart?.id) return;
    const here = new Set(next.transactions.map(({ id }) => id));
    taken = new Set([...taken, ...shown.transactions.map(({ id }) => id)].filter((id) => !here.has(id)));
  }
  /** Takes in a row that was just read. */
  function receive(row: unknown) {
    if (row === null && rowExists)
      throw new Refused("Your saved workspace could not be found. Sign in again.");
    const { workspace, done: inRow, at } = row === null ? { workspace: blank, done: [], at: -Infinity } : openRow(row);
    if (!workspace) throw Error("Sign in before saving.");
    const names = new Set(inRow),
      last = new Set(inRow.slice(-remembered));
    let ids: Set<string> | undefined;
    const isThere = (change: Change) => change.ids.some((id) => (ids ??= idsIn(workspace)).has(id)),
      isIn = (change: Change) => names.has(change.id) || isThere(change);
    written = written.filter(({ until }) => until > clock.now());
    // A device with an older copy saved over these, so they go again.
    const undone = written.filter(({ change }) => !isIn(change)).map(({ change }) => change),
      arrived = pending.filter(isIn);
    // Version 1.10.1 leaves the older names out when it saves. One that is only named there is in the
    // row now, and is not looked for any longer: made again later, it could replace something newer.
    written = written.filter(({ change }) => last.has(change.id) || isThere(change));
    undone.forEach(remember);
    settled = settled.filter((id) => !undone.some((change) => change.id === id));
    pending = [...undone, ...pending.filter((change) => !arrived.includes(change))];
    settle(arrived);
    settled.push(...accepted.splice(0).map(({ id }) => id));
    const same = shown && base && !undone.length && !arrived.length && sameData(workspace, base);
    noteTaken(workspace);
    base = workspace;
    done = inRow;
    doneAt = at;
    rowExists = row !== null;
    if (lost.length) {
      // One can be in the row all the same, when the app closed right after it was written.
      const missing = lost.filter(({ id }) => !names.has(id));
      keeping?.remove(lost.map(({ id }) => id)).catch(() => {});
      lost = [];
      if (missing.length) report({ type: "lost", changes: missing });
    }
    keepCopy(row, workspace);
    if (!same) rebuild(workspace);
    confirm();
  }
  async function writeOnce() {
    if (!confirmed) await server.confirm?.();
    const row = await server.read();
    if (closed) return;
    receive(row);
    announce();
    if (!pending.length || !shown) return;
    const batch = [...pending],
      next = shown,
      names = namesWith(batch.map((change) => change.id));
    let kept = row;
    if (!base || row === null || !sameData(next, base)) {
      const at = clock.now(),
        sent = { ...next, savedChanges: listOf(names, at) };
      for (const { id } of batch) tried.add(id);
      if (!(await server.write(sent, row)) || closed) return;
      kept = sent;
      done = names;
      doneAt = at;
      rowExists = true;
      const until = clock.now() + watched;
      written = batch.some(({ step }) => step.type === "replace")
        ? []
        : [...written, ...batch.map((change) => ({ change, until }))];
    }
    base = next;
    pending = pending.filter((change) => !batch.includes(change));
    settle(batch);
    keepCopy(kept, next);
  }
  /** Writes until nothing is pending. False when it stopped before that. */
  async function writeAll(): Promise<boolean> {
    while ((pending.length || !confirmed || looking) && !closed) {
      hurry = false;
      try {
        await writeOnce();
        failures = 0;
        if (confirmed && !pending.length) allSaved();
      } catch (error) {
        if (closed || resting) return false;
        if (!confirmed) {
          if (error instanceof SessionOver) {
            end(error.message);
            return false;
          }
          unreached = true;
        }
        if (error instanceof Refused) {
          // Nothing waits for this one, so it is as silent as any other look at the server.
          if (confirmed && !pending.length) return false;
          report({ type: pending.length ? "refused" : "unread", problem: error.message });
          behind = true;
          return false;
        }
        // Without a connection, or the server is out of order.
        const pause = hurry ? 0 : Math.min(longestPause, 2000 * 2 ** failures++);
        cancelPause = clock.later(pause, () => void run());
        if (!pending.length) return false;
        if (say) void reportWaiting();
        behind = true;
        say = false;
        return false;
      }
    }
    return true;
  }
  function run(): Promise<void> {
    if (closed || resting || !shown || (!pending.length && confirmed && !looking))
      return running ?? Promise.resolve();
    if (running) return running;
    cancelPause();
    turn++;
    running = writeAll().then((finished) => {
      running = null;
      turn++;
      announce();
      // One more can arrive between the last write and here.
      if (finished) void run();
    });
    announce();
    return running;
  }
  /** Brings in what another device saved. Pending changes read the row themselves. */
  async function refresh() {
    if (closed || resting || !shown) return;
    if (pending.length || !confirmed || looking) return run();
    const before = ++turn;
    try {
      const row = await server.read();
      if (closed || before !== turn) return;
      receive(row);
      announce();
      void run();
    } catch {
      // Without a connection, the pages go on with what is already open.
    }
  }
  /** What comes of some work, or undefined when that takes too long. */
  async function within<T>(limit: number, work: Promise<T>): Promise<T | undefined> {
    let cancel = () => {};
    const tooLong = new Promise<undefined>((stop) => {
      cancel = clock.later(limit, () => stop(undefined));
    });
    try {
      return await Promise.race([work, tooLong]);
    } finally {
      cancel();
    }
  }
  /** An earlier try can have arrived all the same, so then it is not said that nothing changed. */
  const notReached = () => new NotReached(unknown ? notKnown : noConnection);
  /**
   * Writes a step on the row the server has now, and shows it only once it is there. Null when that
   * row is not what the person saw.
   */
  async function writeNow(step: Step, limit: number, seen?: Workspace): Promise<Written | null> {
    const read = () =>
      within(
        limit,
        server.read().then((row) => ({ row })),
      );
    const open = () => {
      if (closed || resting || !shown) throw Error("Sign in before saving.");
      return shown;
    };
    const found = await read().catch((error: unknown) => {
      if (error instanceof Refused) throw error;
    });
    open();
    if (!found) throw notReached();
    receive(found.row);
    announce();
    const before = open();
    // A device with an older copy saved over some changes. They go first.
    if (pending.length) throw new NotReached(notSaved);
    // The person asks again for one that had arrived after all, and that still stands.
    const earlier = unknown;
    unknown = null;
    if (
      earlier &&
      done.includes(earlier.change.id) &&
      before.settings.freshStart?.id === earlier.after.settings.freshStart?.id &&
      sameData(earlier.change.step, step) &&
      (!seen || sameData(earlier.before, seen))
    ) {
      written = [];
      return earlier;
    }
    if (seen && !sameData(before, seen)) return null;
    const { change, next } = firstTime(before, step, source);
    check(next);
    const names = namesWith([change.id]),
      at = clock.now(),
      sent = { ...next, savedChanges: listOf(names, at) };
    let arrived = false;
    try {
      if (!(await server.write(sent, found.row))) return null;
      arrived = true;
    } catch (error) {
      if (error instanceof Refused) throw error;
      // Only the answer can be lost, so the server is asked what it has. Even then it can still
      // arrive a moment later.
      unknown = { change, before, after: next };
      const again = await read().catch(() => undefined);
      if (!again) throw new NotReached(notKnown);
      arrived = again.row !== null && openRow(again.row).done.includes(change.id);
    }
    if (!arrived) throw new NotReached(noConnection);
    unknown = null;
    if (closed || resting) return { change, before, after: next };
    // Nothing from before it goes again.
    written = [];
    noteTaken(next);
    base = next;
    done = names;
    doneAt = at;
    rowExists = true;
    // What was saved in the meantime goes on top.
    rebuild(next);
    keepCopy(sent, next);
    return { change, before, after: next };
  }
  /** Reads what an earlier start kept. False when the device cannot: then it stays there, untouched. */
  async function takeKept(): Promise<boolean> {
    if (!keep || keeping) return true;
    try {
      const kept = await keep.load();
      // Opening twice at the same time brings them in once.
      if (keeping) return true;
      if (closed) return false;
      keeping = keep;
      pending.forEach(remember);
      pending = [...kept.changes, ...pending];
      for (const { id } of kept.changes) tried.add(id);
      lost = kept.lost;
      accepted = kept.settled;
      return true;
    } catch {
      return false;
    }
  }
  return {
    snapshot,
    /**
     * Shows the workspace at once: as it is in memory, or from the copy on this device. The server
     * is asked behind it, until it answers. False when there is nothing to show.
     */
    async openCopy(empty: Workspace): Promise<boolean> {
      blank = empty;
      resting = false;
      if (!shown) {
        // Without the kept changes, the copy would hide them.
        if (!copy || !(await takeKept())) return false;
        const row = await copy.load();
        if (closed || resting) return false;
        if (!shown && (row === null || !preview(row))) return false;
      }
      confirmed = false;
      cancelPatience();
      cancelPatience = clock.later(patience, () => {
        // A try that failed before this said so already.
        if (unreached) return;
        unreached = true;
        if (pending.length) sayNow();
        announce();
      });
      announce();
      void run();
      return true;
    },
    /** Opens the workspace, with what an earlier start could not save on top. */
    async open(empty: Workspace) {
      blank = empty;
      resting = false;
      await takeKept();
      if (closed) return;
      if (shown && (pending.length || looking)) return void run();
      const before = ++turn;
      try {
        const row = await server.read();
        if (closed || before !== turn) return;
        receive(row);
      } catch (error) {
        // What is in memory stays open. A refusal is no reason to hide it either, unless it is all.
        if (!shown || (error instanceof Refused && !pending.length)) throw error;
        if (error instanceof Refused) report({ type: "refused", problem: error.message });
        announce();
        return;
      }
      announce();
      void run();
    },
    /** Applies a step and shows it. Throws the problem when it cannot be done. */
    save(step: Step): Change {
      if (closed || !shown) throw Error("Sign in before saving.");
      if (step.type === "entry" && taken.has(step.target ?? "") && missesTransaction(shown, step))
        throw Error(freshStartTook);
      const { change, next } = firstTime(shown, step, source);
      check(next);
      // Nothing from before a restore is left in it.
      if (step.type === "replace") forget(pending.splice(0));
      const last = pending.at(-1);
      shown = next;
      turn++;
      say = true;
      if (last && step.type === "undo" && step.of === last.id && !tried.has(last.id)) letGo(last);
      else {
        pending.push(change);
        remember(change);
      }
      if (unreached && pending.length) sayNow();
      if (running) announce();
      else void run();
      return change;
    },
    refresh,
    /** The connection or the app came back, or the person asked: goes on without the pause. */
    async wake() {
      if (closed || resting) return;
      failures = 0;
      hurry = true;
      await (pending.length ? run() : refresh());
    },
    /** Tries to write everything for a while. Returns what is still not saved. */
    async flush(limit: number): Promise<Named[]> {
      // After what is being made at once, the rest still has to go.
      if (making || pending.length) await within(limit, making ? run().then(run) : run());
      return [...pending.map(named), ...(making ? [making] : [])];
    },
    /**
     * Makes a step on the server right away or not at all, for one that takes a lot away. It never
     * waits for a connection and never goes again, so it cannot meet records that nobody saw go.
     * Null, and nothing done, when `seen` is no longer what there is; that is then on screen.
     */
    async now(step: Step, limit: number, seen?: Workspace): Promise<Written | null> {
      if (closed || resting || !shown) throw Error("Sign in before saving.");
      // What is on its way goes first.
      if (running || pending.length || !confirmed) await within(limit, run());
      if (pending.length || making) throw new NotReached(notSaved);
      if (running || !confirmed) throw notReached();
      const work = writeNow(step, limit, seen);
      cancelPause();
      turn++;
      making = { id: `now-${turn}`, name: "", type: step.type };
      // Other saves wait for it, as they do for each other.
      running = work.then(
        () => {},
        () => {},
      ).then(() => {
        running = null;
        making = null;
        turn++;
        announce();
        void run();
      });
      announce();
      await running;
      return work;
    },
    /** Stops trying, and keeps what is pending for when the same person signs in again. */
    rest: pauseAll,
    /** Whether something is on the device that would be sent at the next start, and must not be. */
    undeleted: () => undeleted,
    /** Ends it. What is pending is given up, also on the device. */
    async close() {
      closed = true;
      cancelPause();
      cancelPatience();
      cancelDeleting();
      pending = [];
      written = [];
      base = shown = copied = unknown = null;
      const results = await Promise.allSettled([keep?.clear(), copy?.clear()]);
      for (const result of results) if (result.status === "rejected") throw result.reason;
    },
  };
}
