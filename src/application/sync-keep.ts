// Keeps the changes that are not on the server yet through a restart: only the changes, never the
// workspace, in storage that is encrypted.
import { field } from "../guards.ts";
import type { Preferences } from "../notifications.ts";
import type { Change } from "./sync-changes.ts";
import type { Keep, Named, Settled } from "./sync.ts";

const listKey = "financial-advisor-unsaved-v1";
const keyOf = (id: string) => `${listKey}.${id}`;
/** Secure storage writes small pieces, so a change with a larger file in it is only named there. */
const largest = 200_000;
/**
 * Whose changes these are, oldest first. Each is stored by itself, except what is only named.
 * `settled` marks what the server has: it is shown from here, and never sent again.
 */
type List = { owner: string; changes: (Named & { whole: boolean; settled?: boolean })[] };

async function readList(store: Preferences): Promise<List | null> {
  const text = await store.get(listKey);
  if (!text) return null;
  try {
    // TS-ESCAPE: the list is only ever written by this module.
    const list: List = JSON.parse(text);
    return Array.isArray(field(list, "changes")) ? list : null;
  } catch {
    return null;
  }
}
function readChange(text: string | null | undefined, id: string): Change | null {
  try {
    // TS-ESCAPE: a change is only ever written by add below.
    const change: Change | null = text ? JSON.parse(text) : null;
    return change?.id === id ? change : null;
  } catch {
    return null;
  }
}
/** The changes one person made on this device. Another person's are deleted when these are loaded. */
export function keepChanges(store: Preferences, owner: string): Keep {
  let list: List = { owner, changes: [] },
    // What the device could not delete yet, and the list no longer names.
    left: List["changes"] = [],
    queue: Promise<unknown> = Promise.resolve();
  // The storage can't take two writes of the same key at once.
  const inTurn = <T>(task: () => Promise<T>): Promise<T> => {
    const result = queue.then(task, task);
    queue = result.catch(() => {});
    return result;
  };
  const saveList = () =>
    list.changes.length ? store.set(listKey, JSON.stringify(list)) : store.remove(listKey);
  const removeAll = async (changes: List["changes"]) => {
    for (const { id, whole } of changes) if (whole) await store.remove(keyOf(id));
  };
  return {
    load: () =>
      inTurn(async () => {
        const saved = await readList(store);
        if (saved && saved.owner !== owner) {
          await removeAll(saved.changes);
          await store.remove(listKey);
          return { changes: [], lost: [], settled: [] };
        }
        list = { owner, changes: saved?.changes ?? [] };
        const changes: Change[] = [],
          lost: Named[] = [],
          settled: Settled[] = [];
        for (const { id, name, type, whole, settled: done } of list.changes) {
          const change = whole ? readChange(await store.get(keyOf(id)), id) : null;
          if (done) settled.push({ id, change });
          else if (change) changes.push(change);
          else lost.push({ id, name, type });
        }
        return { changes, lost, settled };
      }),
    add: (change) =>
      inTurn(async () => {
        const text = change.step.type === "replace" ? "" : JSON.stringify(change),
          whole = !!text && text.length <= largest;
        // It is wanted again.
        left = left.filter(({ id }) => id !== change.id);
        list.changes = [
          ...list.changes.filter(({ id }) => id !== change.id),
          { id: change.id, name: change.name, type: change.step.type, whole },
        ];
        // The list goes first, so a change that the app closed on is at least named later.
        await saveList();
        if (whole) await store.set(keyOf(change.id), text);
        return whole;
      }),
    settle: (ids) =>
      inTurn(async () => {
        const found = list.changes.filter(({ id, settled }) => !settled && ids.includes(id));
        if (!found.length) return;
        for (const entry of found) entry.settled = true;
        await saveList();
      }),
    remove: (ids) =>
      inTurn(async () => {
        left = [...left, ...list.changes.filter(({ id }) => ids.includes(id))];
        if (!left.length) return;
        list.changes = list.changes.filter(({ id }) => !ids.includes(id));
        // The list goes last, so nothing stays on the device that it does not name.
        await removeAll(left);
        await saveList();
        left = [];
      }),
    clear: () =>
      inTurn(async () => {
        const removed = [...left, ...((await readList(store))?.changes ?? list.changes)];
        list.changes = [];
        await removeAll(removed);
        await store.remove(listKey);
        left = [];
      }),
  };
}
