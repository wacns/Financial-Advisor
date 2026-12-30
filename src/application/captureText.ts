import { currencyCodes } from "../domain/model.ts";
// "Coffee 1.200" or "taxi 3": words first, then one amount and nothing else.
const note = /^(\p{L}[\p{L}\p{M}'’& -]*?)\s+([0-9٠-٩۰-۹]+(?:[.٫][0-9٠-٩۰-۹]{1,3})?)$/u,
  // A number after one of these is rarely what was paid: a card, a code, a time or a balance.
  otherNumber =
    /\b(?:card|account|acct|ending|ref|reference|otp|code|pin|no|number|balance|at|on|by|to|from|for|of|until|since|is|was|are)$|(?:بطاقة|البطاقة|حساب|الحساب|رمز|الرمز|رقم|الرقم|مرجع|المرجع|رصيد|الرصيد|الساعة|يوم|في|من|إلى)$/iu,
  currencyWord = new RegExp(
    `\\b(?:${currencyCodes.join("|")}|BD|dinars?|riyals?)\\b|درهم|دينار|دنانير|د\\.ب`,
    "iu",
  ),
  year = /^(?:19|20)\d\d$/;
/**
 * Quick notes such as "Coffee 1.200, taxi 3" as one payment per line, each with its currency.
 * A line that is anything else, such as a bank message, stays exactly as it was written.
 */
export function spellOutNotes(input: string, currency: string): string {
  return input
    .split(/\r?\n/)
    .flatMap((line) => {
      const notes = line
        .split(/[,،;؛]\s+|[،؛]/)
        .map((part) => part.trim())
        .filter(Boolean)
        .map((part) => {
          const [, words = "", amount = ""] = note.exec(part) ?? [];
          return words &&
            !otherNumber.test(words) &&
            !currencyWord.test(words) &&
            !year.test(amount)
            ? `${words} ${currency} ${amount}`
            : null;
        });
      const clear = notes.filter((one) => one !== null);
      return clear.length && clear.length === notes.length ? clear : [line];
    })
    .join("\n");
}
