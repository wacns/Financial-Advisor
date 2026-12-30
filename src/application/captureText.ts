import { currencyCodes } from "../domain/model.ts";
// "Coffee 1.200" or "taxi 3": words first, then one amount and nothing else.
const amount = "[0-9٠-٩۰-۹]+(?:[.٫][0-9٠-٩۰-۹]{1,3})?",
  codes = `${currencyCodes.join("|")}|BD|د\\.ب`,
  words = "(\\p{L}[\\p{L}\\p{M}'’& -]*?)\\s+",
  note = new RegExp(`^${words}(${amount})$`, "u"),
  // One that says its currency itself: "taxi BD 3" or "taxi 3 dinars".
  whole = new RegExp(
    `^${words}(?:(?:${codes})\\s*${amount}|${amount}\\s*(?:${codes}|dinars?|riyals?|درهم|دينار|دنانير))$`,
    "iu",
  ),
  // The wording of a bank, whose messages stay in one piece.
  bank =
    /\b(?:paid|debited|credited|received|purchase|spent|charged|withdrawn|transferred|fees?|vat)\b|دفعت|خصم|شراء|استلمت|إيداع|رسوم/iu,
  // A number after one of these is rarely what was paid: a card, a code, a time or a balance.
  otherNumber =
    /\b(?:card|account|acct|ending|ref|reference|otp|code|pin|no|number|balance|at|on|by|to|from|for|of|until|since|is|was|are)$|(?:بطاقة|البطاقة|حساب|الحساب|رمز|الرمز|رقم|الرقم|مرجع|المرجع|رصيد|الرصيد|الساعة|يوم|في|من|إلى)$/iu,
  currencyWord = new RegExp(
    `\\b(?:${currencyCodes.join("|")}|dinars?|riyals?)\\b|درهم|دينار|دنانير`,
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
        .map((part) => part.trim().replace(/\s{2,}/g, " "))
        .filter(Boolean)
        .map((part) => {
          const own = whole.exec(part)?.[1];
          if (own) return bank.test(own) || otherNumber.test(own) ? null : part;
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
