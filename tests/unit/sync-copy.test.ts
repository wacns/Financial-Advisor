import { test } from "node:test";
import assert from "node:assert/strict";
import { createCopies } from "../../src/application/sync-copy.ts";
import { must } from "../../src/guards.ts";
import { fakeClock, fakePhone } from "./sync-phone.ts";

const row = (note: string) => ({ currency: "BHD", note, savedChanges: ["a"] });
function start(phone = fakePhone()) {
  const time = fakeClock();
  return { phone, time, copies: createCopies(phone.store, time.clock) };
}
async function saved(note = "قهوة Coffee 2.5") {
  const all = start();
  void all.copies.save("sam", row(note));
  await all.time.pass(20_000);
  return all;
}

test("a copy comes back whole after a restart, and nothing of it can be read on the disk", async () => {
  const { phone } = await saved();
  assert.equal(phone.files.size, 1);
  assert.doesNotMatch(phone.text(), /Coffee|BHD|currency|sam/);
  assert.deepEqual(await start(phone).copies.load("sam"), row("قهوة Coffee 2.5"));
});
test("the disk is written at most once in a while, with what came last, and at once when the app goes away", async () => {
  const { phone, time, copies } = start(),
    kept = [1, 2, 3].map((n) => copies.save("sam", row(`Tea ${n}`)));
  assert.equal(phone.disk.writes, 0);
  await time.pass(1000);
  assert.equal(phone.disk.writes, 1);
  // The later row holds what the earlier ones did.
  assert.deepEqual(await Promise.all(kept), [true, true, true]);
  void copies.save("sam", row("Tea 4"));
  await time.pass(5000);
  assert.equal(phone.disk.writes, 1);
  await time.pass(10_000);
  assert.equal(phone.disk.writes, 2);
  void copies.save("sam", row("Tea 5"));
  await copies.flush();
  assert.equal(phone.disk.writes, 3);
  assert.deepEqual(await start(phone).copies.load("sam"), row("Tea 5"));
  // Nothing is left for the timer.
  await time.pass(60_000);
  assert.equal(phone.disk.writes, 3);
});
test("a copy never opens for someone else, and is deleted when they come", async () => {
  const { phone } = await saved(),
    again = start(phone).copies;
  assert.equal(await again.load("laila"), null);
  assert.ok(phone.empty());
  assert.equal(await again.load("sam"), null);
});
test("a copy that was put under another owner does not open", async () => {
  const { phone } = await saved(),
    [[name, text] = ["", ""]] = [...phone.secrets];
  phone.secrets.set(name, text.replace("sam", "laila"));
  assert.equal(await start(phone).copies.load("laila"), null);
  assert.ok(phone.empty());
});
test("a file that is damaged, cut short, or without its key counts as none, and is deleted", async () => {
  const breaks: ((phone: ReturnType<typeof fakePhone>, name: string, bytes: Uint8Array) => void)[] = [
    (phone, name, bytes) => phone.files.set(name, bytes.slice(0, bytes.length / 2)),
    (phone, name) => phone.files.set(name, new Uint8Array()),
    (phone, name, bytes) => phone.files.set(name, bytes.map((byte, i) => (i === 20 ? byte ^ 1 : byte))),
    (phone, name, bytes) => phone.files.set(name, bytes.map((byte, i) => (i === bytes.length - 1 ? byte ^ 1 : byte))),
    (phone) => phone.secrets.clear(),
    (phone) => phone.secrets.forEach((_, key) => phone.secrets.set(key, "not JSON")),
  ];
  for (const damage of breaks) {
    const { phone } = await saved(),
      [name, bytes] = must([...phone.files][0], "file");
    damage(phone, name, bytes);
    const { copies, time } = start(phone);
    assert.equal(await copies.load("sam"), null);
    assert.ok(phone.empty(), String(damage));
    // And a new one can be kept.
    void copies.save("sam", row("Tea"));
    await time.pass(1000);
    assert.deepEqual(await start(phone).copies.load("sam"), row("Tea"));
  }
});
test("whenever the app is closed during a write, the old copy, the new one or none opens", async () => {
  const outcomes = new Set<string>();
  for (const first of [true, false])
    for (let left = 0; left < 10; left++) {
      const { phone } = first ? start() : await saved("Old"),
        { copies, time } = start(phone);
      phone.disk.left = left;
      void copies.save("sam", row("New"));
      await time.pass(1000);
      phone.disk.left = Infinity;
      const again = start(phone),
        copy = await again.copies.load("sam");
      outcomes.add(JSON.stringify(copy));
      assert.ok(phone.files.size <= 1, "no half file is left");
      // The next write works, whatever was left.
      void again.copies.save("sam", row("Next"));
      await again.time.pass(1000);
      assert.deepEqual(await start(phone).copies.load("sam"), row("Next"));
    }
  assert.deepEqual([...outcomes].sort(), [row("New"), row("Old"), null].map((copy) => JSON.stringify(copy)).sort());
});
test("a full disk leaves the copy from before, and says that this one was not kept", async () => {
  const { phone, copies, time } = await saved("Old");
  phone.disk.full = true;
  const kept = copies.save("sam", row("New"));
  await time.pass(20_000);
  assert.equal(await kept, false);
  phone.disk.full = false;
  assert.deepEqual(await start(phone).copies.load("sam"), row("Old"));
});
test("nothing is written after the copy was deleted, also when a write was waiting or under way", async () => {
  for (const underWay of [false, true]) {
    const { phone, copies, time } = await saved("Old"),
      kept = copies.save("sam", row("New"));
    if (underWay) void copies.flush();
    await copies.clear();
    assert.equal(await kept, underWay);
    await time.pass(60_000);
    assert.ok(phone.empty());
    assert.equal(await copies.load("sam"), null);
  }
});
test("the key is deleted even when the file cannot be, and the other way round", async () => {
  for (const stuck of ["file", "key"]) {
    const { phone, copies } = await saved(),
      { files, secrets } = phone.store,
      fail = () => Promise.reject(Error("Not now"));
    if (stuck === "file") files.remove = fail;
    else secrets.remove = fail;
    await copies.clear().catch(() => {});
    assert.equal(phone.secrets.size, stuck === "key" ? 1 : 0);
    assert.equal(phone.files.size, stuck === "file" ? 1 : 0);
    assert.equal(await start(phone).copies.load("sam").catch(() => null), null);
  }
});
test("a key that the phone cannot read now hides the copy, but does not delete it", async () => {
  const { phone } = await saved(),
    { get } = phone.store.secrets;
  phone.store.secrets.get = () => Promise.reject(Error("The keystore is locked"));
  assert.equal(await start(phone).copies.load("sam"), null);
  phone.store.secrets.get = get;
  assert.deepEqual(await start(phone).copies.load("sam"), row("قهوة Coffee 2.5"));
  // Nor does a write in that moment, for example when the phone is locked as the app goes away.
  phone.store.secrets.get = () => Promise.reject(Error("The keystore is locked"));
  const { copies } = start(phone),
    kept = copies.save("sam", row("Tea"));
  await copies.flush();
  assert.equal(await kept, false);
  phone.store.secrets.get = get;
  assert.deepEqual(await start(phone).copies.load("sam"), row("قهوة Coffee 2.5"));
});
