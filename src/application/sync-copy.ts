// One encrypted copy of the workspace as the server last had it, so a phone can open it at once and
// without a connection. Changes that are not saved yet are never in it: see sync-keep.ts.
import type { Preferences } from "../notifications.ts";
import type { Clock } from "./sync.ts";

/** The parts of a phone that the copy is kept with. They decide nothing themselves. */
export interface CopyStore {
  /** Encrypted storage of the system, for the key only. */
  secrets: Preferences;
  /** Files that the system leaves out of backups and may delete at any time. */
  files: {
    read(name: string): Promise<Uint8Array | null>;
    write(name: string, bytes: Uint8Array): Promise<void>;
    /** Puts a file in the place of another. */
    move(from: string, to: string): Promise<void>;
    remove(name: string): Promise<void>;
  };
  /** AES-GCM. What was sealed opens only whole, with the same key and the same `about`. */
  cipher: {
    newKey(): Promise<string>;
    seal(bytes: Uint8Array, key: string, about: Uint8Array): Promise<Uint8Array>;
    open(sealed: Uint8Array, key: string, about: Uint8Array): Promise<Uint8Array>;
  };
}

/** Under this name the key is kept, with whose copy it opens. */
const keyName = "financial-advisor-copy-v1";
const file = "workspace-copy",
  /** A copy is written here first, so the one before it stays until this one is whole. */
  draft = "workspace-copy.new";
/** A workspace can hold several megabytes, so changes that follow each other share one write. */
const soon = 1000,
  gap = 15_000;
type Key = { owner: string; key: string };
type Waiting = { owner: string; row: unknown; told: ((kept: boolean) => void)[] };

/** What a copy is bound to besides its key: it never opens for anyone else, or as another form. */
const about = (owner: string) => new TextEncoder().encode(`${keyName}|${owner}`);

export type Copies = ReturnType<typeof createCopies>;
export function createCopies({ secrets, files, cipher }: CopyStore, clock: Clock) {
  let queue: Promise<unknown> = Promise.resolve(),
    waiting: Waiting | null = null,
    written = -Infinity,
    cancel = () => {};
  // One after the other, so nothing is written after it was deleted.
  const inTurn = <T>(task: () => Promise<T>): Promise<T> => {
    const result = queue.then(task, task);
    queue = result.catch(() => {});
    return result;
  };
  async function readKey(): Promise<Key | null> {
    const text = await secrets.get(keyName);
    if (!text) return null;
    try {
      // TS-ESCAPE: the key is only ever written by this module. A damaged one opens nothing.
      const held: Key | null = JSON.parse(text);
      return held && { owner: held.owner, key: held.key };
    } catch {
      return { owner: "", key: "" };
    }
  }
  /** Deletes the key and the files. Each is tried, as either one alone opens nothing. */
  async function remove() {
    const results = await Promise.allSettled([secrets.remove(keyName), files.remove(file), files.remove(draft)]);
    for (const result of results) if (result.status === "rejected") throw result.reason;
  }
  async function write({ owner, row }: Waiting): Promise<boolean> {
    try {
      // A key that cannot be read now, as while the phone is locked, is not replaced.
      const held = await readKey();
      let key = held?.owner === owner ? held.key : "";
      if (!key) {
        await remove();
        key = await cipher.newKey();
        await secrets.set(keyName, JSON.stringify({ owner, key }));
      }
      const bytes = new TextEncoder().encode(JSON.stringify(row));
      await files.write(draft, await cipher.seal(bytes, key, about(owner)));
      await files.move(draft, file);
      return true;
    } catch {
      // The copy from before stays. It is older, which the server's answer makes good.
      await files.remove(draft).catch(() => {});
      return false;
    }
  }
  /** Writes what waits now, for example because the app goes to the background. */
  async function flush() {
    const next = waiting;
    if (!next) return;
    waiting = null;
    cancel();
    const kept = await inTurn(() => write(next));
    written = clock.now();
    for (const tell of next.told) tell(kept);
  }
  function giveUp() {
    cancel();
    for (const tell of waiting?.told ?? []) tell(false);
    waiting = null;
  }
  return {
    /** The copy of this person, or null. Someone else's, or one that does not open, is deleted. */
    load: (owner: string): Promise<unknown> =>
      inTurn(async () => {
        let held: Key | null, sealed: Uint8Array | null;
        try {
          held = await readKey();
          sealed = held && (await files.read(file));
        } catch {
          // The phone can't read it now, which says nothing about the copy.
          return null;
        }
        try {
          if (held?.owner !== owner || !sealed) throw Error("No copy");
          const bytes = await cipher.open(sealed, held.key, about(owner)),
            row: unknown = JSON.parse(new TextDecoder().decode(bytes));
          await files.remove(draft).catch(() => {});
          return row;
        } catch {
          await remove().catch(() => {});
          return null;
        }
      }),
    /** Keeps a row, soon. False when that failed, or when it was deleted before it was written. */
    save(owner: string, row: unknown): Promise<boolean> {
      if (waiting && waiting.owner !== owner) giveUp();
      return new Promise((tell) => {
        if (waiting) {
          waiting.row = row;
          waiting.told.push(tell);
          return;
        }
        waiting = { owner, row, told: [tell] };
        cancel = clock.later(Math.max(soon, written + gap - clock.now()), () => void flush());
      });
    },
    flush,
    clear(): Promise<void> {
      giveUp();
      return inTurn(remove);
    },
  };
}
