import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeWorkspace } from "../../src/domain/model.ts";
import type { Workspace } from "../../src/domain/types.ts";
import { demoState } from "../../src/finance.ts";
import { must } from "../../src/guards.ts";
import { entryStep, undoStep } from "../../src/application/sync-changes.ts";
import { noticeAfter, noticeWhenSaved, reportNotice } from "../../src/application/sync-notices.ts";
import type { Notice } from "../../src/application/sync-notices.ts";
import { Refused } from "../../src/application/sync.ts";
import type { Report } from "../../src/application/sync.ts";
import { createWorkspaces } from "../../src/application/sync-workspaces.ts";
import type { Opened } from "../../src/application/sync-workspaces.ts";

const start = (): Workspace => normalizeWorkspace(demoState());
const idle = async () => {
  for (let i = 0; i < 20; i++) await new Promise((done) => setImmediate(done));
};
/** The app on one device, with a server that holds a row for each person. */
function app(encrypted = true) {
  const rows = new Map<string, unknown>(),
    kept = new Map<string, string>(),
    trouble = { offline: false, refused: false, storage: false },
    told: Report[] = [];
  let shown: Opened | null = null,
    number = 0;
  const server = (owner: string) => ({
    async read() {
      if (trouble.offline) throw Error("Failed to fetch");
      return rows.get(owner) ?? null;
    },
    async write(next: unknown) {
      if (trouble.offline) throw Error("Failed to fetch");
      if (trouble.refused) throw new Refused("permission denied");
      rows.set(owner, JSON.parse(JSON.stringify(next)));
      return true;
    },
  });
  /** What the app starts with; the server and the storage of the device stay. */
  const launch = () => {
    const workspaces = createWorkspaces({
      cloud: server,
      demo: () => server("demo"),
      store: encrypted
        ? {
            get: async (key) => kept.get(key),
            async set(key, value) {
              if (trouble.storage) throw Error("Keystore operation failed");
              kept.set(key, value);
            },
            async remove(key) {
              if (trouble.storage) throw Error("Keystore operation failed");
              kept.delete(key);
            },
          }
        : null,
      clock: { now: () => Date.now(), later: () => () => {} },
      uuid: () => `id-${++number}`,
    });
    workspaces.listen({
      changed: () => {},
      told(from, report) {
        if (from !== shown) return false;
        told.push(report);
        return true;
      },
    });
    const show = async (opened: Opened) => {
      await opened.sync.open(start());
      shown = opened;
      told.push(...workspaces.heard(opened));
      await idle();
      return opened;
    };
    return {
      workspaces,
      show,
      async signIn(owner: string) {
        const { opened, lost } = await workspaces.openPerson(owner);
        await show(opened);
        return { opened, lost };
      },
    };
  };
  return { rows, kept, trouble, told, launch, hide: () => (shown = null) };
}
const coffee = (name = "Coffee") =>
  entryStep("transaction", {
    name,
    amount: "2.5",
    type: "expense",
    category: "Food & drink",
    accountId: "current",
    date: "2026-12-20",
  });
const names = (row: unknown) => normalizeWorkspace(row).transactions.map((t) => t.name);

