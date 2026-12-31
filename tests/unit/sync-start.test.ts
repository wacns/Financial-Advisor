// A phone that is started again: what it shows from its own copy, and what the server makes of it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { entryStep, planStep, undoStep } from "../../src/application/sync-changes.ts";
import type { Step } from "../../src/application/sync-changes.ts";
import { createCopies } from "../../src/application/sync-copy.ts";
import { createWorkspaces } from "../../src/application/sync-workspaces.ts";
import type { Opened } from "../../src/application/sync-workspaces.ts";
import { Refused, SessionOver } from "../../src/application/sync.ts";
import type { Report, Server } from "../../src/application/sync.ts";
import { applyEntry } from "../../src/application/workspace.ts";
import { normalizeWorkspace } from "../../src/domain/model.ts";
import type { Workspace } from "../../src/domain/types.ts";
import { demoState } from "../../src/finance.ts";
import { must } from "../../src/guards.ts";
import { fakeClock, fakePhone, idle } from "./sync-phone.ts";

const empty = (): Workspace => normalizeWorkspace(demoState()),
  json = (value: unknown): unknown => JSON.parse(JSON.stringify(value));
/** The server and one phone, which can be started again and again. */
function world() {
  const rows = new Map<string, unknown>([
      ["sam", json(empty())],
      ["laila", json(empty())],
    ]),
    trouble = {
      offline: false,
      /** Nothing answers, as on a connection that hangs. */
      hangs: false,
      over: false,
      refused: false,
      /** Reading works, but no write arrives. */
      loseWrites: false,
      /** The next write arrives, but its answer does not. */
      loseAnswer: false,
    },
    count = { reads: 0, writes: 0 },
    phone = fakePhone(),
    kept = new Map<string, string>();
  let number = 0;
  async function reached() {
    if (trouble.hangs) await new Promise(() => {});
    if (trouble.offline) throw Error("Failed to fetch");
  }
  const cloud = (owner: string): Server => ({
    async confirm() {
      await reached();
      if (trouble.over) throw new SessionOver("Your session has ended. Sign in again.");
    },
    async read() {
      await reached();
      if (trouble.refused) throw new Refused("permission denied");
      count.reads++;
      return structuredClone(rows.get(owner) ?? null);
    },
    async write(next) {
      await reached();
      if (trouble.loseWrites) throw Error("Failed to fetch");
      count.writes++;
      rows.set(owner, json(next));
      if (!trouble.loseAnswer) return true;
      trouble.loseAnswer = false;
      throw Error("Failed to fetch");
    },
  });
  /** Starts the app. What was in the memory of the one before is gone, and so are its timers. */
  function launch() {
    const time = fakeClock(),
      told: Report[] = [],
      workspaces = createWorkspaces({
        cloud,
        demo: () => cloud("demo"),
        store: {
          get: async (key) => kept.get(key) ?? null,
          set: async (key, value) => void kept.set(key, value),
          remove: async (key) => void kept.delete(key),
        },
        copies: createCopies(phone.store, time.clock),
        clock: time.clock,
        uuid: () => `id-${++number}`,
      });
    let shown: Opened | null = null;
    workspaces.listen({
      changed: () => {},
      told(from, report) {
        if (from === shown || !shown) told.push(report);
        return from === shown || !shown;
      },
    });
    /** Opens as the app does: from the copy, or else from the server. */
    async function open(owner = "sam") {
      const { opened } = await workspaces.openPerson(owner),
        fromCopy = await opened.sync.openCopy(empty());
      if (!fromCopy) await opened.sync.open(empty());
      shown = opened;
      return { opened, fromCopy, atOnce: names(opened) };
    }
    const names = (opened: Opened) =>
      must(opened.sync.snapshot().workspace, "workspace").transactions.map(({ name }) => name);
    return { workspaces, time, told, open, names };
  }
  /** A phone that was online with this person before, and was closed after its copy was written. */
  async function used(steps: Step[] = []) {
    const app = launch(),
      { opened } = await app.open();
    for (const step of steps) opened.sync.save(step);
    await idle();
    await app.time.pass(60_000);
    assert.equal(phone.files.size, 1);
    return app;
  }
  /** Another device of the same person. */
  const other = (kind: string, data: Record<string, unknown>, id?: string, owner = "sam") =>
    rows.set(owner, json(applyEntry(rows.get(owner), kind, data, id)));
  /** The saved workspace, without the names of the changes in it. */
  const saved = (owner = "sam"): Workspace => {
    const { savedChanges: _, ...workspace }: Workspace & { savedChanges?: unknown } = normalizeWorkspace(rows.get(owner));
    return workspace;
  };
  return { rows, trouble, count, phone, kept, launch, used, other, saved };
}
const expense = (name: string, amount = "2.5", more = {}) => ({
  name,
  amount,
  type: "expense",
  category: "Food & drink",
  accountId: "current",
  date: "2026-12-20",
  ...more,
});
const add = (name: string, amount?: string, more?: object) => entryStep("transaction", expense(name, amount, more));
const times = (workspace: Workspace, name: string) => workspace.transactions.filter((t) => t.name === name).length;
const bank = (workspace: Workspace) => must(workspace.accounts.find(({ id }) => id === "current"), "account").balance;

