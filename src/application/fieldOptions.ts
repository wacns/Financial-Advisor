import type { FieldOption } from "./enhancementForms.ts";
import { plainNumber } from "../locale.ts";
import { say } from "../sentences.ts";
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
/** Many amounts start at 0. Typing 120 behind it means 120, not 0120. */
export const typedText = (type: string, text: string, before: string): string =>
  type === "number" && /^\s*[-−]?[0٠۰]$/.test(before) ? text.replace(/^(\s*[-−]?)[0٠۰]+(?=[\d٠-٩۰-۹])/, "$1") : text;
/** What is wrong with a number, a date or a long text as it stands, once its field is left. */
export function typingProblem(type: string, text: string, max?: number): string {
  if (max && text.trim().length > max) return say("Use at most {max} characters.", { max });
  // Nobody means a thousand by 1e3, or 16 by 0x10. A tiny exchange rate reads 2.4e-7 by itself.
  if (type === "number" && text.trim() && !/^[-+]?(\d+\.?\d*|\.\d+)(e-\d+)?$/.test(plainNumber(text)))
    return "Enter a number, such as 12.500.";
  // A browser's date box takes "26" for the year 0026, which is a real date, but never the one meant.
  const year = /^(\d{4})-\d{2}-\d{2}$/.exec(text)?.[1];
  if (type === "date" && year && (year < "1900" || year > "2200"))
    return "Check the year. It should have four digits, such as 2026.";
  return "";
}