test("a delete that was taken back is not sent after the session ended on a storage that failed", async () => {
  // The session can end before it is known that the storage failed.
  for (const [next, known] of [["sam", true], ["sam", false], ["laila", true]] as const) {
    const phone = app(),
      { signIn, workspaces } = phone.launch(),
      { opened } = await signIn("sam");
    opened.sync.save(coffee());
    await idle();
    phone.trouble.offline = true;
    const seen = () => must(opened.sync.snapshot().workspace, "workspace"),
      before = seen(),
      coffeeId = must(before.transactions.find(({ name }) => name === "Coffee"), "coffee").id,
      deleted = opened.sync.save(entryStep("deleteTransaction", {}, coffeeId));
    await idle();
    phone.trouble.storage = true;
    opened.sync.save(undoStep(deleted, before, seen()));
    if (known) await idle();
    assert.equal(workspaces.rest(), 0);
    await idle();
    phone.trouble.storage = phone.trouble.offline = false;
    await signIn(next);
    await idle();
    assert.ok(names(phone.rows.get("sam")).includes("Coffee"), next);
    assert.equal(phone.kept.size, 0, next);
    assert.deepEqual(phone.told.filter(({ type }) => type === "lost" || type === "dropped"), []);
  }
});
test("a delete that was taken back is over once something else is saved, however the session ends", async () => {
  for (const ends of ["by itself", "signed out"]) {
    const phone = app(),
      before = phone.launch(),
      { opened } = await before.signIn("sam");
    opened.sync.save(coffee());
    await idle();
    phone.trouble.offline = true;
    opened.sync.save(coffee("Tea"));
    const seen = () => must(opened.sync.snapshot().workspace, "workspace"),
      was = seen(),
      coffeeId = must(was.transactions.find(({ name }) => name === "Coffee"), "coffee").id,
      deleted = opened.sync.save(entryStep("deleteTransaction", {}, coffeeId));
    await idle();
    phone.trouble.storage = true;
    opened.sync.save(undoStep(deleted, was, seen()));
    await idle();
    phone.trouble.offline = false;
    await opened.sync.wake();
    await idle();
    assert.equal(before.workspaces.unsaved(), 0, ends);
    // The storage fails once more when the session ends, and works from then on.
    if (ends === "by itself") before.workspaces.rest();
    else await before.workspaces.leave();
    await idle();
    phone.trouble.storage = false;
    await phone.launch().signIn("sam");
    await idle();
    const saved = names(phone.rows.get("sam"));
    assert.ok(saved.includes("Coffee") && saved.includes("Tea"), ends);
  }
});
test("someone else who signs in gets their own workspace, and none of the changes before", async () => {
  for (const encrypted of [true, false]) {
    const phone = app(encrypted),
      { signIn, workspaces } = phone.launch(),
      { opened: sam } = await signIn("sam");
    phone.trouble.offline = true;
    sam.sync.save(coffee());
    await idle();
    assert.equal(phone.kept.size, encrypted ? 2 : 0);
    phone.trouble.offline = false;
    const { opened: laila, lost } = await signIn("laila");
    assert.equal(lost, 1);
    assert.equal(phone.kept.size, 0);
    laila.sync.save(coffee("Tea"));
    await idle();
    assert.ok(!names(phone.rows.get("laila")).includes("Coffee"));
    assert.ok(names(phone.rows.get("laila")).includes("Tea"));
    assert.equal(phone.rows.has("sam"), false);
    assert.equal(workspaces.unsaved(), 0);
    // The workspace of before can do nothing more.
    assert.throws(() => sam.sync.save(coffee()), /Sign in/);
    assert.equal((await signIn("sam")).lost, 0);
  }
});
test("an ended session keeps the changes for the same person, also through a restart", async () => {
  for (const restart of [false, true]) {
    const phone = app(),
      first = phone.launch(),
      { opened } = await first.signIn("sam");
    phone.trouble.refused = true;
    opened.sync.save(coffee());
    await idle();
    assert.equal(phone.told[0]?.type, "refused");
    assert.equal(first.workspaces.rest(), 1);
    phone.trouble.refused = false;
    first.workspaces.wake(null);
    await idle();
    assert.equal(phone.rows.has("sam"), false);
    await (restart ? phone.launch() : first).signIn("sam");
    assert.equal(names(phone.rows.get("sam")).filter((name) => name === "Coffee").length, 1);
    assert.equal(phone.kept.size, 0);
  }
});
test("signing out deletes what was given up", async () => {
  const phone = app(),
    { signIn, workspaces } = phone.launch(),
    { opened } = await signIn("sam");
  phone.trouble.offline = true;
  opened.sync.save(coffee());
  await idle();
  await workspaces.leave();
  assert.equal(phone.kept.size, 0);
  assert.equal(workspaces.unsaved(), 0);
  phone.trouble.offline = false;
  await signIn("sam");
  assert.equal(phone.rows.has("sam"), false);
});
test("changes go on while the demo is open, and what happened to them is told afterwards", async () => {
  const phone = app(),
    { signIn, show, workspaces } = phone.launch(),
    { opened } = await signIn("sam");
  phone.trouble.offline = true;
  opened.sync.save(coffee());
  await idle();
  phone.told.length = 0;
  phone.hide();
  const demo = workspaces.openDemo();
  phone.trouble.offline = false;
  await show(demo);
  assert.ok(!names(demo.sync.snapshot().workspace).includes("Coffee"));
  // Meanwhile another device archived what the change needs.
  const other = start();
  other.accounts = other.accounts.filter((a) => a.id !== "current");
  other.transactions = [];
  other.recurring = [];
  phone.rows.set("sam", other);
  workspaces.wake(demo);
  await idle();
  assert.equal(phone.told.length, 0);
  await signIn("sam");
  assert.deepEqual(phone.told.map((report) => report.type), ["dropped"]);
  assert.equal(workspaces.unsaved(), 0);
});
test("the demo is read again each time, unless a change is still on its way", async () => {
  const phone = app(),
    { show, workspaces } = phone.launch(),
    demo = await show(workspaces.openDemo());
  assert.notEqual(workspaces.openDemo(), demo);
  const again = await show(workspaces.openDemo());
  phone.trouble.refused = true;
  again.sync.save(coffee());
  await idle();
  assert.equal(workspaces.openDemo(), again);
  assert.equal(must(workspaces.openDemo().sync.snapshot().workspace, "demo").transactions[0]?.name, "Coffee");
});