test("a cold start without a connection opens the copy at once, says so, and goes on trying", async () => {
  const { used, launch, trouble, count, saved } = world();
  await used([add("Coffee")]);
  trouble.offline = true;
  count.reads = 0;
  const app = launch(),
    { opened, fromCopy, atOnce } = await app.open();
  assert.equal(fromCopy, true);
  assert.ok(atOnce.includes("Coffee"));
  assert.equal(count.reads, 0);
  await idle();
  assert.equal(opened.sync.snapshot().sync, "waiting");
  // Nothing of the person's waits, so nothing has to be said about it.
  assert.deepEqual(app.told, []);
  for (let i = 0; i < 8; i++) await app.time.pass(60_000);
  assert.deepEqual(app.time.pauses().filter((ms) => ms > 60_000), []);
  trouble.offline = false;
  await app.time.pass(60_000);
  assert.equal(opened.sync.snapshot().sync, "saved");
  assert.deepEqual(app.told, []);
  assert.deepEqual(opened.sync.snapshot().workspace, saved());
});
test("with a connection the copy is shown first, and what the server has replaces it quietly", async () => {
  const { used, launch, other, saved, count } = world();
  await used();
  other("transaction", expense("Taxi", "4"));
  const app = launch(),
    { opened, atOnce } = await app.open();
  assert.ok(!atOnce.includes("Taxi"));
  await idle();
  assert.deepEqual(opened.sync.snapshot().workspace, saved());
  assert.ok(app.names(opened).includes("Taxi"));
  assert.equal(opened.sync.snapshot().sync, "saved");
  assert.equal(count.writes, 0);
  assert.deepEqual(app.told, []);
  // The next start has it too, also without a connection.
  await app.time.pass(60_000);
  const next = await launch().open();
  assert.ok(next.atOnce.includes("Taxi"));
});
test("a server that does not answer shows as waiting after a moment, not at once", async () => {
  const { used, launch, trouble } = world();
  await used();
  trouble.hangs = true;
  const app = launch(),
    { opened } = await app.open();
  await app.time.pass(1000);
  assert.equal(opened.sync.snapshot().sync, "saved");
  await app.time.pass(2000);
  assert.equal(opened.sync.snapshot().sync, "waiting");
  assert.deepEqual(app.told, []);
  // Also while the first try goes on, which takes the client half a minute with an old session.
  // The change is not confirmed as saved then, but said to wait.
  opened.sync.save(add("Karak"));
  await idle();
  assert.equal(opened.sync.snapshot().sync, "waiting");
  assert.equal(opened.sync.snapshot().behind, true);
  assert.deepEqual(app.told, [{ type: "waiting", kept: true }]);
});
test("a fresh start without an answer says that there is no connection, and is not made later", async () => {
  const { used, launch, trouble, count, saved } = world();
  await used([add("Coffee")]);
  trouble.hangs = true;
  const app = launch(),
    { opened } = await app.open(),
    asked = assert.rejects(opened.sync.now(entryStep("newStart", {}), 15_000), /There is no connection, so nothing was changed/);
  await idle();
  await app.time.pass(15_000);
  await asked;
  assert.deepEqual([opened.sync.snapshot().unsaved, opened.sync.snapshot().making, count.writes], [0, false, 1]);
  assert.equal(times(saved(), "Coffee"), 1);
});
test("a change made in the first moment of a start without an answer is said to wait too", async () => {
  const { used, launch, trouble } = world();
  await used();
  trouble.hangs = true;
  const app = launch(),
    { opened } = await app.open();
  opened.sync.save(add("Karak"));
  await idle();
  assert.deepEqual(app.told, []);
  await app.time.pass(3000);
  assert.deepEqual(app.told, [{ type: "waiting", kept: true }]);
  assert.equal(opened.sync.snapshot().sync, "waiting");
});
test("a phone that can never keep a copy does not pile up what is saved", async () => {
  const { used, launch, trouble, phone, kept, saved } = world(),
    app = await used(),
    { opened } = await app.open();
  phone.store.files.write = () => Promise.reject(Error("No space left on device"));
  for (let i = 0; i < 120; i++) {
    opened.sync.save(add(`Tea ${i}`, "0.1"));
    await idle();
    await app.time.pass(16_000);
  }
  assert.equal(saved().transactions.filter(({ name }) => name.startsWith("Tea")).length, 120);
  assert.ok(kept.size <= 60, String(kept.size));
  // The old copy went with them: alone, it would hide what was saved since.
  assert.equal(phone.files.size, 0);
  trouble.offline = true;
  const { opened: next } = await launch().workspaces.openPerson("sam");
  assert.equal(await next.sync.openCopy(empty()), false);
});
test("unsaved changes are on top of the copy, and each arrives once", async () => {
  const { used, launch, trouble, saved } = world(),
    app = await used(),
    before = bank(saved());
  trouble.offline = true;
  const { opened } = await app.open();
  opened.sync.save(add("Karak", "1.5"));
  await idle();
  const again = launch(),
    second = await again.open();
  assert.ok(second.atOnce.includes("Karak"));
  assert.equal(second.opened.sync.snapshot().unsaved, 1);
  second.opened.sync.save(add("Bread", "0.5"));
  await idle();
  const third = launch(),
    last = await third.open();
  assert.deepEqual(last.atOnce.filter((name) => ["Karak", "Bread"].includes(name)).sort(), ["Bread", "Karak"]);
  await idle();
  trouble.offline = false;
  await third.time.pass(60_000);
  assert.equal(times(saved(), "Karak"), 1);
  assert.equal(times(saved(), "Bread"), 1);
  assert.equal(bank(saved()), before - 2);
  assert.deepEqual(last.opened.sync.snapshot().workspace, saved());
  assert.equal(last.opened.sync.snapshot().sync, "saved");
});
test("a delete that was taken back before the server answered leaves the copy as it was", async () => {
  const { used, launch, trouble, saved, kept, other, count } = world(),
    app = await used([add("Coffee")]),
    id = must(saved().transactions.find(({ name }) => name === "Coffee"), "Coffee").id;
  trouble.offline = true;
  count.writes = 0;
  const { opened } = await app.open(),
    before = must(opened.sync.snapshot().workspace, "workspace"),
    gone = opened.sync.save(entryStep("deleteTransaction", {}, id));
  await idle();
  opened.sync.save(undoStep(gone, before, must(opened.sync.snapshot().workspace, "workspace")));
  await idle();
  assert.equal(opened.sync.snapshot().unsaved, 0);
  assert.deepEqual([...kept.keys()].filter((key) => key.includes("unsaved")), []);
  const again = launch(),
    second = await again.open();
  assert.ok(second.atOnce.includes("Coffee"));
  await idle();
  trouble.offline = false;
  other("editTransaction", expense("Coffee", "9"), id);
  await again.time.pass(60_000);
  assert.equal(saved().transactions.find((t) => t.id === id)?.amount, 9);
  assert.deepEqual(second.opened.sync.snapshot().workspace, saved());
  assert.equal(count.writes, 0);
  assert.deepEqual(again.told, []);
});
test("a change that arrived just before the app was closed is seen without a connection, and stays once", async () => {
  const { used, launch, trouble, saved, count } = world(),
    app = await used(),
    before = bank(saved());
  const { opened } = await app.open();
  opened.sync.save(add("Coffee"));
  await idle();
  assert.equal(times(saved(), "Coffee"), 1);
  // Closed here: the copy is still the one from before.
  trouble.offline = true;
  const again = launch(),
    second = await again.open();
  assert.ok(second.atOnce.includes("Coffee"));
  assert.equal(second.opened.sync.snapshot().unsaved, 0);
  trouble.offline = false;
  count.writes = 0;
  await again.time.pass(60_000);
  assert.equal(times(saved(), "Coffee"), 1);
  assert.equal(bank(saved()), before - 2.5);
  assert.equal(count.writes, 0);
});
test("a change that arrived is never sent again, also when the server lost sight of it", async () => {
  const { used, launch, saved, other, rows, kept, phone } = world(),
    app = await used([add("Coffee")]),
    id = must(saved().transactions.find(({ name }) => name === "Coffee"), "Coffee").id;
  const { opened } = await app.open();
  opened.sync.save(entryStep("editTransaction", expense("Coffee", "3"), id));
  await idle();
  // Closed before the copy had it. An older app on another device then forgets which changes are in.
  other("editTransaction", expense("Coffee", "9"), id);
  const { savedChanges: _, ...row } = JSON.parse(JSON.stringify(rows.get("sam")));
  rows.set("sam", row);
  const again = launch(),
    second = await again.open();
  await idle();
  await again.time.pass(60_000);
  const coffee = (workspace: Workspace | null) => workspace?.transactions.find((t) => t.id === id)?.amount;
  assert.equal(coffee(saved()), 9);
  assert.equal(coffee(second.opened.sync.snapshot().workspace), 9);
  // Once the copy has it, the change itself is gone from the phone.
  assert.equal(kept.size, 0);
  assert.equal(phone.files.size, 1);
});
test("a change that another device saved over waits again, and stays on the phone for that", async () => {
  // The copy with the change is written before, or only after the change was seen to be gone.
  for (const copiedFirst of [true, false]) {
    const { used, launch, trouble, rows, saved, count } = world(),
      app = await used(),
      { opened } = await app.open(),
      before = structuredClone(rows.get("sam"));
    await idle();
    opened.sync.save(add("Coffee"));
    await idle();
    assert.equal(times(saved(), "Coffee"), 1);
    if (copiedFirst) await app.time.pass(60_000);
    rows.set("sam", before);
    // It is read again, but cannot be written.
    const { writes } = count;
    trouble.loseWrites = true;
    await opened.sync.refresh();
    await idle();
    assert.equal(count.writes, writes);
    assert.equal(opened.sync.snapshot().unsaved, 1);
    await app.time.pass(16_000);
    trouble.offline = true;
    const again = launch(),
      second = await again.open();
    assert.equal(second.opened.sync.snapshot().unsaved, 1, String(copiedFirst));
    assert.equal(second.atOnce.filter((name) => name === "Coffee").length, 1);
    await idle();
    trouble.offline = trouble.loseWrites = false;
    await again.time.pass(60_000);
    assert.equal(times(saved(), "Coffee"), 1);
  }
});
test("a change that does not fit an old copy is kept for the server, not dropped", async () => {
  const { used, launch, other, saved, trouble, phone } = world();
  await used();
  const oldFiles = new Map(phone.files);
  other("transaction", expense("Taxi", "4"));
  const app = launch(),
    { opened } = await app.open();
  await app.time.pass(60_000);
  const taxi = must(saved().transactions.find(({ name }) => name === "Taxi"), "Taxi").id;
  trouble.offline = true;
  opened.sync.save(entryStep("template", { transactionId: taxi, name: "Ride home" }));
  await idle();
  // The copy on the disk is one from before the taxi was there.
  phone.files.clear();
  oldFiles.forEach((bytes, name) => phone.files.set(name, bytes));
  const again = launch(),
    second = await again.open();
  const rides = (workspace: Workspace | null) => workspace?.templates.filter(({ name }) => name === "Ride home").length;
  assert.equal(rides(second.opened.sync.snapshot().workspace), 0);
  assert.equal(second.opened.sync.snapshot().unsaved, 1);
  await again.time.pass(1000);
  assert.deepEqual(again.told.filter(({ type }) => type !== "waiting"), []);
  trouble.offline = false;
  await again.time.pass(60_000);
  assert.equal(rides(saved()), 1);
  assert.equal(rides(second.opened.sync.snapshot().workspace), 1);
  assert.deepEqual(again.told.map(({ type }) => type), ["waiting", "saved"]);
});
test("a flipped plan and a lost answer are not applied twice after a start from the copy", async () => {
  const { used, launch, trouble, saved } = world(),
    app = await used(),
    { opened } = await app.open(),
    now = must(opened.sync.snapshot().workspace, "workspace"),
    paused = (workspace: Workspace | null) => workspace?.recurring.find(({ id }) => id === "ewa-plan")?.paused;
  assert.ok(!paused(now));
  trouble.loseAnswer = true;
  opened.sync.save(planStep(now, "pause", "ewa-plan"));
  await idle();
  assert.equal(paused(saved()), true);
  trouble.offline = true;
  const again = launch(),
    second = await again.open();
  assert.equal(paused(second.opened.sync.snapshot().workspace), true);
  trouble.offline = false;
  await again.time.pass(60_000);
  assert.equal(paused(saved()), true);
});
test("what was too large to keep is named at once, and as lost only after the server was asked", async () => {
  const receipt = `data:image/png;base64,${"A".repeat(250_000)}`;
  for (const arrived of [true, false]) {
    const { used, launch, trouble, saved } = world(),
      app = await used(),
      { opened } = await app.open();
    trouble[arrived ? "loseAnswer" : "offline"] = true;
    opened.sync.save(add("Receipt", "2.5", { receipt }));
    await idle();
    trouble.offline = true;
    const again = launch(),
      second = await again.open();
    await idle();
    assert.ok(!second.atOnce.includes("Receipt"));
    assert.deepEqual(again.told.map(({ type }) => type), ["unsure"]);
    trouble.offline = false;
    await again.time.pass(60_000);
    assert.deepEqual(again.told.map(({ type }) => type), arrived ? ["unsure", "saved"] : ["unsure", "lost", "saved"]);
    assert.equal(times(saved(), "Receipt"), arrived ? 1 : 0);
  }
});
test("a copy that is known to miss something it cannot show is not opened", async () => {
  const { used, launch, trouble } = world(),
    app = await used(),
    { opened } = await app.open(),
    now = must(opened.sync.snapshot().workspace, "workspace");
  opened.sync.save({ type: "replace", workspace: { ...now, transactions: [] } });
  await idle();
  trouble.offline = true;
  const { opened: next } = await launch().workspaces.openPerson("sam");
  assert.equal(await next.sync.openCopy(empty()), false);
});
test("a session that is over closes the workspace, and keeps only what is not saved", async () => {
  for (const waiting of [false, true]) {
    const { used, launch, trouble, phone, kept, saved } = world(),
      app = await used();
    if (waiting) {
      trouble.offline = true;
      (await app.open()).opened.sync.save(add("Karak"));
      await idle();
      trouble.offline = false;
    }
    trouble.over = true;
    const again = launch(),
      { opened, fromCopy } = await again.open();
    assert.equal(fromCopy, true);
    await idle();
    assert.equal(opened.sync.snapshot().workspace, null);
    assert.deepEqual(again.told, [
      { type: "over", problem: "Your session has ended. Sign in again.", unsaved: waiting ? 1 : 0 },
    ]);
    assert.ok(phone.empty());
    assert.equal(kept.size > 0, waiting);
    await again.time.pass(600_000);
    assert.equal(again.told.length, 1);
    // The same person signs in again, in this start or in the next.
    trouble.over = false;
    for (const later of [again, launch()]) {
      await later.open();
      await idle();
      assert.equal(times(saved(), "Karak"), waiting ? 1 : 0);
    }
  }
});
test("what the server has does not stay on the phone when the session ends before the copy has it", async () => {
  for (const way of ["over", "rest"] as const) {
    const { used, launch, trouble, phone, kept, saved } = world(),
      app = await used(),
      { opened } = await app.open();
    opened.sync.save(add("Coffee"));
    await idle();
    assert.equal(times(saved(), "Coffee"), 1);
    assert.ok(kept.size > 0);
    if (way === "rest") app.workspaces.rest();
    else {
      trouble.over = true;
      await launch().open();
    }
    await idle();
    assert.equal(kept.size, 0, way);
    assert.ok(phone.empty(), way);
  }
});
test("someone who signs in again after the session ended has a copy again", async () => {
  const { used, launch, trouble, phone } = world(),
    app = await used();
  trouble.offline = true;
  const { opened } = await app.open();
  opened.sync.save(add("Karak"));
  await idle();
  assert.equal(app.workspaces.rest(), 1);
  await idle();
  assert.ok(phone.empty());
  trouble.offline = false;
  const again = await app.open();
  assert.ok(again.atOnce.includes("Karak"));
  await idle();
  await app.time.pass(60_000);
  trouble.offline = true;
  assert.ok((await launch().open()).atOnce.includes("Karak"));
});
test("the first change after a silent start without a connection says that it waits", async () => {
  const { used, launch, trouble } = world();
  await used();
  trouble.offline = true;
  const app = launch(),
    { opened } = await app.open();
  for (let i = 0; i < 4; i++) await app.time.pass(60_000);
  assert.deepEqual(app.told, []);
  opened.sync.save(add("Karak"));
  await idle();
  assert.deepEqual(app.told, [{ type: "waiting", kept: true }]);
  assert.equal(opened.sync.snapshot().behind, true);
});
test("a refusal that is not about the session leaves the copy open and says so", async () => {
  const { used, launch, trouble, phone, saved } = world();
  await used();
  trouble.refused = true;
  const app = launch(),
    { opened } = await app.open();
  await idle();
  assert.deepEqual(app.told, [{ type: "unread", problem: "permission denied" }]);
  assert.equal(opened.sync.snapshot().sync, "waiting");
  assert.equal(phone.files.size, 1);
  trouble.refused = false;
  await opened.sync.wake();
  assert.deepEqual(opened.sync.snapshot().workspace, saved());
  assert.deepEqual(app.told.map(({ type }) => type), ["unread", "saved"]);
});
test("a row that is gone from the server is not replaced by the copy or by an empty one", async () => {
  const { used, launch, rows, count } = world();
  await used([add("Coffee")]);
  rows.delete("sam");
  count.writes = 0;
  const app = launch(),
    { opened } = await app.open();
  await idle();
  opened.sync.save(add("Tea"));
  await app.time.pass(60_000);
  assert.equal(count.writes, 0);
  assert.equal(rows.has("sam"), false);
  assert.ok(app.names(opened).includes("Coffee"));
});
test("someone else who signs in finds nothing of the person before", async () => {
  const { used, launch, trouble, phone, rows } = world();
  await used([add("Coffee")]);
  const app = launch(),
    { opened, fromCopy } = await app.open("laila");
  assert.equal(fromCopy, false);
  assert.ok(!app.names(opened).includes("Coffee"));
  await app.time.pass(60_000);
  trouble.offline = true;
  const next = await launch().open("laila");
  assert.equal(next.fromCopy, true);
  assert.ok(!next.atOnce.includes("Coffee"));
  // And the other way round, while the app is open.
  trouble.offline = false;
  const again = launch();
  await again.open("laila");
  await again.open("sam");
  await again.time.pass(60_000);
  assert.equal(phone.files.size, 1);
  assert.equal(await createCopies(phone.store, fakeClock().clock).load("laila"), null);
  assert.ok(rows.has("laila"));
});
test("signing out deletes the copy and its key, also when a write was waiting or the session went first", async () => {
  for (const way of ["leave", "rest", "nobody"] as const) {
    const { used, phone, launch, kept } = world(),
      app = await used(),
      { opened } = await app.open();
    await idle();
    opened.sync.save(add("Coffee"));
    if (way === "leave") await app.workspaces.leave();
    if (way === "rest") app.workspaces.rest();
    if (way === "nobody") await launch().workspaces.forgetCopy();
    await idle();
    if (way !== "nobody") await app.time.pass(600_000);
    assert.ok(phone.empty(), way);
    // The save was on its way when the session ended, and arrived.
    if (way !== "nobody") assert.equal(kept.size, 0, way);
  }
});
test("the copy is written when the app goes away, and holds nothing that is not saved", async () => {
  const { used, trouble, phone } = world(),
    app = await used(),
    { opened } = await app.open(),
    copy = async () => {
      const row: unknown = await createCopies(phone.store, fakeClock().clock).load("sam");
      return normalizeWorkspace(row).transactions.map(({ name }) => name);
    };
  opened.sync.save(add("Coffee"));
  await idle();
  assert.ok(!(await copy()).includes("Coffee"));
  app.workspaces.putAway();
  await idle();
  assert.ok((await copy()).includes("Coffee"));
  trouble.offline = true;
  opened.sync.save(add("Karak"));
  app.workspaces.putAway();
  await app.time.pass(60_000);
  assert.ok(!(await copy()).includes("Karak"));
});
test("a copy that is not changed is not written again", async () => {
  const { used, phone, launch } = world();
  await used();
  const before = phone.disk.writes,
    app = launch(),
    { opened } = await app.open();
  for (let i = 0; i < 5; i++) {
    await opened.sync.refresh();
    await app.time.pass(60_000);
  }
  assert.equal(phone.disk.writes, before);
});
test("a phone whose disk is full keeps the changes beside the old copy", async () => {
  const { used, launch, trouble, phone, saved } = world(),
    app = await used(),
    { opened } = await app.open();
  phone.disk.full = true;
  opened.sync.save(add("Coffee"));
  await app.time.pass(60_000);
  assert.equal(times(saved(), "Coffee"), 1);
  trouble.offline = true;
  const { atOnce } = await launch().open();
  assert.ok(atOnce.includes("Coffee"));
});
