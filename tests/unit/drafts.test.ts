import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createDraftStore,
  draftChanged,
  draftValues,
  restoredValues,
  DRAFT_LIMIT,
} from "../../src/domain/drafts.ts";
import type { DraftForm } from "../../src/domain/drafts.ts";
import { entryForm } from "../../src/application/forms.ts";
import { demoState } from "../../src/finance.ts";
import { normalizeWorkspace } from "../../src/domain/model.ts";
import { bahrainDate } from "../../src/locale.ts";
import { must } from "../../src/guards.ts";

const DAY = 86400000;
function device(onByDefault = true) {
  const data = new Map<string, string>();
  const clock = { now: Date.parse("2026-12-20T09:00:00Z") };
  const store = createDraftStore(
    {
      get: async (key) => data.get(key) ?? null,
      set: async (key, value) => data.set(key, value),
      remove: async (key) => data.delete(key),
    },
    onByDefault,
    () => clock.now,
  );
  return { data, clock, store };
}
const form = (extra: Partial<DraftForm> = {}): DraftForm => ({
  kind: "transaction",
  fields: [
    { name: "name", type: "text" },
    { name: "amount", type: "number" },
    { name: "accountId", type: "select", options: [{ value: "a" }, { value: "b" }] },
    { name: "receipt", type: "file" },
  ],
  values: { name: "", amount: "", accountId: "a", receipt: "" },
  ...extra,
});
const typed = (f: DraftForm, values: Record<string, unknown>) => ({
  ...f.values,
  ...values,
});

test("a draft is restored only for the same user and the same form", async () => {
  const { store } = device();
  const f = form();
  await store.save("user-1", f, typed(f, { name: "Sample groceries", amount: "4.250" }));
  const draft = must(await store.find("user-1", f), "draft");
  assert.deepEqual(restoredValues(draft, f), {
    name: "Sample groceries",
    amount: "4.250",
    accountId: "a",
  });
  assert.equal(await store.find("user-2", f), null);
  assert.equal(await store.find("demo", f), null);
  assert.equal(await store.find("user-1", form({ kind: "transfer" })), null);
  assert.equal(await store.find("user-1", form({ id: "project-1" })), null);
  // Another template, project or schedule occurrence opens with other values.
  assert.equal(
    await store.find("user-1", form({ values: { ...f.values, name: "Sample rent" } })),
    null,
  );
  assert.equal(
    await store.find("user-1", form({ values: { ...f.values, scheduledFor: "2027-01-01" } })),
    null,
  );
});

test("a draft is not offered over a record that changed after it was started", async () => {
  const { store } = device();
  const state = normalizeWorkspace(demoState());
  const row = must(state.transactions[0], "demo transaction");
  const before = entryForm("editTransaction", row.id, state);
  await store.save("demo", before, typed(before, { note: "Invented note" }));
  assert.ok(await store.find("demo", entryForm("editTransaction", row.id, state)));
  row.amount += 1;
  assert.equal(
    await store.find("demo", entryForm("editTransaction", row.id, state)),
    null,
  );
});

test("a new entry started yesterday keeps yesterday's date when restored", async () => {
  const { store, clock } = device();
  const opened = (time: number) => {
    const date = bahrainDate(new Date(time));
    return form({
      fields: [{ name: "name", type: "text" }, { name: "date", type: "date" }],
      values: { name: "", date },
    });
  };
  const first = opened(clock.now);
  await store.save("demo", first, typed(first, { name: "Sample taxi" }));
  clock.now += DAY;
  const later = opened(clock.now);
  const draft = must(await store.find("demo", later), "draft");
  assert.deepEqual(restoredValues(draft, later), {
    name: "Sample taxi",
    date: "2026-12-20",
  });
});

test("drafts expire after seven days and are deleted from the device", async () => {
  const { store, clock, data } = device();
  const f = form();
  await store.save("demo", f, typed(f, { name: "Sample" }));
  clock.now += 7 * DAY - 1;
  assert.ok(await store.find("demo", f));
  clock.now += 1;
  assert.equal(await store.find("demo", f), null);
  assert.equal(data.size, 0);
});

