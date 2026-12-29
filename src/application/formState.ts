import type { FormField, FormSpec } from "./enhancementForms.ts";
import { isCivilDate, toFils, typedNumber } from "../locale.ts";
import { forgetChoices } from "./remembered.ts";
type Draft = { values: Record<string, unknown>; touched: string[] };
/**
 * Forms that were left half filled in, for as long as the app is open. They are never stored, as
 * they hold amounts and names that nobody asked to save.
 */
const drafts = new Map<string, Draft>();
/** With what the form began with, so a copy of one record is never mistaken for a new one. */
const keyOf = (form: FormSpec) => `${form.kind} ${form.id ?? ""} ${JSON.stringify(form.values)}`;
export const draftOf = (form: FormSpec) => drafts.get(keyOf(form));
let owner = "";
export const draftOwner = () => owner;
/** Whose workspace is open. The next person finds nothing of the last one's. */
export function setDraftOwner(id: string) {
  if (id !== owner) {
    drafts.clear();
    forgetChoices();
  }
  owner = id;
}
export function keepDraft(form: FormSpec, draft: Draft, of: string) {
  if (of === owner && draft.touched.length) drafts.set(keyOf(form), draft);
}
export const dropDraft = (form: FormSpec) => drafts.delete(keyOf(form));

/** The field of each message that names another one, or none. */
const about: [message: RegExp, field: string][] = [
  [/^Expiry must/, "expires"],
  [/^Maturity must/, "maturity"],
  [/^Enter a start date/, "startDate"],
  [/^Tenure must/, "tenure"],
  [/^Installments need/, "count"],
  [/^Choose (different|two existing) accounts/, "toAccountId"],
  [/^Select at least one category|^Sub-budget categories overlap/, "include"],
  [/^Time must/, "time"],
  [/^Use up to five tags/, "labels"],
  [/last four digits|four digits/i, "last4"],
  [/^The credit card part/, "cardLimit"],
  [/^Enter a cash amount/, "cash"],
  [/^The principal portion/, "principal"],
  [/^Enter the name without|already exists\.$/, "name"],
];
/** Whether an amount has more decimals than the smallest coin. */
const tooFine = (text: string) => {
  try {
    toFils(text);
    return false;
  } catch {
    return true;
  }
};
const words = (label: string) => label.replace(/\(.*?\)/g, "").trim().toLowerCase();
/** The shown field a message is about, as the commands only say what is wrong in words. */
export function fieldOf(
  message: string,
  fields: readonly FormField[],
  values: Record<string, unknown>,
): string | undefined {
  const said = message.toLowerCase(),
    held = (field: FormField) => String(values[field.name] ?? "").trim();
  const wrong = (type: string, bad: (field: FormField) => boolean) =>
    fields.find((field) => field.type === type && !field.label.includes("(optional)") && bad(field));
  const named = about.find(([text]) => text.test(message))?.[1],
    known = fields.find((field) => field.name === named);
  if (known) return known.name;
  if (said.includes("decimal places")) {
    const fine = fields.find((field) => field.type === "number" && tooFine(held(field)));
    if (fine) return fine.name;
  }
  const found =
    (said.includes("amount") || said.includes("number")
      ? wrong("number", (field) => !held(field) || !(typedNumber(held(field)) > 0))
      : undefined) ??
    (said.includes("date") ? wrong("date", (field) => !isCivilDate(held(field))) : undefined) ??
    (/\bname\b/.test(said) ? fields.find((field) => field.name === "name") : undefined) ??
    fields
      .filter((field) => words(field.label).length > 3 && said.includes(words(field.label)))
      // "Payment amount" before "amount".
      .sort((a, b) => words(b.label).length - words(a.label).length)[0];
  return found?.name;
}
/** Whether a field holds something other than what the form suggests. */
export const isChanged = (field: FormField, held: unknown): boolean =>
  String(held ?? "") !== String(field.value ?? "");
/** Takes a new form straight to what has to be typed: its first empty amount or text. */
export function firstToType(form: FormSpec, shown: readonly FormField[]): string | undefined {
  const typed = shown.filter(({ type }) => ["number", "text", "textarea"].includes(type));
  // A saved record opens for reading first, unless one number is all there is to change.
  if (form.id) return shown.length === 1 ? typed[0]?.name : undefined;
  return typed.find(
    ({ name, extra }) => !extra && ["", "0"].includes(String(form.values[name] ?? "")),
  )?.name;
}