const t = (text: string) => text,
  good = (text: string): Notice => ({ text, tone: "good" }),
  problem = (text: string): Notice => ({ text, tone: "problem" });
test("a problem stays until it is dismissed, and what comes after it is added", () => {
  const dropped = reportNotice(
      { type: "dropped", changes: [{ change: { id: "a", name: "Coffee", type: "entry" }, problem: "Gone." }] },
      t,
    ),
    undo = { label: "Undo", onPress: () => {} };
  assert.equal(noticeAfter(dropped, good("Saved."), true), dropped);
  assert.equal(noticeWhenSaved(dropped, good("All saved.")), dropped);
  const both = noticeAfter(dropped, { ...good("Deleted."), action: undo });
  assert.equal(both.text, `${dropped.text}\nDeleted.`);
  assert.equal(both.tone, "problem");
  assert.equal(both.action, undo);
  assert.equal(noticeAfter(problem("One"), problem("Two")).text, "One\nTwo");
  assert.equal(noticeAfter(problem("One"), problem("One")).text, "One");
  const two = noticeAfter(problem("One"), problem("Two"));
  assert.equal(noticeAfter(two, problem("One")).text, "One\nTwo");
  assert.equal(noticeAfter(two, { ...good("Two"), action: undo }).action, undo);
  assert.equal(noticeAfter(null, good("Saved."), true).text, "Saved.");
});
test("what is not known to be saved stays readable until the server was asked", () => {
  const changes = [{ id: "1", name: "Receipt", type: "entry" }] as const,
    unsure = reportNotice({ type: "unsure", changes: [...changes] }, t),
    waiting = reportNotice({ type: "waiting", kept: true }, t, () => {}),
    undo = { label: "Undo", onPress: () => {} };
  assert.match(unsure.text, /Receipt$/);
  assert.equal(noticeAfter(unsure, good("Saved."), true), unsure);
  const both = noticeAfter(unsure, waiting);
  assert.equal(both.text, `${unsure.text}\n${waiting.text}`);
  assert.equal(noticeAfter(both, waiting).text, both.text);
  const deleted = noticeAfter(both, { ...good("Deleted."), action: undo });
  assert.ok(deleted.text.startsWith(unsure.text));
  assert.equal(deleted.action, undo);
  // Then it is one or the other.
  assert.equal(noticeWhenSaved(both, good("All saved.")).text, "All saved.");
  const lost = reportNotice({ type: "lost", changes: [...changes] }, t);
  assert.equal(noticeAfter(both, lost), lost);
});
test("a notice that changes wait goes once they are saved, and does not take Undo away", () => {
  const retry = () => {},
    waiting = reportNotice({ type: "waiting", kept: true }, t, retry),
    undo = { label: "Undo", onPress: () => {} },
    deleted: Notice = { ...good("Deleted."), action: undo };
  assert.deepEqual(waiting.action, { label: "Try again", onPress: retry });
  assert.equal(noticeAfter(waiting, good("Saved."), true), waiting);
  assert.equal(noticeWhenSaved(waiting, good("All saved.")).text, "All saved.");
  assert.equal(noticeAfter(waiting, deleted), deleted);
  assert.equal(noticeAfter(deleted, waiting).action, undo);
  assert.equal(noticeAfter(deleted, waiting).tone, "problem");
  assert.equal(noticeWhenSaved(deleted, good("All saved.")), deleted);
  assert.equal(noticeWhenSaved(good("Saved."), good("All saved.")).text, "All saved.");
});
