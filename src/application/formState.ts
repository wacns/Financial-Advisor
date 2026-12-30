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
/** Lets go of every unfinished form and every filter, as what they name can be gone. */
export function forgetForms() {
  drafts.clear();
  forgetChoices();
}
/** Whose workspace is open. The next person finds nothing of the last one's. */
export function setDraftOwner(id: string) {
  if (id !== owner) forgetForms();
  owner = id;
}
export function keepDraft(form: FormSpec, draft: Draft, of: string) {
  if (of === owner && draft.touched.length) drafts.set(keyOf(form), draft);
}
export const dropDraft = (form: FormSpec) => drafts.delete(keyOf(form));

/** The fields of each message that names another one, or none. */
const about: [message: RegExp, ...fields: string[]][] = [
  [/expiry must/i, "expires"],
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
  [/^Interest cannot/, "interest"],
  [/^Reward rate must/, "rewardRate"],
  [/^Cycle day must/, "cycleStartDay"],
  [/^Enter the name without|already exists\.$|^Tag must|^Enter a tag/, "name"],
  [/^Spending limit/, "limit"],
  [/^Target must/, "target"],
  [/^Budget must/, "budget"],
  [/^Planned payment/, "installment"],
  [/amount received\.$/, "received"],
  [/exceeds? (this|the|the remaining) milestone/, "amount"],
  [/^Milestone dates must|^Project target must/, "due", "targetDate", "startDate"],
  [/weekly allocations/, "week1", "week2", "week3", "week4"],
];
/** Whether an amount is refused as it is typed: too many decimals, or far too much. */
const isRefused = (text: string) => {
  try {
    toFils(text);
    return false;
  } catch {
    return true;
  }
};
const words = (label: string) => label.replace(/\(.*?\)/g, "").trim().toLowerCase();
/**
 * The shown field a message is about, as the commands only say what is wrong in words. Of several it
 * is one that was changed since the form was opened with the values of before.
 */
export function fieldOf(
  message: string,
  fields: readonly FormField[],
  values: Record<string, unknown>,
  before: Record<string, unknown> = {},
): string | undefined {
  const said = message.toLowerCase(),
    held = (field: FormField) => String(values[field.name] ?? "").trim(),
    changed = (field: FormField) => held(field) !== String(before[field.name] ?? "").trim(),
    numbers = fields.filter((field) => field.type === "number"),
    needed = (field: FormField) => !/optional|blank/.test(field.label),
    // What someone owes is below zero, and rightly so.
    signed = (field: FormField) => /signed|negative/.test(field.label);
  const names = about.find(([text]) => text.test(message))?.slice(1) ?? [],
    named = fields.filter((field) => names.includes(field.name));
  if (named.length) return (named.find(changed) ?? named[0])?.name;
  const wrong = /decimal places|too large/.test(said)
    ? numbers.find((field) => held(field) && isRefused(held(field)))
    : said.includes("negative")
      ? numbers.find((field) => !signed(field) && typedNumber(held(field)) < 0)
      : undefined;
  if (wrong) return wrong.name;
  const found =
    (/amount|number|exchange rates must/.test(said)
      ? numbers.find(
          (field) =>
            needed(field) &&
            (!held(field) || !(signed(field) ? isFinite(typedNumber(held(field))) : typedNumber(held(field)) > 0)),
        )
      : undefined) ??
    (said.includes("date")
      ? fields.find((field) => field.type === "date" && needed(field) && !isCivilDate(held(field)))
      : undefined) ??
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
