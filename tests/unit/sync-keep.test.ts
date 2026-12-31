import { test } from "node:test";
import assert from "node:assert/strict";
import { entryStep, firstTime } from "../../src/application/sync-changes.ts";
import { keepChanges } from "../../src/application/sync-keep.ts";
import { clone, normalizeWorkspace } from "../../src/domain/model.ts";
import { demoState } from "../../src/finance.ts";
import { createSecureStorage } from "../../src/platform/secure-storage.ts";

/** The storage of a phone, which can stop after a number of writes as when the app is closed. */
function phone() {
  const items = new Map<string, string>(),
    device = { left: Infinity };
  let number = 0;
  const alive = async () => {
    if (device.left-- <= 0) await new Promise(() => {});
  };
  const secure = createSecureStorage(
    {
      getItemAsync: async (key) => items.get(key) ?? null,
      async setItemAsync(key, value) {
        assert.match(key, /^[\w.-]+$/);
        assert.ok(Buffer.byteLength(value) <= 2048);
        await alive();
        items.set(key, value);
      },
      async deleteItemAsync(key) {
        await alive();
        items.delete(key);
      },
    },
    () => `chunk-${++number}`,
  );
  const store = { get: secure.getItem, set: secure.setItem, remove: secure.removeItem };
  return { items, device, keep: (owner = "sam") => keepChanges(store, owner) };
}
let number = 0;
/** A change as the storage gives it back: without the fields that are undefined. */
const change = (name: string, note = "") => clone(firstTime(
    normalizeWorkspace(demoState()),
    entryStep("transaction", {
      name,
      note,
      amount: "2.5",
      type: "expense",
      category: "Food & drink",
      accountId: "current",
      date: "2026-12-20",
    }),
    { uuid: () => `id-${++number}`, now: () => 0 },
  ).change);
const settled = () => new Promise((done) => setTimeout(done, 5));

test("changes come back in order, and nothing of a finished one stays on the phone", async () => {
  const { items, keep } = phone(),
    first = change("قهوة", "ملاحظة ".repeat(60)),
    second = change("Tea"),
    kept = keep();
  assert.deepEqual(await kept.load(), { changes: [], lost: [], settled: [] });
  // Both at once, as two quick saves do.
  assert.deepEqual(await Promise.all([kept.add(first), kept.add(second)]), [true, true]);
  assert.deepEqual(await keep().load(), { changes: [first, second], lost: [], settled: [] });
  await kept.remove([first.id]);
  assert.deepEqual((await keep().load()).changes, [second]);
  await kept.remove([second.id]);
  assert.equal(items.size, 0);
});
test("whenever the app is closed while a change is kept, it comes back whole or by its name", async () => {
  // How many writes one more change takes.
  const whole = phone();
  await whole.keep().load();
  const all = 1000;
  whole.device.left = all;
  const steady = whole.keep();
  await steady.load();
  await steady.add(change("Tea", "x".repeat(4000)));
  const writes = all - whole.device.left;
  assert.ok(writes > 3);
  let named = 0;
  for (let left = 1; left <= writes; left++) {
    const { device, keep } = phone(),
      kept = keep(),
      tea = change("Tea", "x".repeat(4000));
    await kept.load();
    device.left = left;
    void kept.add(tea);
    await settled();
    device.left = Infinity;
    const { changes, lost } = await keep().load();
    if (changes.length) assert.deepEqual(changes, [tea]);
    else if (lost.length) {
      named++;
      assert.deepEqual(lost, [{ id: tea.id, name: "Tea · 2.5", type: "entry" }]);
    }
    // The list itself takes the first two writes.
    if (left >= 2) assert.equal(changes.length + lost.length, 1, `after ${left} writes`);
  }
  assert.ok(named > 0);
});
test("whenever the app is closed while a change is removed, nothing is left without a name", async () => {
  for (const clear of [false, true])
    for (let left = 0; left < 12; left++) {
      const { items, device, keep } = phone(),
        kept = keep(),
        tea = change("Tea");
      await kept.load();
      await kept.add(tea);
      device.left = left;
      void (clear ? kept.clear() : kept.remove([tea.id]));
      await settled();
      device.left = Infinity;
      const again = keep(),
        { changes, lost } = await again.load();
      await again.remove([...changes, ...lost].map(({ id }) => id));
      const about = [...items.keys()].filter((key) => !/chunk-\d+\.\d+$/.test(key));
      assert.deepEqual(about, [], `after ${left} writes`);
    }
});
test("what could not be deleted goes with the next removal, or when all of it is cleared", async () => {
  for (const clear of [false, true])
    for (let call = 0; call < 6; call++) {
      const items = new Map<string, string>(),
        tea = change("Tea"),
        cake = change("Cake");
      let left = Infinity;
      const step = async () => {
          if (left-- === 0) throw Error("Keystore operation failed");
        },
        kept = keepChanges(
          {
            get: async (key) => step().then(() => items.get(key) ?? null),
            set: async (key, value) => step().then(() => void items.set(key, value)),
            remove: async (key) => step().then(() => void items.delete(key)),
          },
          "sam",
        );
      await kept.load();
      await kept.add(tea);
      left = call;
      await kept.remove([tea.id]).catch(() => {});
      left = Infinity;
      // It is not named again by what is kept after it.
      await kept.add(cake);
      assert.deepEqual([...items.values()].filter((text) => text.includes(tea.id) && text.includes("changes")), []);
      await (clear ? kept.clear() : kept.remove([cake.id]));
      assert.deepEqual([...items.keys()], [], `after ${call} calls`);
    }
});
