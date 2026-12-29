import type { FieldOption } from "./enhancementForms.ts";
import { typedNumber } from "../locale.ts";
/** Plain choices are stored in small letters, such as "expense", and shown with a capital. */
export const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
export const choicesOf = (
  options: readonly FieldOption[],
  t: (text: string) => string,
): { value: string; label: string }[] =>
  options.map((option) =>
    typeof option === "string"
      ? { value: option, label: capital(t(option)) }
      : { value: option.value, label: t(option.label) },
  );
/** What is wrong with a number or a date as it stands, once its field is left. */
export function typingProblem(type: string, text: string): string {
  if (type === "number" && text.trim() && Number.isNaN(typedNumber(text)))
    return "Enter a number, such as 12.500.";
  // A browser's date box takes "26" for the year 0026, which is a real date, but never the one meant.
  const year = /^(\d{4})-\d{2}-\d{2}$/.exec(text)?.[1];
  if (type === "date" && year && (year < "1900" || year > "2200"))
    return "Check the year. It should have four digits, such as 2026.";
  return "";
}
