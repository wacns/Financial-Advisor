// A phone for the tests of the encrypted copy: its files, its secrets and its clock.
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import type { Clock } from "../../src/application/sync.ts";
import type { CopyStore } from "../../src/application/sync-copy.ts";

/** Lets everything that is waiting only for an answer go on. */
export const idle = async () => {
  for (let i = 0; i < 25; i++) await new Promise((done) => setImmediate(done));
};
export function fakeClock() {
  let time = Date.parse("2026-12-20T09:00:00Z");
  const timers = new Set<{ at: number; run: () => void }>();
  const clock: Clock = {
    now: () => time,
    later(ms, run) {
      const timer = { at: time + ms, run };
      timers.add(timer);
      return () => timers.delete(timer);
    },
  };
  return {
    clock,
    pauses: () => [...timers].map((timer) => timer.at - time),
    async pass(ms: number) {
      time += ms;
      for (const timer of [...timers])
        if (timer.at <= time) {
          timers.delete(timer);
          timer.run();
        }
      await idle();
    },
  };
}
/** Real AES-GCM, in the form the phone's module gives it: the nonce, the text and the tag. */
export const cipher: CopyStore["cipher"] = {
  newKey: async () => randomBytes(32).toString("base64"),
  async seal(bytes, key, about) {
    const nonce = randomBytes(12),
      sealing = createCipheriv("aes-256-gcm", Buffer.from(key, "base64"), nonce).setAAD(about),
      text = [sealing.update(bytes), sealing.final()];
    return new Uint8Array(Buffer.concat([nonce, ...text, sealing.getAuthTag()]));
  },
  async open(sealed, key, about) {
    const tag = sealed.length - 16,
      opening = createDecipheriv("aes-256-gcm", Buffer.from(key, "base64"), sealed.slice(0, 12))
        .setAAD(about)
        .setAuthTag(sealed.slice(tag));
    return new Uint8Array(Buffer.concat([opening.update(sealed.slice(12, tag)), opening.final()]));
  },
};
/** The storage of a phone. It stays when the app is closed, and can stop after some steps. */
export function fakePhone() {
  const files = new Map<string, Uint8Array>(),
    secrets = new Map<string, string>(),
    /** How many more times something is written before the app is closed, or the disk is full. */
    disk = { left: Infinity, full: false, writes: 0 };
  const step = async () => {
    if (disk.left-- <= 0) await new Promise(() => {});
    if (disk.full) throw Error("No space left on device");
  };
  const store: CopyStore = {
    secrets: {
      get: async (key) => secrets.get(key) ?? null,
      async set(key, value) {
        await step();
        secrets.set(key, value);
      },
      async remove(key) {
        if (disk.left-- <= 0) await new Promise(() => {});
        secrets.delete(key);
      },
    },
    files: {
      read: async (name) => files.get(name) ?? null,
      async write(name, bytes) {
        // Closing the app during the write leaves the first half of the file.
        if (disk.left === 1) files.set(name, bytes.slice(0, bytes.length / 2));
        if (disk.left === 1) disk.left = 0;
        await step();
        files.set(name, bytes);
        disk.writes++;
      },
      async move(from, to) {
        // As on an iPhone: the old file is deleted first.
        await step();
        files.delete(to);
        await step();
        const bytes = files.get(from);
        if (!bytes) throw Error("No such file");
        files.set(to, bytes);
        files.delete(from);
      },
      async remove(name) {
        if (disk.left-- <= 0) await new Promise(() => {});
        files.delete(name);
      },
    },
    cipher,
  };
  return {
    store,
    files,
    secrets,
    disk,
    empty: () => files.size + secrets.size === 0,
    /** Everything on the disk as text, to look for what must not be there. */
    text: () => [...files.values()].map((bytes) => Buffer.from(bytes).toString("latin1")).join("\n"),
  };
}
