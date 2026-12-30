// Forms filled in and saved as a person does it.
import { followChange, entryForm, valuesToSave } from "../../src/application/forms.ts";
import { applyEntry } from "../../src/application/workspace.ts";
import type { EntryInput } from "../../src/application/workspace.ts";
import type { FormContext, FormSpec } from "../../src/application/enhancementForms.ts";
import { normalizeWorkspace } from "../../src/domain/model.ts";
import { blankState } from "../../src/finance.ts";
import { must } from "../../src/guards.ts";
import type { Workspace } from "../../src/domain/types.ts";

let ids = 0;
export const uuid = () => `filled-${++ids}`;
export const save = (s: Workspace, kind: string, data: EntryInput = {}, id?: string) =>
  applyEntry(s, kind, data, id, uuid);
export const base = (extra: object[] = []) =>
  normalizeWorkspace({
    ...blankState(),
    accounts: [
      { id: "bank", name: "Bank", type: "Current account", balance: 1000 },
      { id: "usd", name: "Dollars", type: "Savings", currency: "USD", balance: 1000 },
      ...extra,
    ],
  });
/** Types into a form as a person does, and gives what its Save button sends. */
export function fill(form: FormSpec, typed: Record<string, string> = {}): EntryInput {
  const touched = new Set<string>();
  let values = form.values;
  for (const [name, value] of Object.entries(typed)) {
    touched.add(name);
    values = followChange(form, { ...values, [name]: value }, name, touched);
  }
  return valuesToSave(form, values, touched);
}
export const submit = (
  s: Workspace,
  kind: string,
  id?: string,
  typed: Record<string, string> = {},
  context: FormContext = {},
) => save(s, kind, fill(entryForm(kind, id, s, context), typed), id);
export const balance = (s: Workspace, id = "bank") => must(s.accounts.find((a) => a.id === id), id).balance;
export const newest = (s: Workspace) => must(s.transactions[0], "transaction");
