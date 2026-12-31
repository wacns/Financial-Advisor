import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeWorkspace } from "../../src/domain/model.ts";
import type { Workspace } from "../../src/domain/types.ts";
import { blankState, demoState } from "../../src/finance.ts";
import { field, must } from "../../src/guards.ts";
import { applyEntry } from "../../src/application/workspace.ts";
import type { EntryInput } from "../../src/application/workspace.ts";
import { entryStep, idsIn, planStep, sameData, undoStep, wholeStep } from "../../src/application/sync-changes.ts";
import { keepChanges } from "../../src/application/sync-keep.ts";
import { createSecureStorage } from "../../src/platform/secure-storage.ts";
import { NotReached, Refused, createSync } from "../../src/application/sync.ts";
import { reportNotice, unsavedText } from "../../src/application/sync-notices.ts";
import type { Clock, Keep, Report, Server, Snapshot } from "../../src/application/sync.ts";
import { commitmentStats } from "../../src/domain/commitments.ts";
import { importCSV } from "../../src/domain/imports.ts";

const start = (): Workspace => normalizeWorkspace(demoState());
/** Lets everything that is waiting only for an answer go on. */
const idle = async () => {
  for (let i = 0; i < 20; i++) await new Promise((done) => setImmediate(done));
};
/** As the database keeps JSON: without the order of keys, and without undefined. */
function jsonb(value: unknown): unknown {
  const plain: unknown = JSON.parse(JSON.stringify(value));
  const turn = (item: unknown): unknown =>
    Array.isArray(item)
      ? item.map(turn)
      : typeof item === "object" && item
        ? Object.fromEntries(Object.entries(item).reverse().map(([key, inner]) => [key, turn(inner)]))
        : item;
  return turn(plain);
}
type Trouble = "offline" | "lost" | "refused";
type ServerState = {
  row: unknown;
  reads: number;
  writes: number;
  /** What goes wrong next, one for each write. */
  trouble: Trouble[];
  /** Nothing is reached while this is set. */
  offline: boolean;
  /** Whether a write is refused when the row is no longer the one that was read. */
  compares: boolean;
  /** Runs between the read and the write of the device under test. */
  beforeWrite: () => void;
  /** Set to hold every answer to a write until it is done. */
  held: Promise<void> | null;
};
/** One saved row, which other devices write too. */
function fakeServer(first: unknown = start()) {
  const state: ServerState = {
    row: first === null ? null : jsonb(first),
    reads: 0,
    writes: 0,
    trouble: [],
    offline: false,
    compares: false,
    beforeWrite: () => {},
    held: null,
  };
  const server: Server = {
    async read() {
      if (state.offline) throw Error("Failed to fetch");
      state.reads++;
      const row = structuredClone(state.row);
      await Promise.resolve();
      return row;
    },
    async write(next, read) {
      if (state.offline) throw Error("Failed to fetch");
      const trouble = state.trouble.shift();
      if (trouble === "offline") throw Error("Failed to fetch");
      if (trouble === "refused") throw new Refused("permission denied");
      const { beforeWrite } = state;
      state.beforeWrite = () => {};
      beforeWrite();
      if (state.compares && !sameData(read, state.row)) return false;
      if (state.held) await state.held;
      state.row = jsonb(next);
      state.writes++;
      if (trouble === "lost") throw Error("Failed to fetch");
      return true;
    },
  };
  /** Another device, with this version or, when `forgets` is set, with a copy it read earlier. */
  function other(kind: string, data: EntryInput, id?: string | null, copy: unknown = state.row) {
    state.row = jsonb(applyEntry(copy, kind, data, id));
  }
  const saved = () => normalizeWorkspace(state.row);
  return Object.assign(state, { server, other, saved });
}
function fakeClock() {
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
function memory() {
  const values = new Map<string, string>();
  return {
    values,
    store: {
      get: async (key: string) => values.get(key) ?? null,
      set: async (key: string, value: string) => void values.set(key, value),
      remove: async (key: string) => void values.delete(key),
    },
  };
}
let number = 0;
function device(server: Server, { keep = null, time = fakeClock() }: { keep?: Keep | null; time?: ReturnType<typeof fakeClock> } = {}) {
  const seen: Snapshot[] = [],
    reports: Report[] = [];
  const sync = createSync({
    server,
    keep,
    clock: time.clock,
    uuid: () => `id-${++number}`,
    changed: (snapshot) => seen.push(snapshot),
    report: (report) => reports.push(report),
  });
  const shown = () => must(sync.snapshot().workspace, "workspace");
  return {
    sync,
    time,
    seen,
    reports,
    shown,
    save: (kind: string, data: EntryInput, id?: string | null) => sync.save(entryStep(kind, data, id)),
    async open() {
      await sync.open(start());
      await idle();
    },
  };
}
const coffee = (name = "Coffee", amount = "2.5"): EntryInput => ({
  name,
  amount,
  type: "expense",
  category: "Food & drink",
  accountId: "current",
  date: "2026-12-20",
});
const balance = (state: Workspace, id = "current") => state.accounts.find((a) => a.id === id)?.balance;
const called = (state: Workspace, name: string) => state.transactions.filter((t) => t.name === name);
const opening = 1240.5;

test("a change is on screen at once and is written behind it", async () => {
  const cloud = fakeServer(),
    phone = device(cloud.server);
  await phone.open();
  phone.save("transaction", coffee());
  assert.equal(balance(phone.shown()), 1238);
  assert.equal(phone.sync.snapshot().sync, "saving");
  assert.equal(cloud.writes, 0);
  await idle();
  assert.equal(phone.sync.snapshot().sync, "saved");
  assert.equal(cloud.writes, 1);
  assert.equal(balance(cloud.saved()), 1238);
  assert.ok(sameData({ ...cloud.saved(), savedChanges: undefined }, phone.shown()));
});
test("a change that cannot be made is refused at once, and nothing is written", async () => {
  const cloud = fakeServer(),
    phone = device(cloud.server);
  await phone.open();
  assert.throws(() => phone.save("transaction", coffee("Coffee", "0")), /greater than zero/);
  assert.throws(() => phone.save("deleteTransaction", {}, "nothing"), /not found/);
  await idle();
  assert.equal(cloud.writes, 0);
  assert.equal(phone.sync.snapshot().sync, "saved");
});
test("quick saves all arrive once, and those that wait are written together", async () => {
  const cloud = fakeServer(),
    phone = device(cloud.server);
  await phone.open();
  let release = () => {};
  cloud.held = new Promise((done) => (release = done));
  phone.save("transaction", coffee("One", "1"));
  await idle();
  for (const name of ["Two", "Three", "Four"]) phone.save("transaction", coffee(name, "1"));
  assert.equal(phone.sync.snapshot().unsaved, 4);
  cloud.held = null;
  release();
  await idle();
  assert.equal(cloud.writes, 2);
  assert.equal(balance(cloud.saved()), opening - 4);
  for (const name of ["One", "Two", "Three", "Four"]) assert.equal(called(cloud.saved(), name).length, 1);
  assert.deepEqual(phone.sync.snapshot().sync, "saved");
});
test("a write whose answer was lost is not made again", async () => {
  const cloud = fakeServer(),
    phone = device(cloud.server);
  await phone.open();
  cloud.trouble = ["lost"];
  phone.save("transaction", coffee());
  await idle();
  assert.equal(phone.sync.snapshot().sync, "waiting");
  await phone.time.pass(2000);
  assert.equal(phone.sync.snapshot().sync, "saved");
  assert.equal(cloud.writes, 1);
  assert.equal(balance(cloud.saved()), 1238);
  assert.equal(balance(phone.shown()), 1238);
});
test("a lost answer is recognized under what another device saved on top", async () => {
  for (const wipe of [false, true]) {
    const cloud = fakeServer(),
      phone = device(cloud.server);
    await phone.open();
    cloud.trouble = ["lost"];
    phone.save("transaction", coffee());
    phone.save("budget", { category: "Home", limit: "400" });
    await idle();
    cloud.other("transaction", coffee("Tea", "1"));
    // Even without the list of changes, the new record's own id shows that it is there.
    if (wipe) Reflect.deleteProperty(Object(cloud.row), "savedChanges");
    await phone.time.pass(2000);
    assert.equal(balance(cloud.saved()), opening - 3.5);
    assert.equal(called(cloud.saved(), "Coffee").length, 1);
    assert.equal(cloud.saved().budgets.filter((b) => b.category === "Home").length, 1);
    assert.ok(sameData(phone.shown(), { ...cloud.saved(), savedChanges: undefined }));
  }
});
test("a record that arrived and was then deleted elsewhere does not come back", async () => {
  const cloud = fakeServer(),
    phone = device(cloud.server);
  await phone.open();
  cloud.trouble = ["lost"];
  phone.save("transaction", coffee());
  await idle();
  cloud.other("deleteTransaction", {}, must(called(cloud.saved(), "Coffee")[0], "coffee").id);
  await phone.time.pass(2000);
  assert.equal(called(cloud.saved(), "Coffee").length, 0);
  assert.equal(called(phone.shown(), "Coffee").length, 0);
  assert.equal(balance(cloud.saved()), opening);
});
test("what another device saved is kept, and a replay keeps the ids that were seen", async () => {
  const cloud = fakeServer(),
    phone = device(cloud.server);
  await phone.open();
  cloud.other("transaction", coffee("Tea", "1"));
  phone.save("transaction", coffee());
  const { id } = must(called(phone.shown(), "Coffee")[0], "coffee");
  await idle();
  assert.equal(balance(cloud.saved()), opening - 3.5);
  assert.equal(called(cloud.saved(), "Coffee")[0]?.id, id);
  assert.equal(called(phone.shown(), "Tea").length, 1);
  assert.deepEqual(phone.reports, []);
});
test("a corrected balance moves by as much as it did, and a renamed account moves nothing", async () => {
  const cloud = fakeServer(),
    phone = device(cloud.server);
  await phone.open();
  const account = must(phone.shown().accounts[0], "account");
  cloud.other("transaction", coffee("Tea", "1"));
  phone.save("editAccount", { ...account, name: "Renamed" }, "current");
  phone.save("reconcile", { balance: "1250.5" }, "current");
  await idle();
  assert.equal(cloud.saved().accounts[0]?.name, "Renamed");
  assert.equal(balance(cloud.saved()), opening - 1 + 10);
  assert.deepEqual(
    cloud.saved().transactions.filter((t) => t.type === "adjustment").map((t) => t.amount),
    [10],
  );
});
test("when someone else saves between the read and the write, the row is read again", async () => {
  const cloud = fakeServer(),
    phone = device(cloud.server);
  await phone.open();
  cloud.compares = true;
  cloud.beforeWrite = () => cloud.other("transaction", coffee("Tea", "1"));
  phone.save("transaction", coffee());
  await idle();
  assert.equal(cloud.writes, 1);
  assert.equal(balance(cloud.saved()), opening - 3.5);
  assert.equal(balance(phone.shown()), opening - 3.5);
});
test("two devices that write at the same moment both keep their change", async () => {
  const cloud = fakeServer(),
    phone = device(cloud.server),
    laptop = device(cloud.server);
  await phone.open();
  await laptop.open();
  // The phone read the row before the laptop wrote it, and writes after.
  let release = () => {};
  cloud.held = new Promise((done) => (release = done));
  phone.save("transaction", coffee());
  await idle();
  cloud.held = null;
  laptop.save("transaction", coffee("Tea", "1"));
  await idle();
  assert.equal(called(cloud.saved(), "Tea").length, 1);
  release();
  await idle();
  assert.equal(called(cloud.saved(), "Tea").length, 0);
  // The laptop notices the next time it looks.
  await laptop.sync.refresh();
  await idle();
  await phone.sync.refresh();
  assert.equal(balance(cloud.saved()), opening - 3.5);
  for (const { shown } of [phone, laptop]) assert.equal(balance(shown()), opening - 3.5);
  for (const name of ["Coffee", "Tea"]) assert.equal(called(cloud.saved(), name).length, 1);
});
test("a change that an older copy was saved over is written again", async () => {
  const cloud = fakeServer(),
    phone = device(cloud.server);
  await phone.open();
  const old = structuredClone(cloud.row);
  phone.save("transaction", coffee());
  phone.save("deleteTransaction", {}, "1");
  await idle();
  cloud.other("transaction", coffee("Tea", "1"), null, old);
  assert.equal(called(cloud.saved(), "Coffee").length, 0);
  await phone.sync.refresh();
  await idle();
  assert.equal(called(cloud.saved(), "Coffee").length, 1);
  assert.equal(called(cloud.saved(), "Tea").length, 1);
  assert.ok(!cloud.saved().transactions.some((t) => t.id === "1"));
  assert.equal(balance(cloud.saved()), opening - 3.5 + 32.475);
});
test("without a connection the change stays, with growing pauses, until it is saved", async () => {
  const cloud = fakeServer(),
    phone = device(cloud.server);
  await phone.open();
  cloud.offline = true;
  phone.save("transaction", coffee());
  await idle();
  const pauses: number[] = [];
  for (let i = 0; i < 7; i++) {
    const pause = must(phone.time.pauses()[0], "pause");
    pauses.push(pause);
    assert.equal(phone.sync.snapshot().sync, "waiting");
    await phone.time.pass(pause);
  }
  assert.deepEqual(pauses, [2000, 4000, 8000, 16000, 32000, 60000, 60000]);
  assert.equal(balance(phone.shown()), 1238);
  assert.deepEqual(phone.reports, [{ type: "waiting", kept: false }]);
  cloud.offline = false;
  await phone.sync.wake();
  await idle();
  assert.equal(balance(cloud.saved()), 1238);
  assert.equal(phone.sync.snapshot().sync, "saved");
  assert.deepEqual(phone.reports.at(-1), { type: "saved" });
  assert.deepEqual(phone.time.pauses(), []);
});
test("coming back during a request that hangs tries again as soon as it ends", async () => {
  const cloud = fakeServer();
  let fail = () => {};
  const phone = device({
    ...cloud.server,
    read: () => (cloud.reads === 1 && !cloud.offline ? new Promise((_, no) => (fail = () => no(Error("Failed to fetch")))) : cloud.server.read()),
  });
  await phone.open();
  phone.save("transaction", coffee());
  await idle();
  void phone.sync.wake();
  cloud.reads = 5;
  fail();
  await idle();
  assert.deepEqual(phone.time.pauses(), [0]);
  await phone.time.pass(0);
  assert.equal(balance(cloud.saved()), 1238);
});
test("a refusal is said, is not tried again by itself, and nothing is dropped", async () => {
  const cloud = fakeServer(),
    phone = device(cloud.server);
  await phone.open();
  cloud.trouble = ["refused"];
  phone.save("transaction", coffee());
  await idle();
  assert.deepEqual(phone.reports, [{ type: "refused", problem: "permission denied" }]);
  assert.equal(phone.sync.snapshot().sync, "waiting");
  assert.deepEqual(phone.time.pauses(), []);
  assert.equal(balance(phone.shown()), 1238);
  await phone.sync.wake();
  await idle();
  assert.equal(phone.sync.snapshot().sync, "saved");
  assert.equal(balance(cloud.saved()), 1238);
});
test("changes survive a restart, whether or not they had arrived", async () => {
  for (const trouble of ["offline", "lost"] as const) {
    const cloud = fakeServer(),
      { store, values } = memory(),
      phone = device(cloud.server, { keep: keepChanges(store, "sam") });
    await phone.open();
    cloud.trouble = [trouble];
    phone.save("transaction", coffee());
    phone.save("pinTransaction", {}, "2");
    const seen = phone.shown();
    await idle();
    assert.deepEqual(phone.reports, [{ type: "waiting", kept: true }]);
    assert.ok(![...values.values()].some((value) => value.includes("Alosra")), "only the changes are kept");
    // The app is closed here, and one more change was made before that.
    phone.sync.rest();
    const again = device(cloud.server, { keep: keepChanges(store, "sam") });
    await again.open();
    assert.equal(again.sync.snapshot().sync, "saved");
    assert.ok(sameData(again.shown(), seen));
    assert.equal(balance(cloud.saved()), 1238);
    assert.equal(cloud.writes, 1);
    assert.equal(cloud.saved().transactions.filter((t) => t.pinned).length, 1);
    assert.equal(values.size, 0);
  }
});
test("a restart between the write and its answer applies only what had not arrived", async () => {
  const cloud = fakeServer(),
    { store } = memory(),
    phone = device(cloud.server, { keep: keepChanges(store, "sam") });
  await phone.open();
  cloud.trouble = ["lost"];
  phone.save("transaction", coffee("Arrived"));
  await idle();
  cloud.offline = true;
  phone.save("transaction", coffee("Not yet"));
  await idle();
  phone.sync.rest();
  cloud.offline = false;
  const again = device(cloud.server, { keep: keepChanges(store, "sam") });
  await again.open();
  assert.equal(balance(cloud.saved()), opening - 5);
  for (const name of ["Arrived", "Not yet"]) assert.equal(called(cloud.saved(), name).length, 1);
});
test("what is too large to keep is named after a restart, unless it had arrived", async () => {
  for (const trouble of ["offline", "lost"] as const) {
    const cloud = fakeServer(),
      { store, values } = memory(),
      phone = device(cloud.server, { keep: keepChanges(store, "sam") });
    await phone.open();
    cloud.trouble = [trouble];
    phone.save("warranty", {
      name: "Fridge",
      purchased: "2026-01-01",
      expires: "2027-01-01",
      receipt: `data:image/png;base64,${"A".repeat(400_000)}`,
    });
    await idle();
    assert.deepEqual(phone.reports, [{ type: "waiting", kept: false }]);
    assert.ok([...values.values()].every((value) => value.length < 1000));
    phone.sync.rest();
    const again = device(cloud.server, { keep: keepChanges(store, "sam") });
    await again.open();
    assert.equal(again.reports[0]?.type, trouble === "lost" ? undefined : "lost");
    if (again.reports[0])
      assert.equal(
        reportNotice(again.reports[0], (text) => text).text,
        "The app closed before this was saved. Enter it again: Fridge",
      );
    assert.equal(values.size, 0);
  }
});
test("one person's changes never reach another's workspace", async () => {
  const sams = fakeServer(),
    lails = fakeServer(),
    { store, values } = memory(),
    phone = device(sams.server, { keep: keepChanges(store, "sam") });
  await phone.open();
  sams.offline = true;
  phone.save("transaction", coffee());
  await idle();
  phone.sync.rest();
  const next = device(lails.server, { keep: keepChanges(store, "laila") });
  await next.open();
  assert.equal(balance(next.shown()), opening);
  assert.equal(lails.writes, 0);
  assert.equal(values.size, 0);
  assert.deepEqual(next.reports, []);
});
test("a device that cannot read what it kept leaves it alone and still opens", async () => {
  const cloud = fakeServer(),
    { store, values } = memory(),
    first = device(cloud.server, { keep: keepChanges(store, "sam") });
  await first.open();
  cloud.offline = true;
  first.save("transaction", coffee());
  await idle();
  first.sync.rest();
  cloud.offline = false;
  const before = new Map(values),
    locked = { ...store, get: async () => Promise.reject(Error("Keychain unavailable")) },
    second = device(cloud.server, { keep: keepChanges(locked, "sam") });
  await second.open();
  second.save("transaction", coffee("Tea", "1"));
  await idle();
  assert.deepEqual(values, before);
  const third = device(cloud.server, { keep: keepChanges(store, "sam") });
  await third.open();
  assert.equal(balance(cloud.saved()), opening - 3.5);
});
test("a change that no longer fits is named and dropped, and the others are saved", async () => {
  const cloud = fakeServer(),
    phone = device(cloud.server);
  await phone.open();
  cloud.other("record", { ...coffee("", "11"), scheduledFor: must(cloud.saved().recurring[1], "bill").nextDue }, "ewa-plan");
  phone.save(
    "record",
    { accountId: "current", amount: "12", date: "2026-12-20", scheduledFor: must(phone.shown().recurring[1], "bill").nextDue },
    "ewa-plan",
  );
  phone.save("transaction", coffee());
  await idle();
  assert.equal(balance(cloud.saved()), opening - 11 - 2.5);
  assert.equal(phone.reports.length, 1);
  assert.equal(
    reportNotice(must(phone.reports[0], "report"), (text) => text).text,
    "Your workspace changed on another device, so this was not saved: EWA electricity & water · 12 (This payment has already been recorded or the schedule changed. Refresh and check the next due date.)",
  );
  assert.ok(sameData(phone.shown(), { ...cloud.saved(), savedChanges: undefined }));
});
test("deleting what another device deleted already is done, not a problem", async () => {
  const cloud = fakeServer(),
    phone = device(cloud.server);
  await phone.open();
  cloud.other("deleteTransaction", {}, "1");
  phone.save("deleteTransaction", {}, "1");
  await idle();
  assert.deepEqual(phone.reports, []);
  assert.equal(phone.sync.snapshot().sync, "saved");
  assert.equal(balance(cloud.saved()), opening + 32.475);
});
/** Deletes a transaction and gives what its notice would offer. */
function remove(phone: ReturnType<typeof device>, id: string) {
  const before = phone.shown(),
    change = phone.save("deleteTransaction", {}, id),
    step = undoStep(change, before, phone.shown());
  return () => phone.sync.save(step);
}
test("a delete is taken back before and after it was written, and keeps what came since", async () => {
  for (const written of [false, true]) {
    const cloud = fakeServer(),
      phone = device(cloud.server);
    await phone.open();
    if (!written) cloud.other("transaction", coffee("Tea", "1"));
    const undo = remove(phone, "1");
    if (written) {
      await idle();
      cloud.other("transaction", coffee("Tea", "1"));
    }
    assert.equal(cloud.writes, written ? 1 : 0);
    phone.save("transaction", coffee());
    undo();
    await idle();
    assert.equal(balance(cloud.saved()), opening - 3.5);
    assert.equal(cloud.saved().transactions.filter((t) => t.id === "1").length, 1);
    assert.equal(called(cloud.saved(), "Tea").length, 1);
    assert.deepEqual(phone.reports, []);
    assert.equal(phone.sync.snapshot().sync, "saved");
  }
});
test("a delete and its undo that waited together leave the record, also when the answer was lost", async () => {
  for (const trouble of ["offline", "lost"] as const)
    for (const restart of [false, true]) {
      const cloud = fakeServer(),
        { store } = memory(),
        phone = device(cloud.server, { keep: keepChanges(store, "sam") });
      await phone.open();
      cloud.trouble = [trouble];
      phone.save("transaction", coffee());
      remove(phone, "1")();
      await idle();
      assert.equal(phone.sync.snapshot().sync, "waiting");
      let now = phone;
      if (restart) {
        phone.sync.rest();
        now = device(cloud.server, { keep: keepChanges(store, "sam") });
        await now.open();
      } else await phone.time.pass(2000);
      assert.equal(now.sync.snapshot().sync, "saved");
      assert.equal(cloud.saved().transactions.filter((t) => t.id === "1").length, 1);
      assert.equal(balance(cloud.saved()), 1238);
      assert.deepEqual(now.reports.filter((report) => report.type === "dropped"), []);
    }
});
test("something turned over ends as the person wanted, whatever another device did", async () => {
  const cloud = fakeServer(),
    phone = device(cloud.server);
  await phone.open();
  cloud.other("pinTransaction", {}, "2");
  cloud.row = jsonb({ ...cloud.saved(), recurring: cloud.saved().recurring.map((r) => ({ ...r, paused: true })) });
  phone.save("pinTransaction", {}, "2");
  phone.sync.save(planStep(phone.shown(), "pause", "ewa-plan"));
  phone.sync.save(planStep(phone.shown(), "archive", "home-refresh"));
  await idle();
  assert.equal(cloud.saved().transactions.find((t) => t.id === "2")?.pinned, true);
  assert.equal(cloud.saved().recurring.find((r) => r.id === "ewa-plan")?.paused, true);
  assert.equal(cloud.saved().projects[0]?.archived, true);
  // Twice is back again.
  phone.save("pinTransaction", {}, "2");
  phone.save("pinTransaction", {}, "2");
  phone.save("pinTransaction", {}, "2");
  await idle();
  assert.equal(cloud.saved().transactions.find((t) => t.id === "2")?.pinned, false);
});
test("a restore during a pending write replaces everything before it", async () => {
  const cloud = fakeServer(),
    phone = device(cloud.server);
  await phone.open();
  let release = () => {};
  cloud.held = new Promise((done) => (release = done));
  phone.save("transaction", coffee());
  await idle();
  const backup = normalizeWorkspace({ ...blankState(), accounts: [{ id: "a", name: "Restored", balance: 7 }] });
  phone.sync.save(wholeStep(phone.shown(), backup));
  phone.save("transaction", { ...coffee("After", "1"), accountId: "a" });
  assert.equal(phone.shown().accounts[0]?.name, "Restored");
  cloud.held = null;
  release();
  await idle();
  assert.deepEqual(cloud.saved().transactions.map((t) => t.name), ["After"]);
  assert.equal(balance(cloud.saved(), "a"), 6);
  assert.ok(sameData(phone.shown(), { ...cloud.saved(), savedChanges: undefined }));
  await phone.sync.refresh();
  await idle();
  assert.deepEqual(cloud.saved().transactions.map((t) => t.name), ["After"]);
});
test("imported records are added to what another device saved", async () => {
  const cloud = fakeServer(),
    phone = device(cloud.server);
  await phone.open();
  cloud.other("transaction", coffee("Tea", "1"));
  const { state } = importCSV(
      phone.shown(),
      "date,type,amount,category,name\n2026-12-01,expense,3,Other,First\n2026-12-02,income,5,Income,Second",
      "current",
    ),
    step = wholeStep(phone.shown(), state);
  assert.equal(step.type, "add");
  phone.sync.save(step);
  assert.ok(sameData(phone.shown(), state));
  await idle();
  assert.equal(balance(cloud.saved()), opening - 1 - 3 + 5);
  assert.deepEqual(cloud.saved().transactions.slice(0, 3).map((t) => t.name), ["Second", "First", "Tea"]);
});
test("signing out during a write waits for it, and gives up after a while", async () => {
  const cloud = fakeServer(),
    { store, values } = memory(),
    phone = device(cloud.server, { keep: keepChanges(store, "sam") });
  await phone.open();
  let release = () => {};
  cloud.held = new Promise((done) => (release = done));
  phone.save("transaction", coffee());
  const patient = phone.sync.flush(4000);
  await idle();
  release();
  assert.deepEqual(await patient, []);
  cloud.held = new Promise((done) => (release = done));
  phone.save("transaction", coffee("Tea", "1"));
  const hasty = phone.sync.flush(4000);
  await phone.time.pass(4000);
  const unsaved = await hasty;
  assert.equal(unsavedText(unsaved, (text) => text), "Signing out now loses what is not saved yet: Tea · 1");
  // The person signs out all the same.
  await phone.sync.close();
  const shows = phone.seen.length;
  release();
  await idle();
  assert.equal(phone.seen.length, shows);
  assert.equal(values.size, 0);
  assert.equal(phone.sync.snapshot().workspace, null);
  assert.throws(() => phone.save("transaction", coffee()), /Sign in/);
});
test("someone who was signed out finds the changes when they sign in again", async () => {
  const cloud = fakeServer(),
    phone = device(cloud.server);
  await phone.open();
  cloud.trouble = ["refused"];
  phone.save("transaction", coffee());
  await idle();
  phone.sync.rest();
  await phone.sync.wake();
  assert.equal(cloud.writes, 0);
  await phone.open();
  assert.equal(balance(cloud.saved()), 1238);
  assert.equal(phone.sync.snapshot().sync, "saved");
});
const fresh = (phone: ReturnType<typeof device>, kind: "newStart" | "clearAll" = "newStart", seen = phone.shown()) =>
  phone.sync.now(entryStep(kind, {}), 4000, seen);
test("a fresh start is on the server before it is on screen, and its undo as well", async () => {
  for (const kind of ["newStart", "clearAll"] as const) {
    const cloud = fakeServer(),
      { values, store } = memory(),
      phone = device(cloud.server, { keep: keepChanges(store, "me") });
    await phone.open();
    const before = phone.shown();
    let release = () => {};
    cloud.held = new Promise((done) => (release = done));
    const work = fresh(phone, kind);
    await idle();
    assert.equal(phone.shown(), before);
    // Nothing waits, so nothing can go later by itself.
    assert.deepEqual([phone.sync.snapshot().unsaved, values.size], [0, 0]);
    cloud.held = null;
    release();
    const made = must(await work, "written");
    assert.deepEqual([cloud.saved().transactions, phone.shown().transactions], [[], []]);
    assert.equal(balance(cloud.saved()), kind === "newStart" ? opening : undefined);
    assert.equal(phone.sync.snapshot().sync, "saved");
    // Another device goes on from there, and that stays.
    cloud.other("account", { name: "New bank", type: "Cash", balance: "7", currency: "BHD" });
    await phone.sync.now(undoStep(made.change, made.before, made.after), 4000);
    for (const state of [cloud.saved(), phone.shown()]) {
      assert.equal(state.transactions.length, before.transactions.length);
      assert.equal(state.accounts.length, before.accounts.length + 1);
      assert.equal(balance(state), opening);
      assert.equal(state.settings.freshStart, undefined);
    }
    assert.deepEqual(phone.reports, []);
  }
});
test("a fresh start that does not reach the server never happens later", async () => {
  for (const kind of ["newStart", "clearAll"] as const)
    for (const trouble of ["read", "write"]) {
      const cloud = fakeServer(),
        { values, store } = memory(),
        phone = device(cloud.server, { keep: keepChanges(store, "me") });
      await phone.open();
      if (trouble === "read") cloud.offline = true;
      else cloud.trouble = ["offline"];
      await assert.rejects(fresh(phone, kind), (error) => error instanceof NotReached && /no connection/.test(error.message));
      cloud.offline = false;
      assert.deepEqual([phone.sync.snapshot().unsaved, phone.sync.snapshot().sync, values.size], [0, "saved", 0]);
      for (let i = 0; i < 5; i++) cloud.other("transaction", coffee(`Lunch ${i}`, "1"));
      await phone.time.pass(60_000);
      await phone.sync.wake();
      const again = device(cloud.server, { keep: keepChanges(store, "me") });
      await again.open();
      for (const state of [cloud.saved(), phone.shown(), again.shown()])
        assert.equal(state.transactions.length, start().transactions.length + 5);
    }
});
test("a fresh start whose answer was lost is recognized, or said to be unknown", async () => {
  const cloud = fakeServer(),
    phone = device(cloud.server);
  await phone.open();
  cloud.trouble = ["lost"];
  assert.ok(await fresh(phone));
  assert.deepEqual([cloud.writes, phone.shown().transactions], [1, []]);
  const other = fakeServer(),
    tablet = device(other.server);
  await tablet.open();
  other.trouble = ["lost"];
  other.beforeWrite = () => (other.offline = true);
  await assert.rejects(fresh(tablet), /not known whether/);
  other.offline = false;
  await tablet.sync.wake();
  assert.deepEqual([other.writes, tablet.shown().transactions, tablet.reports], [1, [], []]);
});
test("one whose answer was lost can be asked for again, and still be undone", async () => {
  for (const kind of ["newStart", "clearAll"] as const)
    for (const back of [false, true]) {
      const cloud = fakeServer(),
        phone = device(cloud.server);
      await phone.open();
      const seen = phone.shown(),
        // The write arrives, and then nothing more comes through.
        cut = () => ((cloud.trouble = ["lost"]), (cloud.beforeWrite = () => (cloud.offline = true)));
      cut();
      await assert.rejects(fresh(phone, kind, seen), /not known whether/);
      // Still without a connection, it is still not known.
      await assert.rejects(fresh(phone, kind, seen), /not known whether/);
      cloud.offline = false;
      if (back) await phone.sync.wake();
      const made = must(await fresh(phone, kind, seen), "written"),
        step = undoStep(made.change, made.before, made.after);
      assert.deepEqual([cloud.writes, phone.shown().transactions], [1, []]);
      cut();
      await assert.rejects(phone.sync.now(step, 4000), /not known whether/);
      cloud.offline = false;
      if (back) await phone.sync.wake();
      assert.ok(await phone.sync.now(step, 4000));
      assert.equal(cloud.writes, 2);
      for (const state of [cloud.saved(), phone.shown()])
        assert.equal(state.transactions.length, start().transactions.length);
    }
});
test("one that arrives only after the server was asked again is recognized too", async () => {
  const cloud = fakeServer(),
    late: (() => Promise<unknown>)[] = [],
    phone = device({
      ...cloud.server,
      write: async (next, row) => {
        if (late.length) return cloud.server.write(next, row);
        late.push(() => cloud.server.write(next, row));
        throw Error("Failed to fetch");
      },
    });
  await phone.open();
  const seen = phone.shown();
  await assert.rejects(fresh(phone, "clearAll", seen), /no connection/);
  await must(late[0], "write")();
  const made = must(await fresh(phone, "clearAll", seen), "written");
  assert.deepEqual([cloud.writes, phone.shown().accounts], [1, []]);
  await phone.sync.now(undoStep(made.change, made.before, made.after), 4000);
  assert.ok(sameData(phone.shown(), seen));
});
test("one whose answer was lost is made again after a backup was restored", async () => {
  for (const by of ["phone", "laptop"]) {
    const cloud = fakeServer(),
      phone = device(cloud.server),
      laptop = device(cloud.server);
    await phone.open();
    const seen = phone.shown();
    cloud.trouble = ["lost"];
    cloud.beforeWrite = () => (cloud.offline = true);
    await assert.rejects(fresh(phone), /not known whether/);
    cloud.offline = false;
    await phone.sync.wake();
    await laptop.open();
    (by === "phone" ? phone : laptop).sync.save({ type: "replace", workspace: structuredClone(seen) });
    await idle();
    assert.equal(cloud.saved().transactions.length, seen.transactions.length);
    assert.ok(await fresh(phone, "newStart", seen));
    assert.deepEqual([cloud.saved().transactions, phone.shown().transactions], [[], []]);
  }
});
test("signing out waits for a fresh start or its undo that is on its way", async () => {
  const cloud = fakeServer(),
    phone = device(cloud.server);
  await phone.open();
  const made = must(await fresh(phone, "clearAll"), "written");
  let release = () => {};
  cloud.held = new Promise((done) => (release = done));
  const work = phone.sync.now(undoStep(made.change, made.before, made.after), 60_000);
  await idle();
  assert.deepEqual([phone.sync.snapshot().making, phone.sync.snapshot().unsaved], [true, 0]);
  // It is named when it takes too long, and by the same id each time.
  const asked = async () => {
    const left = phone.sync.flush(5000);
    await idle();
    await phone.time.pass(5000);
    return left;
  };
  const [first] = await asked(),
    [second] = await asked();
  assert.deepEqual([first?.type, second], ["undo", first]);
  const left = phone.sync.flush(5000);
  phone.save("account", { name: "Wallet", type: "Cash", balance: "3", currency: "BHD" });
  cloud.held = null;
  release();
  assert.deepEqual(await left, []);
  assert.ok(await work);
  assert.equal(phone.sync.snapshot().making, false);
  assert.equal(cloud.saved().accounts.length, start().accounts.length + 1);
});
test("a fresh start that takes too long is given up, and one behind another read is not", async () => {
  const cloud = fakeServer(),
    phone = device({ ...cloud.server, read: () => (slow ? new Promise(() => {}) : cloud.server.read()) });
  let slow = false;
  await phone.open();
  slow = true;
  const hasty = assert.rejects(fresh(phone), NotReached);
  await idle();
  await phone.time.pass(4000);
  await hasty;
  slow = false;
  // Coming back to the app asks the server as well.
  const work = fresh(phone);
  await phone.sync.wake();
  assert.ok(await work);
  assert.deepEqual([cloud.saved().transactions, phone.shown().transactions], [[], []]);
});
test("a fresh start takes nothing that the person did not see", async () => {
  const cloud = fakeServer(),
    phone = device(cloud.server);
  await phone.open();
  const seen = phone.shown();
  cloud.other("transaction", coffee("Tea", "1"));
  assert.equal(await fresh(phone, "newStart", seen), null);
  assert.equal(cloud.writes, 0);
  assert.equal(called(phone.shown(), "Tea").length, 1);
  assert.ok(await fresh(phone));
  assert.equal(balance(cloud.saved()), opening - 1);
  // The same goes for one that another device already made.
  const tablet = device(cloud.server);
  await tablet.open();
  assert.ok(await fresh(phone, "clearAll"));
  assert.equal(await fresh(tablet), null);
  assert.deepEqual(tablet.shown().accounts, []);
});
test("a fresh start waits for what is not saved yet, and what is saved meanwhile goes on top", async () => {
  const cloud = fakeServer(),
    phone = device(cloud.server);
  await phone.open();
  cloud.trouble = ["refused"];
  phone.save("transaction", coffee("Early", "1"));
  await idle();
  cloud.trouble = ["refused"];
  await assert.rejects(fresh(phone), /not saved yet/);
  assert.equal(phone.sync.snapshot().unsaved, 1);
  let release = () => {};
  const work = fresh(phone);
  await idle();
  assert.ok(await work);
  assert.equal(balance(cloud.saved()), opening - 1);
  assert.deepEqual(cloud.saved().transactions, []);
  cloud.held = new Promise((done) => (release = done));
  const clear = fresh(phone, "clearAll");
  await idle();
  phone.save("account", { name: "Wallet", type: "Cash", balance: "3", currency: "BHD" });
  phone.save("transaction", coffee("Late", "1"));
  cloud.held = null;
  release();
  assert.ok(await clear);
  await idle();
  assert.deepEqual(cloud.saved().accounts.map(({ name }) => name), ["Wallet"]);
  assert.deepEqual(phone.shown().accounts.map(({ name }) => name), ["Wallet"]);
  // The expense was for an account that is gone, which is said.
  assert.ok(phone.reports.some((report) => report.type === "dropped" && report.changes[0]?.change.name === "Late · 1"));
});
test("a fresh start is not made again over a backup or an older copy", async () => {
  const cloud = fakeServer(),
    phone = device(cloud.server);
  await phone.open();
  const made = must(await fresh(phone, "clearAll"), "written");
  // Version 1.8.0 writes a restored backup without the list of changes.
  cloud.row = jsonb(start());
  await phone.time.pass(5 * 60_000);
  await phone.sync.refresh();
  assert.equal(cloud.saved().accounts.length, start().accounts.length);
  assert.equal(phone.shown().accounts.length, start().accounts.length);
  // An undo that has nothing left to bring back changes nothing.
  await phone.sync.now(undoStep(made.change, made.before, made.after), 4000).catch(() => {});
  assert.equal(cloud.saved().transactions.length, start().transactions.length);
  const old = structuredClone(cloud.row),
    next = must(await fresh(phone), "written");
  await phone.sync.now(undoStep(next.change, next.before, next.after), 4000);
  cloud.other("transaction", coffee("Taxi", "4"), null, old);
  await phone.sync.refresh();
  await idle();
  assert.equal(called(cloud.saved(), "Taxi").length, 1);
  assert.equal(balance(cloud.saved()), opening - 4);
});
/** Two devices, one of which does something without a connection while the other starts fresh. */
async function apart(offline: (laptop: ReturnType<typeof device>) => void, prepare: (phone: ReturnType<typeof device>) => void = () => {}) {
  const cloud = fakeServer(),
    phone = device(cloud.server);
  await phone.open();
  phone.save("transaction", coffee("Lunch", "10"));
  prepare(phone);
  await idle();
  const laptop = device(cloud.server);
  await laptop.open();
  cloud.offline = true;
  offline(laptop);
  await idle();
  cloud.offline = false;
  assert.ok(await fresh(phone));
  await laptop.sync.wake();
  await idle();
  assert.equal(laptop.sync.snapshot().sync, "saved");
  assert.ok(sameData(laptop.shown(), { ...cloud.saved(), savedChanges: undefined }));
  return { cloud, laptop, dropped: laptop.reports.flatMap((report) => (report.type === "dropped" ? report.changes : [])) };
}
test("what another device still had waiting for a removed transaction is said, and counts once", async () => {
  const lunch = (device_: ReturnType<typeof device>) => must(called(device_.shown(), "Lunch")[0], "Lunch");
  const edited = await apart((laptop) => void laptop.save("editTransaction", { ...lunch(laptop), amount: "12" }, lunch(laptop).id));
  assert.equal(balance(edited.cloud.saved()), opening - 10);
  assert.deepEqual(edited.dropped.map(({ change, problem }) => [change.name, problem]), [["Lunch · 12", "A fresh start removed this transaction."]]);
  const deleted = await apart((laptop) => void laptop.save("deleteTransaction", {}, lunch(laptop).id));
  assert.equal(balance(deleted.cloud.saved()), opening - 10);
  assert.equal(deleted.dropped.length, 1);
  const undone = await apart((laptop) => {
    const before = laptop.shown(),
      change = laptop.save("deleteTransaction", {}, lunch(laptop).id);
    laptop.sync.save(undoStep(change, before, laptop.shown()));
  });
  assert.equal(balance(undone.cloud.saved()), opening - 10);
  assert.deepEqual(undone.cloud.saved().transactions, []);
  // What was brought back again before anyone saw it go was never gone.
  const project = (state: Workspace) => must(state.projects.find(({ name }) => name === "Kitchen"), "project"),
    kept = await apart(
      (laptop) => {
        const before = laptop.shown(),
          change = laptop.save("deleteProject", { projectId: project(before).id });
        laptop.sync.save(undoStep(change, before, laptop.shown()));
      },
      (phone) => {
        phone.save("project", { name: "Kitchen", budget: "500", startDate: "2026-12-01" });
        phone.save("transaction", { ...coffee("Tiles", "20"), projectId: project(phone.shown()).id });
      },
    );
  assert.deepEqual([project(kept.cloud.saved()).budget, kept.dropped], [500, []]);
  // Something new is no part of the history that went.
  const added = await apart((laptop) => {
    laptop.save("transaction", coffee("Taxi", "4"));
    laptop.save("editTransaction", coffee("Taxi home", "5"), must(called(laptop.shown(), "Taxi")[0], "Taxi").id);
  });
  assert.equal(balance(added.cloud.saved()), opening - 15);
  assert.deepEqual([added.cloud.saved().transactions.map(({ name }) => name), added.dropped], [["Taxi home"], []]);
});
test("what was saved between a delete and its undo, and needs the delete, stays", async () => {
  const cloud = fakeServer(),
    { store } = memory(),
    phone = device(cloud.server, { keep: keepChanges(store, "me") }),
    project = () => must(cloud.saved().projects[0], "project"),
    projectId = project().id,
    due = "2026-12-01";
  cloud.other("projectCategory", { projectId, name: "Works", budget: 90 });
  const categoryId = must(project().categories.at(-1), "category").id;
  cloud.other("projectContract", { projectId, name: "Painter", original: 50, categoryId });
  const contractId = must(project().contracts.at(-1), "contract").id,
    milestone = { projectId, contractId, name: "Deposit", due };
  cloud.other("projectMilestone", { ...milestone, amount: 20 });
  const deposit = () => must(project().milestones.at(-1), "milestone"),
    accountId = must(cloud.saved().accounts[0], "account").id;
  cloud.other("projectPayment", { projectId, milestoneId: deposit().id, accountId, amount: 10, date: due });
  const paid = () => cloud.saved().transactions.filter(({ milestoneId }) => milestoneId === deposit().id);
  await phone.open();
  cloud.offline = true;
  const before = phone.shown(),
    change = phone.save("deleteTransaction", {}, must(paid()[0], "payment").id),
    after = phone.shown();
  // Less than the payment, so this only fits without it.
  phone.save("projectMilestone", { ...milestone, amount: 5 }, deposit().id);
  phone.sync.save(undoStep(change, before, after));
  await idle();
  // The app closes here, and starts with a connection.
  cloud.offline = false;
  const again = device(cloud.server, { keep: keepChanges(store, "me") });
  await again.open();
  await idle();
  assert.deepEqual([deposit().amount, paid().length], [5, 1]);
  assert.deepEqual(again.reports.filter(({ type }) => type === "dropped"), []);
});
test("an undo still goes when the delete had arrived and only its answer was lost", async () => {
  const cloud = fakeServer(),
    phone = device(cloud.server);
  await phone.open();
  const before = phone.shown();
  cloud.trouble = ["lost"];
  cloud.beforeWrite = () => (cloud.offline = true);
  const change = phone.save("deleteGoal", {}, before.goals[0]?.id);
  await idle();
  assert.equal(cloud.saved().goals.length, before.goals.length - 1);
  phone.sync.save(undoStep(change, before, phone.shown()));
  await idle();
  cloud.offline = false;
  await phone.sync.wake();
  await idle();
  assert.ok(sameData(cloud.saved().goals, before.goals));
  assert.ok(sameData(phone.shown(), before));
});
/** What is saved for a goal, or null when it is gone. */
const goalOf = (state: Workspace) => state.goals.find(({ id }) => id === "emergency")?.saved ?? null;
/** Deletes that goal, or the one given, and gives what its notice would offer. */
function removeGoal(phone: ReturnType<typeof device>, id = "emergency") {
  const before = phone.shown(),
    change = phone.save("deleteGoal", {}, id),
    step = undoStep(change, before, phone.shown());
  return () => void phone.sync.save(step);
}
/** Everything has settled: nothing waits, the screen is what is saved, and nothing stays kept. */
function atRest(phone: ReturnType<typeof device>, cloud: ReturnType<typeof fakeServer>, values: Map<string, string>) {
  assert.deepEqual([phone.sync.snapshot().sync, phone.sync.snapshot().behind, values.size], ["saved", false, 0]);
  assert.ok(sameData(phone.shown(), { ...cloud.saved(), savedChanges: undefined }));
}
test("a delete that is taken back without a connection changes nothing that another device saved", async () => {
  for (const restart of [false, true]) {
    const cloud = fakeServer(),
      { store, values } = memory(),
      phone = device(cloud.server, { keep: keepChanges(store, "me") });
    await phone.open();
    cloud.offline = true;
    const undo = removeGoal(phone);
    await idle();
    undo();
    await idle();
    cloud.other("fund", { saved: "2600" }, "emergency");
    cloud.offline = false;
    const now = restart ? device(cloud.server, { keep: keepChanges(store, "me") }) : phone;
    if (restart) await now.open();
    else await now.sync.wake();
    await idle();
    assert.deepEqual([goalOf(cloud.saved()), goalOf(now.shown())], [2600, 2600]);
    // Nothing was sent, so there is nothing to put right.
    if (!restart) assert.equal(cloud.writes, 0);
    atRest(now, cloud, values);
    assert.deepEqual(now.reports.filter(({ type }) => type !== "waiting" && type !== "saved"), []);
  }
});
test("a delete that was sent goes with its undo, as it can still arrive", async () => {
  const cloud = fakeServer(),
    { store, values } = memory(),
    phone = device(cloud.server, { keep: keepChanges(store, "me") });
  await phone.open();
  cloud.trouble = ["lost"];
  cloud.beforeWrite = () => (cloud.offline = true);
  const undo = removeGoal(phone);
  await idle();
  assert.equal(goalOf(cloud.saved()), null);
  undo();
  await idle();
  assert.equal(phone.sync.snapshot().unsaved, 2);
  cloud.offline = false;
  await phone.sync.wake();
  await idle();
  assert.equal(goalOf(cloud.saved()), 2500);
  atRest(phone, cloud, values);
});
test("an undo brings the record back when its delete arrived and is no longer named", async () => {
  for (const restart of [false, true]) {
    const cloud = fakeServer(),
      { store, values } = memory(),
      phone = device(cloud.server, { keep: keepChanges(store, "me") });
    await phone.open();
    cloud.trouble = ["lost"];
    cloud.beforeWrite = () => (cloud.offline = true);
    const undo = removeGoal(phone);
    await idle();
    assert.equal(goalOf(cloud.saved()), null);
    undo();
    await idle();
    // As after 200 changes of other devices.
    cloud.row = { ...cloud.saved(), savedChanges: [] };
    cloud.offline = false;
    const now = restart ? device(cloud.server, { keep: keepChanges(store, "me") }) : phone;
    if (restart) await now.open();
    else await now.sync.wake();
    await idle();
    assert.equal(goalOf(cloud.saved()), 2500);
    atRest(now, cloud, values);
  }
});
test("two deletes that are taken back in turn change nothing either", async () => {
  const cloud = fakeServer(),
    { store, values } = memory(),
    phone = device(cloud.server, { keep: keepChanges(store, "me") });
  await phone.open();
  cloud.offline = true;
  const first = removeGoal(phone),
    second = remove(phone, "1");
  await idle();
  second();
  first();
  phone.save("transaction", coffee());
  await idle();
  cloud.other("fund", { saved: "2600" }, "emergency");
  cloud.other("editTransaction", { ...must(cloud.saved().transactions.find(({ id }) => id === "1"), "entry"), name: "Rent" }, "1");
  cloud.offline = false;
  await phone.sync.wake();
  await idle();
  assert.equal(goalOf(cloud.saved()), 2600);
  assert.equal(cloud.saved().transactions.find(({ id }) => id === "1")?.name, "Rent");
  assert.equal(called(cloud.saved(), "Coffee").length, 1);
  atRest(phone, cloud, values);
});
test("a record whose undo is too large to keep stays when the app closes before it connects", async () => {
  const cloud = fakeServer(),
    { store, values } = memory(),
    open = () => device(cloud.server, { keep: keepChanges(store, "me") }),
    phone = open(),
    has = (state: Workspace) => state.warranties.some(({ id }) => id === "fridge");
  cloud.row = { ...start(), warranties: [{ id: "fridge", name: "Fridge", purchased: "2026-01-01", expires: "2027-01-01", receipt: `data:image/png;base64,${"A".repeat(400_000)}` }] };
  await phone.open();
  cloud.offline = true;
  const before = phone.shown(),
    change = phone.save("deleteWarranty", {}, "fridge"),
    step = undoStep(change, before, phone.shown());
  await idle();
  assert.ok(values.size > 0);
  phone.sync.save(step);
  await idle();
  // Nothing of it is left on the phone, so nothing of it can go alone.
  assert.equal(values.size, 0);
  cloud.offline = false;
  const again = open();
  await again.open();
  assert.deepEqual([has(cloud.saved()), has(again.shown()), cloud.writes], [true, true, 0]);
  assert.deepEqual(again.reports, []);
  atRest(again, cloud, values);
});
test("what was taken back without a connection does not return after everything was cleared elsewhere", async () => {
  for (const restart of [false, true]) {
    const cloud = fakeServer(),
      { store, values } = memory(),
      phone = device(cloud.server, { keep: keepChanges(store, "me") });
    await phone.open();
    cloud.offline = true;
    const undo = removeGoal(phone);
    await idle();
    undo();
    await idle();
    cloud.offline = false;
    const laptop = device(cloud.server);
    await laptop.open();
    assert.ok(await laptop.sync.now(entryStep("clearAll", {}), 15_000));
    const now = restart ? device(cloud.server, { keep: keepChanges(store, "me") }) : phone;
    if (restart) await now.open();
    else await now.sync.wake();
    await idle();
    assert.deepEqual(cloud.saved().goals, []);
    atRest(now, cloud, values);
    assert.deepEqual(now.reports.filter(({ type }) => type === "dropped"), []);
  }
});
test("once a delete is taken back nothing waits, whatever the try that was under way comes to", async () => {
  for (const answer of ["arrives", "fails", "is refused"] as const) {
    const cloud = fakeServer(),
      { store, values } = memory(),
      phone = device(cloud.server, { keep: keepChanges(store, "me") });
    await phone.open();
    const { read } = cloud.server;
    let go = () => {};
    cloud.server.read = async () => {
      await new Promise<void>((done) => (go = done));
      if (answer === "fails") throw Error("Failed to fetch");
      if (answer === "is refused") throw new Refused("permission denied");
      return read();
    };
    const undo = removeGoal(phone);
    await idle();
    cloud.other("fund", { saved: "2600" }, "emergency");
    undo();
    // Signing out has nothing to warn of, and nothing to wait for.
    assert.equal(phone.sync.snapshot().unsaved, 0);
    go();
    cloud.server.read = read;
    await idle();
    assert.deepEqual(phone.reports, [], answer);
    await phone.time.pass(5000);
    await phone.sync.wake();
    await idle();
    assert.deepEqual([goalOf(cloud.saved()), goalOf(phone.shown()), cloud.writes], [2600, 2600, 0], answer);
    atRest(phone, cloud, values);
  }
});
test("a delete that is taken back does not use up a look at the server that was asked for", async () => {
  for (const more of [false, true]) {
    const cloud = fakeServer(),
      phone = device(cloud.server);
    await phone.open();
    const { read } = cloud.server,
      answers: ((ok: boolean) => void)[] = [];
    cloud.server.read = async () => {
      const ok = await new Promise<boolean>((done) => answers.push(done));
      if (!ok) throw Error("Failed to fetch");
      return read();
    };
    cloud.other("fund", { saved: "2600" }, "emergency");
    // Another page is opened, and then something else is deleted and taken back.
    void phone.sync.refresh();
    if (more) phone.save("transaction", coffee());
    const undo = remove(phone, "1");
    await idle();
    undo();
    await idle();
    cloud.server.read = read;
    for (const answer of answers) answer(false);
    await idle();
    await phone.time.pass(5000);
    assert.equal(goalOf(phone.shown()), 2600);
    assert.deepEqual([phone.sync.snapshot().sync, phone.sync.snapshot().behind], ["saved", false]);
    assert.ok(sameData(phone.shown(), { ...cloud.saved(), savedChanges: undefined }));
  }
});
test("a workspace from memory that was refused once is asked for again after an undo", async () => {
  const cloud = fakeServer(),
    phone = device(cloud.server);
  await phone.open();
  phone.sync.rest();
  cloud.other("fund", { saved: "2600" }, "emergency");
  const { read } = cloud.server;
  cloud.server.read = () => Promise.reject(new Refused("permission denied"));
  assert.ok(await phone.sync.openCopy(normalizeWorkspace(blankState())));
  const undo = remove(phone, "1");
  await idle();
  cloud.server.read = read;
  undo();
  await idle();
  assert.equal(goalOf(phone.shown()), 2600);
  assert.equal(phone.sync.snapshot().sync, "saved");
});
test("a refusal stays said when something else is deleted and taken back", async () => {
  const cloud = fakeServer(),
    { store } = memory(),
    phone = device(cloud.server, { keep: keepChanges(store, "me") });
  await phone.open();
  cloud.trouble = ["refused", "refused", "refused"];
  phone.save("transaction", coffee());
  await idle();
  assert.equal(phone.reports.at(-1)?.type, "refused");
  removeGoal(phone)();
  await idle();
  await phone.time.pass(60_000);
  // There is a connection, so it is not said that one is waited for.
  assert.deepEqual(phone.reports.filter(({ type }) => type !== "refused"), []);
  assert.equal(phone.reports.at(-1)?.type, "refused");
  assert.equal(phone.sync.snapshot().unsaved, 1);
});
test("it is said that everything is saved, also when the look after an undo fails", async () => {
  const cloud = fakeServer(),
    phone = device(cloud.server);
  await phone.open();
  cloud.trouble = ["offline"];
  phone.save("transaction", coffee());
  await idle();
  assert.equal(phone.reports.at(-1)?.type, "waiting");
  // The next try gets through, and while it is under way something is deleted and taken back.
  const { read, write } = cloud.server;
  let answer = () => {};
  cloud.server.write = async (...sent) => {
    await new Promise<void>((done) => (answer = done));
    return write(...sent);
  };
  void phone.sync.wake();
  await idle();
  remove(phone, "1")();
  cloud.server.read = () => Promise.reject(new Refused("permission denied"));
  answer();
  await idle();
  assert.deepEqual(phone.reports.map(({ type }) => type), ["waiting", "saved"]);
  assert.deepEqual([phone.sync.snapshot().unsaved, phone.sync.snapshot().behind], [0, false]);
  cloud.server.read = read;
});
/** The secure storage of a phone, of which some calls fail. */
function weakStorage() {
  const items = new Map<string, string>(),
    phone = { calls: 0, fails: (_call: number, _reads: boolean): boolean => false };
  let chunks = 0;
  const step = async (reads = false) => {
    if (phone.fails(++phone.calls, reads)) throw Error("Keystore operation failed");
  };
  const secure = createSecureStorage(
    {
      getItemAsync: async (key) => step(true).then(() => items.get(key) ?? null),
      setItemAsync: async (key, value) => step().then(() => void items.set(key, value)),
      deleteItemAsync: async (key) => step().then(() => void items.delete(key)),
    },
    () => `chunk-${++chunks}`,
  );
  const store = { get: secure.getItem, set: secure.setItem, remove: secure.removeItem };
  return { items, phone, store, keep: (owner = "sam") => keepChanges(store, owner) };
}
test("a delete that is taken back stays taken back when the phone's storage fails for a moment", async () => {
  for (const under of [false, true]) {
    let call = 1;
    for (; ; call++) {
      const cloud = fakeServer(),
        { items, phone: storage, keep } = weakStorage(),
        first = device(cloud.server, { keep: keep() });
      await first.open();
      // The delete waits for a connection, or for the answer to its first question.
      const { read } = cloud.server;
      let answer = () => {};
      if (under)
        cloud.server.read = async () => {
          await new Promise<void>((done) => (answer = done));
          return read();
        };
      else cloud.offline = true;
      const undo = removeGoal(first);
      await idle();
      const from = storage.calls + call;
      let failed = false;
      storage.fails = (now) => now === from && (failed = true);
      undo();
      // The answer can come before it is known that the storage failed.
      if (under) answer();
      await idle();
      cloud.server.read = read;
      cloud.offline = false;
      await first.time.pass(60_000);
      if (!failed) break;
      const about = `call ${call}, ${under ? "under way" : "offline"}`;
      assert.equal(first.sync.snapshot().unsaved, 0, about);
      const second = device(cloud.server, { keep: keep() });
      await second.open();
      await second.time.pass(60_000);
      assert.equal(goalOf(cloud.saved()), 2500, about);
      assert.equal(goalOf(second.shown()), 2500, about);
      assert.deepEqual(second.reports, [], about);
      assert.deepEqual([...items.keys()].filter((key) => !key.includes("chunk")), [], about);
    }
    assert.ok(call > 5);
  }
});
test("what the phone could not delete goes as soon as it can, also without a connection", async () => {
  const cloud = fakeServer(),
    { items, phone: storage, keep } = weakStorage(),
    first = device(cloud.server, { keep: keep() });
  await first.open();
  cloud.offline = true;
  const undo = removeGoal(first);
  await idle();
  storage.fails = () => true;
  undo();
  await idle();
  await first.time.pass(5000);
  assert.equal(first.sync.undeleted(), true);
  storage.fails = () => false;
  await first.time.pass(60_000);
  assert.deepEqual([items.size, first.sync.undeleted()], [0, false]);
  // The app closes before it ever connects.
  cloud.offline = false;
  const second = device(cloud.server, { keep: keep() });
  await second.open();
  assert.equal(goalOf(cloud.saved()), 2500);
  assert.deepEqual(second.reports, []);
});
test("what the phone could not delete is over once something else is saved, also when the app closes", async () => {
  for (const about of ["waiting before the delete", "saved after the undo", "a fresh start"]) {
    const cloud = fakeServer(),
      { phone: storage, keep } = weakStorage(),
      first = device(cloud.server, { keep: keep() });
    await first.open();
    cloud.offline = true;
    if (about.startsWith("waiting")) first.save("transaction", coffee());
    const undo = removeGoal(first);
    await idle();
    // It can be read, but not changed.
    storage.fails = (_call, reads) => !reads;
    undo();
    await idle();
    if (about.startsWith("saved")) first.save("transaction", coffee());
    await idle();
    cloud.offline = false;
    await first.sync.wake();
    await idle();
    if (about.endsWith("start")) await first.sync.now(entryStep("newStart", {}), 15_000);
    assert.equal(first.sync.snapshot().unsaved, 0, about);
    assert.equal(cloud.writes, 1, about);
    const left = goalOf(cloud.saved());
    assert.notEqual(left, null, about);
    // It works again, but the app closes before the next try.
    storage.fails = () => false;
    const second = device(cloud.server, { keep: keep() });
    await second.open();
    await second.time.pass(60_000);
    assert.equal(goalOf(cloud.saved()), left, about);
    assert.equal(goalOf(second.shown()), left, about);
    assert.equal(cloud.writes, 1, about);
    assert.deepEqual(second.reports, [], about);
  }
});
test("what the phone could not delete stays named however many changes are saved", async () => {
  for (const [before, after] of [
    [199, 0],
    [120, 100],
    [50, 149],
  ] as const) {
    const cloud = fakeServer(),
      { phone: storage, keep } = weakStorage(),
      first = device(cloud.server, { keep: keep() }),
      about = `${before} before the delete, ${after} after the first write`,
      named = () => namesIn(cloud);
    await first.open();
    const already = first.shown().transactions.length;
    cloud.offline = true;
    for (let count = 0; count < before; count++) first.save("transaction", coffee(`Before ${count}`));
    const undo = removeGoal(first);
    // The phone keeps them one after the other.
    for (let count = 0; count < before; count++) await idle();
    storage.fails = (_call, reads) => !reads;
    undo();
    first.save("transaction", coffee("Tea"));
    await idle();
    cloud.offline = false;
    await first.sync.wake();
    await idle();
    for (let count = 0; count < after; count++) {
      first.save("transaction", coffee(`After ${count}`));
      await idle();
    }
    assert.equal(first.sync.snapshot().unsaved, 0, about);
    const names = named();
    storage.fails = () => false;
    const second = device(cloud.server, { keep: keep() });
    await second.open();
    await second.time.pass(60_000);
    assert.equal(goalOf(cloud.saved()), 2500, about);
    assert.equal(second.shown().transactions.length, already + before + after + 1, about);
    assert.deepEqual(second.reports, [], about);
    // Every change, and the delete once.
    assert.equal(names.length, before + after + 2, about);
    assert.equal(new Set(names).size, names.length, about);
  }
});
test("an undone delete is named once, and only while the phone can still have it", async () => {
  const cloud = fakeServer(),
    { phone: storage, keep } = weakStorage(),
    phone = device(cloud.server, { keep: keep() }),
    named = () => namesIn(cloud);
  await phone.open();
  cloud.offline = true;
  const undo = removeGoal(phone);
  await idle();
  storage.fails = (_call, reads) => !reads;
  undo();
  await idle();
  cloud.offline = false;
  await phone.sync.wake();
  for (const name of ["Coffee", "Tea"]) {
    phone.save("transaction", coffee(name));
    await idle();
  }
  // The two changes, and the delete.
  assert.deepEqual([named().length, new Set(named()).size], [3, 3]);
  storage.fails = () => false;
  await phone.time.pass(120_000);
  cloud.row = { ...cloud.saved(), savedChanges: [] };
  phone.save("transaction", coffee("Bread"));
  await idle();
  assert.equal(phone.sync.undeleted(), false);
  assert.equal(named().length, 1);
});
test("what the phone could not delete is tried again when the server answers and when the session ends", async () => {
  for (const ends of [false, true]) {
    const cloud = fakeServer(),
      { items, phone: storage, keep } = weakStorage(),
      first = device(cloud.server, { keep: keep() });
    await first.open();
    cloud.offline = true;
    const undo = removeGoal(first);
    await idle();
    storage.fails = () => true;
    undo();
    await idle();
    // The next tries by itself are far apart by now.
    for (let i = 0; i < 40; i++) await first.time.pass(5000);
    storage.fails = () => false;
    cloud.offline = false;
    if (ends) first.sync.rest();
    else await first.sync.wake();
    await idle();
    assert.equal(items.size, 0);
    const second = device(cloud.server, { keep: keep() });
    await second.open();
    assert.equal(goalOf(cloud.saved()), 2500);
  }
});
test("a change that is wanted again is not deleted by an earlier try", async () => {
  const cloud = fakeServer(),
    { phone: storage, keep } = weakStorage(),
    first = device(cloud.server, { keep: keep() });
  await first.open();
  const older = structuredClone(cloud.row);
  storage.fails = () => true;
  first.save("transaction", coffee());
  await idle();
  assert.equal(called(cloud.saved(), "Coffee").length, 1);
  // Another device saves over it, so it waits again, on a storage that works.
  storage.fails = () => false;
  cloud.other("fund", { saved: "2600" }, "emergency", older);
  cloud.server.write = () => Promise.reject(Error("Failed to fetch"));
  await first.sync.refresh();
  await idle();
  await first.time.pass(1500);
  await first.time.pass(60_000);
  assert.equal(first.sync.snapshot().unsaved, 1);
  const { server } = fakeServer(cloud.row),
    second = device(server, { keep: keep() });
  await second.open();
  assert.equal(called(second.shown(), "Coffee").length, 1);
  assert.deepEqual(second.reports, []);
});
test("a removal that is done does not hide that the next one is still under way", async () => {
  const cloud = fakeServer(),
    kept = weakStorage().keep(),
    answers: { done: () => void; fail: () => void }[] = [],
    phone = device(cloud.server, {
      keep: {
        ...kept,
        remove: () =>
          new Promise<void>((done, fail) => answers.push({ done, fail: () => fail(Error("Keystore operation failed")) })),
      },
    });
  await phone.open();
  cloud.offline = true;
  for (const id of ["emergency", "home"]) {
    const undo = removeGoal(phone, id);
    await idle();
    undo();
    await idle();
  }
  assert.equal(answers.length, 2);
  answers[0]?.done();
  await idle();
  assert.equal(phone.sync.undeleted(), true);
  answers[1]?.fail();
  await idle();
  assert.equal(phone.sync.undeleted(), true);
  await phone.time.pass(1);
  answers[2]?.done();
  await idle();
  assert.equal(phone.sync.undeleted(), false);
});
test("nothing is tried on the storage any more after the session ended or the person left", async () => {
  for (const leave of [false, true]) {
    const cloud = fakeServer(),
      { phone: storage, keep } = weakStorage(),
      first = device(cloud.server, { keep: keep() });
    await first.open();
    cloud.offline = true;
    const undo = removeGoal(first);
    await idle();
    storage.fails = () => true;
    undo();
    await idle();
    if (leave) await first.sync.close().catch(() => {});
    else first.sync.rest();
    await idle();
    storage.fails = () => false;
    // The next person keeps their changes in the same place.
    const next = keep("ewa"),
      { calls } = storage;
    await first.time.pass(120_000);
    assert.equal(storage.calls, calls);
    assert.deepEqual(first.time.pauses(), []);
    assert.deepEqual((await next.load()).changes, []);
  }
});
test("what another device saved is on screen when it was read between the delete and its undo", async () => {
  for (const more of [false, true]) {
    const cloud = fakeServer(),
      { store, values } = memory(),
      phone = device(cloud.server, { keep: keepChanges(store, "me") });
    await phone.open();
    // A new start reads the row, and stops there because of the delete. Then the connection is gone.
    const { read } = cloud.server;
    cloud.server.read = async () => {
      const row = await read();
      cloud.offline = true;
      return row;
    };
    cloud.other("fund", { saved: "2600" }, "emergency");
    const asked = phone.sync.now(entryStep("newStart", {}), 15_000);
    if (more) phone.save("transaction", coffee());
    const undo = removeGoal(phone);
    await assert.rejects(asked);
    await idle();
    assert.equal(goalOf(phone.shown()), null);
    undo();
    await idle();
    assert.equal(goalOf(phone.shown()), 2600);
    cloud.server.read = read;
    cloud.offline = false;
    await phone.sync.wake();
    await idle();
    assert.deepEqual([goalOf(cloud.saved()), goalOf(phone.shown())], [2600, 2600]);
    assert.equal(called(cloud.saved(), "Coffee").length, more ? 1 : 0);
    atRest(phone, cloud, values);
  }
});
test("when another change waits, a delete that is taken back leaves that one waiting", async () => {
  const cloud = fakeServer(),
    { store, values } = memory(),
    phone = device(cloud.server, { keep: keepChanges(store, "me") });
  await phone.open();
  cloud.offline = true;
  phone.save("transaction", coffee());
  await idle();
  const undo = removeGoal(phone);
  await idle();
  undo();
  await idle();
  assert.deepEqual([phone.sync.snapshot().sync, phone.sync.snapshot().unsaved, phone.sync.snapshot().behind], ["waiting", 1, true]);
  assert.deepEqual(phone.reports.at(-1), { type: "waiting", kept: true });
  cloud.other("fund", { saved: "2600" }, "emergency");
  cloud.offline = false;
  await phone.sync.wake();
  await idle();
  assert.equal(goalOf(cloud.saved()), 2600);
  assert.equal(called(cloud.saved(), "Coffee").length, 1);
  assert.deepEqual(phone.reports.at(-1), { type: "saved" });
  atRest(phone, cloud, values);
});
test("it is not said that changes wait once they are saved", async () => {
  const cloud = fakeServer(),
    { store } = memory();
  let release = () => {};
  const slow = new Promise<void>((done) => (release = done)),
    phone = device(cloud.server, {
      keep: keepChanges({ ...store, set: async (key, value) => (await slow, store.set(key, value)) }, "me"),
    });
  await phone.open();
  cloud.trouble = ["offline"];
  phone.save("transaction", coffee());
  await idle();
  await phone.sync.wake();
  await idle();
  assert.deepEqual([phone.sync.snapshot().sync, called(cloud.saved(), "Coffee").length], ["saved", 1]);
  // The next one is being written when the device has kept the first.
  let answer = () => {};
  cloud.held = new Promise((done) => (answer = done));
  phone.save("transaction", coffee("Tea", "1"));
  await idle();
  release();
  await idle();
  answer();
  await idle();
  assert.equal(phone.sync.snapshot().sync, "saved");
  assert.notEqual(phone.reports.at(-1)?.type, "waiting");
});
test("a form that was open for a removed transaction does not record it again", async () => {
  const cloud = fakeServer(),
    phone = device(cloud.server),
    laptop = device(cloud.server);
  await phone.open();
  phone.save("transaction", coffee("Lunch", "10"));
  await idle();
  await laptop.open();
  const lunch = must(called(laptop.shown(), "Lunch")[0], "Lunch");
  assert.ok(await fresh(phone));
  await laptop.sync.refresh();
  assert.throws(() => laptop.save("editTransaction", { ...lunch, note: "With Sam" }, lunch.id), /fresh start removed/);
  assert.equal(balance(laptop.shown()), opening - 10);
  // One that someone deleted later is no matter of the fresh start, and is saved as always.
  phone.save("transaction", coffee("Dinner", "5"));
  await idle();
  await laptop.sync.refresh();
  const dinner = must(called(laptop.shown(), "Dinner")[0], "Dinner");
  phone.save("deleteTransaction", {}, dinner.id);
  await idle();
  await laptop.sync.refresh();
  assert.equal(called(laptop.shown(), "Dinner").length, 0);
  laptop.save("editTransaction", { ...dinner, amount: "6" }, dinner.id);
  await idle();
  assert.equal(balance(cloud.saved()), opening - 16);
});
test("a payment of a subscription that was waiting on another device stays the payment it was", async () => {
  const plan = (state: Workspace) => must(state.subscriptions.find(({ name }) => name === "Films"), "Films"),
    add = (phone: ReturnType<typeof device>) =>
      void phone.save("subscription", { name: "Films", amount: "3", accountId: "current", category: "Entertainment", frequency: "monthly", interval: "1", firstDue: "2026-11-15" }),
    pay = (one: ReturnType<typeof device>, index: number) =>
      void one.save("subscriptionPayment", { index, method: "transaction", date: "2026-12-20", accountId: "current", amount: "3" }, plan(one.shown()).id),
    due = (state: Workspace) => commitmentStats(state, plan(state), "subscription").due;
  // December goes on top of a November that was paid before.
  const later = await apart((laptop) => pay(laptop, 1), (phone) => (add(phone), pay(phone, 0)));
  assert.deepEqual([balance(later.cloud.saved()), due(later.cloud.saved()), later.dropped], [opening - 16, "2027-01-15", []]);
  // Both recorded November, so it counts once.
  const cloud = fakeServer(),
    phone = device(cloud.server);
  await phone.open();
  add(phone);
  await idle();
  const laptop = device(cloud.server);
  await laptop.open();
  cloud.offline = true;
  pay(laptop, 0);
  await idle();
  cloud.offline = false;
  pay(phone, 0);
  await idle();
  const made = must(await fresh(phone), "written");
  await laptop.sync.wake();
  await idle();
  assert.deepEqual([balance(cloud.saved()), due(cloud.saved())], [opening - 3, "2026-12-15"]);
  assert.equal(laptop.reports.filter(({ type }) => type === "dropped").length, 1);
  // December is paid, and then the new start is taken back.
  await phone.sync.refresh();
  pay(phone, 1);
  await phone.sync.now(undoStep(made.change, made.before, made.after), 4000);
  assert.deepEqual([plan(cloud.saved()).payments.map(({ index }) => index).sort(), due(cloud.saved())], [[0, 1], "2027-01-15"]);
  assert.equal(balance(cloud.saved()), opening - 6);
});
test("coming back brings in what is new, and draws nothing when nothing is", async () => {
  const cloud = fakeServer(),
    phone = device(cloud.server);
  await phone.open();
  const shows = phone.seen.length,
    shown = phone.shown();
  cloud.row = jsonb(cloud.row);
  await phone.sync.wake();
  assert.equal(phone.seen.length, shows);
  assert.equal(phone.shown(), shown);
  cloud.other("transaction", coffee("Tea", "1"));
  await phone.sync.wake();
  assert.equal(called(phone.shown(), "Tea").length, 1);
  assert.equal(cloud.writes, 0);
});
test("an answer that is older than a save does not undo it", async () => {
  const cloud = fakeServer();
  let answer = () => {};
  let slow = false;
  const phone = device({
    ...cloud.server,
    async read() {
      const row = await cloud.server.read();
      if (slow) {
        slow = false;
        await new Promise<void>((done) => (answer = done));
      }
      return row;
    },
  });
  await phone.open();
  slow = true;
  void phone.sync.refresh();
  await idle();
  phone.save("transaction", coffee());
  await idle();
  assert.equal(phone.sync.snapshot().sync, "saved");
  answer();
  await idle();
  assert.equal(balance(phone.shown()), 1238);
  assert.equal(cloud.writes, 1);
});
test("a row that is suddenly missing is not taken for an empty workspace", async () => {
  const cloud = fakeServer(),
    phone = device(cloud.server);
  await phone.open();
  cloud.row = null;
  phone.save("transaction", coffee());
  await idle();
  assert.equal(cloud.writes, 0);
  assert.equal(phone.reports[0]?.type, "refused");
  assert.equal(balance(phone.shown()), 1238);
});
test("changes wait while the saved workspace itself has a fault", async () => {
  const cloud = fakeServer(),
    good = cloud.row,
    phone = device(cloud.server);
  await phone.open();
  cloud.row = jsonb({ ...cloud.saved(), goals: [{ id: "g", name: "", target: 1, saved: 0, currency: "BHD" }] });
  phone.save("transaction", coffee());
  await idle();
  await phone.sync.wake();
  assert.equal(cloud.writes, 0);
  assert.deepEqual(phone.reports.map((report) => report.type), ["refused", "refused"]);
  assert.equal(phone.sync.snapshot().unsaved, 1);
  cloud.row = good;
  await phone.sync.wake();
  await idle();
  assert.equal(balance(cloud.saved()), 1238);
});
test("the first save of a new person creates the row", async () => {
  const cloud = fakeServer(null),
    phone = device(cloud.server);
  await phone.open();
  assert.equal(cloud.writes, 0);
  phone.save("transaction", coffee());
  await idle();
  assert.equal(balance(cloud.saved()), 1238);
});
test("a change made as the last write ends is not left behind", async () => {
  const cloud = fakeServer(),
    phone = device(cloud.server);
  await phone.open();
  for (let i = 0; i < 30; i++) {
    phone.save("transaction", coffee(`Coffee ${i}`, "1"));
    for (let turns = 0; turns < i; turns++) await Promise.resolve();
  }
  await idle();
  assert.equal(phone.sync.snapshot().sync, "saved");
  assert.equal(balance(cloud.saved()), opening - 30);
});
test("data is compared without the order of its keys", () => {
  assert.ok(sameData({ a: 1, b: [{ c: 2, d: undefined }] }, { b: [{ c: 2 }], a: 1 }));
  for (const [a, b] of [[{ a: 1 }, { a: 2 }], [[1, 2], [2, 1]], [{ a: 1 }, { a: 1, b: null }], [{ 0: 1 }, [1]], [null, {}], ["1", 1]])
    assert.ok(!sameData(a, b));
  assert.deepEqual([...idsIn({ id: "a", rows: [{ id: "b", inner: { rows: [{ id: "c" }] } }] })], ["a", "b", "c"]);
  assert.equal(field(jsonb({ a: undefined }), "a"), undefined);
});
const goalIs = (saved: string): [string, EntryInput, string] => ["fund", { saved }, "emergency"];
type Phone = ReturnType<typeof device>;
type Cloud = ReturnType<typeof fakeServer>;
/** The names in the saved row that version 1.10.1 sees too. */
function lastNamesIn(cloud: Cloud): unknown[] {
  return [field(Object(cloud.row), "savedChanges")].flat().filter((name) => typeof name === "string");
}
/** All names in the saved row. */
const namesIn = (cloud: Cloud): unknown[] => [field(Object(cloud.row), "savedChanges")].flat(2);
/** A device on version 1.10.1 saves an entry. */
function olderSaves(cloud: Cloud, name: string) {
  const names = [...lastNamesIn(cloud), `theirs ${name}`].slice(-200);
  cloud.other("transaction", coffee(name, "1"));
  cloud.row = { ...cloud.saved(), savedChanges: names };
}
/** Saves entries while there is no connection, and brings them to the server in one go. */
async function saveMany(phone: Phone, cloud: Cloud, count: number) {
  cloud.offline = true;
  for (let i = 0; i < count; i++) phone.save("transaction", coffee(`Many ${i}`, "1"));
  await idle();
  cloud.offline = false;
  await phone.sync.wake();
  await idle();
  assert.equal(phone.sync.snapshot().unsaved, 0);
}
/** Looks at the server a few times, as an open app does. */
async function lookAgain(...phones: Phone[]) {
  for (let i = 0; i < 3; i++)
    for (const phone of phones) {
      await phone.time.pass(20_000);
      await phone.sync.refresh();
      await idle();
    }
}
const manyOf = (state: Workspace) => state.transactions.filter(({ name }) => name.startsWith("Many ")).length;
test("nothing is made again because many changes were saved at once", async () => {
  for (const count of [150, 199, 200, 205, 450])
    for (const restart of [false, true]) {
      const about = `${count}, ${restart ? "restarted" : "here"}`,
        cloud = fakeServer(),
        { store } = memory(),
        keep = () => keepChanges(store, "me");
      let phone = device(cloud.server, { keep: keep() });
      await phone.open();
      cloud.offline = true;
      phone.save(...goalIs("11"));
      if (restart) {
        for (let i = 0; i < count; i++) phone.save("transaction", coffee(`Many ${i}`, "1"));
        for (let i = 0; i < count / 4; i++) await idle();
        cloud.offline = false;
        phone = device(cloud.server, { keep: keep() });
        await phone.open();
        await idle();
        assert.equal(phone.sync.snapshot().unsaved, 0, about);
      } else await saveMany(phone, cloud, count);
      const writes = cloud.writes;
      phone.save("deleteTransaction", {}, must(called(phone.shown(), "Many 0")[0], "entry").id);
      phone.save(...goalIs("22"));
      await idle();
      await lookAgain(phone);
      assert.equal(manyOf(cloud.saved()), count - 1, about);
      assert.equal(balance(cloud.saved()), opening - (count - 1), about);
      assert.equal(goalOf(cloud.saved()), 22, about);
      assert.ok(cloud.writes - writes <= 2, `${about}: ${cloud.writes - writes} writes`);
      assert.ok(sameData(phone.shown(), { ...cloud.saved(), savedChanges: undefined }), about);
    }
});
test("many changes saved at once do not come back after a fresh start of which the answer was lost", async () => {
  for (const count of [198, 199, 200, 205]) {
    const cloud = fakeServer(),
      phone = device(cloud.server);
    await phone.open();
    await saveMany(phone, cloud, count);
    cloud.trouble = ["lost"];
    cloud.beforeWrite = () => (cloud.offline = true);
    await assert.rejects(phone.sync.now(entryStep("newStart", {}), 15_000, phone.shown()), NotReached);
    cloud.offline = false;
    assert.equal(manyOf(cloud.saved()), 0, `${count}`);
    await lookAgain(phone);
    assert.equal(manyOf(cloud.saved()), 0, `${count}`);
    assert.equal(balance(cloud.saved()), opening - count, `${count}`);
  }
});
test("an old change does not replace a newer one when the answer to many was lost", async () => {
  for (const [count, theirs] of [[150, 1], [199, 1], [205, 1], [205, 205]] as const)
    for (const restart of [false, true]) {
      const about = `${count}, then ${theirs}, ${restart ? "restarted" : "here"}`,
        cloud = fakeServer(),
        { store } = memory(),
        keep = () => keepChanges(store, "me");
      let phone = device(cloud.server, { keep: keep() });
      await phone.open();
      cloud.offline = true;
      phone.save(...goalIs("11"));
      for (let i = 0; i < count; i++) phone.save("transaction", coffee(`Many ${i}`, "1"));
      phone.save(...goalIs("22"));
      for (let i = 0; i < count / 4; i++) await idle();
      cloud.offline = false;
      cloud.trouble = ["lost"];
      await phone.sync.wake();
      await idle();
      assert.equal(goalOf(cloud.saved()), 22, about);
      // The phone does not look for a while, and another device saves before it does.
      phone.sync.rest();
      await phone.time.pass(25 * 60_000);
      const other = device(cloud.server, { time: phone.time });
      await other.open();
      await saveMany(other, cloud, theirs);
      if (restart) phone = device(cloud.server, { keep: keep(), time: phone.time });
      await phone.open();
      await lookAgain(phone);
      assert.equal(phone.sync.snapshot().unsaved, 0, about);
      assert.equal(goalOf(cloud.saved()), 22, about);
      assert.equal(balance(cloud.saved()), opening - count - theirs, about);
    }
});
test("many changes of one device do not make another one repeat its own", async () => {
  for (const count of [150, 198, 199, 205, 300])
    for (const looks of [true, false])
      for (const last of ["nobody", "a third device", "the same one, opened again", "the same one, after a fresh start", "an older version"]) {
        const about = `${count}, first device ${looks ? "looks" : "does not look"}, then ${last} saves`,
          cloud = fakeServer(),
          first = device(cloud.server),
          { time } = first,
          { store } = memory();
        let second = device(cloud.server, { time, keep: keepChanges(store, "me") });
        await first.open();
        await second.open();
        first.save(...goalIs("11"));
        await idle();
        await saveMany(second, cloud, count);
        if (looks) await first.sync.refresh();
        second.save(...goalIs("22"));
        await idle();
        if (looks) await first.sync.refresh();
        if (last === "an older version") olderSaves(cloud, "Tea");
        else if (last !== "nobody") {
          if (last.endsWith("fresh start")) await second.sync.now(entryStep("newStart", {}), 15_000, second.shown());
          else second = device(cloud.server, { time, keep: last.startsWith("a third") ? null : keepChanges(store, "me") });
          await second.open();
          second.save("transaction", coffee("Tea", "1"));
          await idle();
        }
        await lookAgain(first, second);
        // An older version still names only 200, and then the first device makes its own again.
        if (last === "an older version" && count >= 198) continue;
        assert.equal(goalOf(cloud.saved()), 22, about);
        assert.equal(goalOf(first.shown()), 22, about);
        assert.ok(called(cloud.saved(), "Tea").length === (last === "nobody" ? 0 : 1), about);
      }
});
test("a change is still made again after a restart when an older copy with a later one is saved over it", async () => {
  // The order in which the phone keeps its changes is not always the one in which they were sent.
  const cloud = fakeServer(),
    { store } = memory(),
    keep = () => keepChanges(store, "me"),
    first = device(cloud.server, { keep: keep() }),
    { write } = cloud.server;
  await first.open();
  const empty = structuredClone(cloud.row);
  let late = () => {};
  cloud.server.write = async (next) => {
    late = () => (cloud.row = jsonb(next));
    throw Error("Failed to fetch");
  };
  first.save("transaction", coffee("Tea", "1"));
  await idle();
  cloud.server.write = write;
  await first.time.pass(3000);
  assert.equal(called(cloud.saved(), "Tea").length, 1);
  cloud.other("transaction", coffee("Milk", "1"), null, empty);
  cloud.trouble = ["offline"];
  first.save("transaction", coffee("Bread", "1"));
  await idle();
  first.sync.rest();
  const second = device(cloud.server, { keep: keep(), time: first.time });
  await second.open();
  assert.deepEqual(["Tea", "Bread"].map((name) => called(cloud.saved(), name).length), [1, 1]);
  late();
  await lookAgain(second);
  assert.deepEqual(["Tea", "Bread"].map((name) => called(cloud.saved(), name).length), [1, 1]);
});
test("many changes come again when an older copy is saved over them", async () => {
  for (const count of [150, 205])
    for (const between of ["nothing", "a look", "another change"]) {
      const about = `${count}, ${between} in between`,
        cloud = fakeServer(),
        phone = device(cloud.server);
      await phone.open();
      phone.save("transaction", coffee("Tea", "1"));
      phone.save("transaction", coffee("Milk", "1"));
      await idle();
      const older = structuredClone(cloud.row);
      // Changes without a record of their own are only known by their names.
      phone.save(...goalIs("11"));
      phone.save("deleteTransaction", {}, must(called(phone.shown(), "Milk")[0], "entry").id);
      await saveMany(phone, cloud, count);
      if (between === "a look") await lookAgain(phone);
      if (between === "another change") phone.save("transaction", coffee("Eggs", "1"));
      await idle();
      cloud.other("transaction", coffee("Bread", "1"), null, older);
      await lookAgain(phone);
      assert.equal(manyOf(cloud.saved()), count, about);
      assert.equal(goalOf(cloud.saved()), 11, about);
      assert.deepEqual(["Tea", "Bread", "Milk"].map((name) => called(cloud.saved(), name).length), [1, 1, 0], about);
    }
});
test("a change comes again when an older copy was saved over it, also when a later one is named", async () => {
  for (const more of [0, 205]) {
    const cloud = fakeServer(),
      phone = device(cloud.server),
      other = device(cloud.server, { time: phone.time });
    await phone.open();
    await other.open();
    const older = structuredClone(cloud.row);
    phone.save(...goalIs("11"));
    await idle();
    other.save("transaction", coffee("Tea", "1"));
    await idle();
    await phone.sync.refresh();
    // The other device makes its own again first, so that one is the first in the list.
    cloud.row = older;
    await other.sync.refresh();
    await idle();
    if (more) await saveMany(other, cloud, more);
    assert.deepEqual([goalOf(cloud.saved()), called(cloud.saved(), "Tea").length], [2500, 1], `${more}`);
    await lookAgain(phone, other);
    assert.deepEqual([goalOf(cloud.saved()), called(cloud.saved(), "Tea").length], [11, 1], `${more}`);
  }
});
test("a change comes again when an older copy was saved over it, whatever that copy names", async () => {
  const names = (from: number, count: number) => Array.from({ length: count }, (_, i) => `earlier ${from + i}`);
  for (const [about, first, copy] of [
    ["nothing that is known here", names(0, 199), Array.from({ length: 200 }, (_, i) => `theirs ${i}`)],
    ["first one that was made again since", names(0, 200), names(0, 200)],
    ["first one that was made again since, on this version", [names(0, 800), ...names(800, 200)], [names(0, 800), ...names(800, 200)]],
  ] as const) {
    const cloud = fakeServer({ ...start(), savedChanges: first }),
      phone = device(cloud.server);
    await phone.open();
    const older = { ...cloud.saved(), savedChanges: copy };
    phone.save(...goalIs("11"));
    phone.save("transaction", coffee("Tea", "1"));
    await idle();
    // The first name went out of the list, so the device it came from made that change again.
    const now = namesIn(cloud).filter((name) => name !== "earlier 0");
    cloud.row = { ...cloud.saved(), savedChanges: [...now.slice(-199), "earlier 0"] };
    await phone.sync.refresh();
    cloud.row = older;
    await lookAgain(phone);
    assert.deepEqual([goalOf(cloud.saved()), called(cloud.saved(), "Tea").length], [11, 1], about);
  }
});
test("an undone delete is back among the last names with the next save, however many came after it", async () => {
  for (const last of ["another device", "the phone, opened again", "an older version"]) {
    const cloud = fakeServer(),
      { phone: storage, keep } = weakStorage(),
      first = device(cloud.server, { keep: keep() });
    await first.open();
    cloud.offline = true;
    const undo = removeGoal(first);
    await idle();
    storage.fails = (_call, reads) => !reads;
    undo();
    await idle();
    cloud.offline = false;
    first.save("transaction", coffee("Tea", "1"));
    await idle();
    await saveMany(first, cloud, 250);
    first.save("transaction", coffee("Milk", "1"));
    await idle();
    if (last === "an older version") olderSaves(cloud, "Bread");
    else {
      const other = device(cloud.server, { time: first.time, keep: last.startsWith("the phone") ? keep() : null });
      await other.open();
      other.save("transaction", coffee("Bread", "1"));
      await idle();
    }
    storage.fails = () => false;
    const again = device(cloud.server, { keep: keep(), time: first.time });
    await again.open();
    await lookAgain(again);
    assert.equal(goalOf(cloud.saved()), 2500, last);
    assert.equal(manyOf(cloud.saved()), 250, last);
    assert.deepEqual(again.reports, [], last);
  }
});
test("a saved workspace names the last thousand changes, and version 1.10.1 sees those that it would name", async () => {
  const cloud = fakeServer(),
    phone = device(cloud.server),
    save = async (name: string) => {
      phone.save("transaction", coffee(name));
      await idle();
    };
  await phone.open();
  await save("Tea");
  assert.deepEqual([namesIn(cloud).length, lastNamesIn(cloud).length], [1, 1]);
  const all = Array.from({ length: 999 }, (_, i) => `earlier ${i}`);
  cloud.row = { ...cloud.saved(), savedChanges: [all.slice(0, -200), ...all.slice(-200)] };
  await save("Milk");
  assert.deepEqual(namesIn(cloud).slice(0, -1), all);
  assert.deepEqual(lastNamesIn(cloud), namesIn(cloud).slice(-200));
  await save("Bread");
  assert.deepEqual(namesIn(cloud).slice(0, -2), all.slice(1));
  assert.deepEqual(lastNamesIn(cloud), namesIn(cloud).slice(-200));
  // What is no name is passed over, wherever it comes from.
  const last = all.slice(-3);
  for (const first of [[], [[]], [null], [5], [{ at: 1, older: ["a"] }], [[null, 5, {}]]]) {
    cloud.row = { ...cloud.saved(), savedChanges: [...first, ...last] };
    await save("Eggs");
    assert.deepEqual([namesIn(cloud).length, namesIn(cloud).slice(0, 3)], [4, last]);
  }
});