test("attachments, passwords and keys are never written to a draft", async () => {
  const { store, data } = device();
  const f = form({
    fields: [
      ...form().fields,
      { name: "pass", type: "password" },
      { name: "apiKey", type: "text" },
      { name: "token", type: "text" },
    ],
    values: { ...form().values, receipt: "data:text/plain;base64,T0xE", token: "HIDDEN-0" },
  });
  const values = typed(f, {
    name: "Sample",
    receipt: "data:text/plain;base64,TkVX",
    pass: "HIDDEN-1",
    apiKey: "HIDDEN-2",
    token: "HIDDEN-3",
  });
  assert.deepEqual(Object.keys(draftValues(f, values)), ["name", "amount", "accountId"]);
  await store.save("demo", f, values);
  assert.doesNotMatch([...data.values()].join(), /HIDDEN|data:/);
  assert.equal(draftChanged(f, typed(f, { receipt: "data:x" })), false);
});

test("without encrypted storage nothing is kept until the person opts in", async () => {
  const { store, data } = device(false);
  const f = form(),
    values = typed(f, { name: "Sample" });
  assert.equal(await store.save("demo", f, values), null);
  assert.equal(data.size, 0);
  await store.setEnabled("demo", true);
  assert.ok(await store.save("demo", f, values));
  assert.equal(await store.enabled("user-1"), false);
  await store.setEnabled("demo", false);
  assert.doesNotMatch([...data.values()].join(), /Sample/);
});

test("removing or clearing drafts leaves other users' drafts alone", async () => {
  const { store } = device();
  const f = form(),
    other = form({ kind: "goal" });
  for (const scope of ["user-1", "user-2"])
    for (const row of [f, other])
      await store.save(scope, row, typed(row, { name: "Sample" }));
  await store.remove("user-1", f);
  assert.equal(await store.find("user-1", f), null);
  assert.ok(await store.find("user-1", other));
  await store.clear("user-1");
  assert.equal(await store.count("user-1"), 0);
  assert.equal(await store.count("user-2"), 2);
});

test("saving again replaces a form's draft, and only the newest drafts are kept", async () => {
  const { store } = device();
  const f = form();
  // Started together, as quick typing does; the last one wins.
  await Promise.all(
    ["S", "Sa", "Sam"].map((name) => store.save("demo", f, typed(f, { name }))),
  );
  assert.equal(await store.count("demo"), 1);
  assert.equal((await store.find("demo", f))?.values.name, "Sam");
  for (let i = 0; i < DRAFT_LIMIT; i++) {
    const row = form({ id: `project-${i}` });
    await store.save("demo", row, typed(row, { name: "Sample" }));
  }
  assert.equal(await store.count("demo"), DRAFT_LIMIT);
  assert.equal(await store.find("demo", f), null);
});

test("choices that no longer exist are left out, and damaged storage is ignored", async () => {
  const { store, data } = device();
  const f = form();
  await store.save("demo", f, typed(f, { name: "Sample", accountId: "b" }));
  const draft = must(await store.find("demo", f), "draft");
  const smaller = form({
    fields: [
      { name: "name", type: "text" },
      { name: "accountId", type: "select", options: ["a"] },
    ],
  });
  assert.deepEqual(restoredValues(draft, smaller), { name: "Sample" });
  const key = must([...data.keys()][0], "key");
  for (const bad of ["{", "null", '[null,{"kind":1}]']) {
    data.set(key, bad);
    assert.equal(await store.find("demo", f), null);
  }
});

test("a storage failure is reported and does not block later saves", async () => {
  let broken = true;
  const data = new Map<string, string>();
  const store = createDraftStore(
    {
      get: async (key) => data.get(key),
      set: async (key, value) => {
        if (broken) throw Error("Storage is full.");
        data.set(key, value);
      },
      remove: async (key) => data.delete(key),
    },
    true,
  );
  const f = form(),
    values = typed(f, { name: "Sample" });
  await assert.rejects(store.save("demo", f, values), /full/);
  broken = false;
  assert.ok(await store.save("demo", f, values));
});
