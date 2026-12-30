import test from "node:test";
import assert from "node:assert/strict";
import { draftOf, keepDraft, setDraftOwner } from "../../src/application/formState.ts";
import { entryForm } from "../../src/application/forms.ts";
import { demoState } from "../../src/finance.ts";

const state = demoState();
const open = (draft?: Record<string, unknown>) => entryForm("transaction", null, state, { draft });

test("an unfinished form comes back, but never in the place of a copy", () => {
  setDraftOwner("sam");
  const half = { values: { ...open().values, name: "Karak" }, touched: ["name"] };
  keepDraft(open(), half, "sam");
  assert.deepEqual(draftOf(open()), half);
  assert.equal(draftOf(open({ name: "Rent", amount: 300 })), undefined);
});

test("the next person finds nothing of the last one's", () => {
  setDraftOwner("alex");
  assert.equal(draftOf(open()), undefined);
  keepDraft(open(), { values: {}, touched: ["name"] }, "sam");
  assert.equal(draftOf(open()), undefined);
});
