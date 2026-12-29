import type { FormField, FormSpec } from "./enhancementForms.ts";
import { isCivilDate, typedNumber } from "../locale.ts";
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
