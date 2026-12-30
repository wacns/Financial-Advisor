import { currencyCodes } from "../domain/model.ts";
// "Coffee 1.200" or "taxi 3": words first, then one amount and nothing else.
const amount = "[0-9٠-٩۰-۹]+(?:[.٫][0-9٠-٩۰-۹]{1,3})?",
  codes = `${currencyCodes.join("|")}|BD|د\\.ب`,
  words = "(\\p{L}[\\p{L}\\p{M}'’& -]*?)\\s+",
  note = new RegExp(`^${words}(${amount})$`, "u"),
  // One that says its currency itself: "taxi BD 3" or "taxi 3 dinars".
  priced = new RegExp(
    `^${words}(?:(?:${codes})\\s*${amount}|${amount}\\s*(?:${codes}|dinars?|riyals?|درهم|دينار|دنانير))$`,
    "iu",
  ),
  // A number after one of these is rarely what was paid: a card, a code, a time or a balance.
  otherNumber =
    /\b(?:card|account|acct|ending|ref|reference|otp|code|pin|no|number|balance|at|on|by|to|from|for|of|until|since|is|was|are)$|(?:بطاقة|البطاقة|حساب|الحساب|رمز|الرمز|رقم|الرقم|مرجع|المرجع|رصيد|الرصيد|الساعة|يوم|في|من|إلى)$/iu,
  currencyWord = new RegExp(
    `\\b(?:${currencyCodes.join("|")}|dinars?|riyals?)\\b|درهم|دينار|دنانير`,
    "iu",
  ),
  // BD can also stand for a birthday, which makes no difference while dinars are the currency.
  dinar = /\bBD\b/i,
  // Beside a price in a currency, a number can as well be a flat, a discount or a total. So such a
  // line is only taken apart when each part is something people buy.
  bought =
    /\b(?:coffee|tea|juice|snacks?|breakfast|lunch|dinner|food|groceries|taxi|uber|careem|fuel|petrol|parking|laundry|pharmacy|medicine|haircut|cinema|gift|clothes)$|(?:قهوة|شاي|عصير|فطور|غداء|عشاء|طعام|بقالة|تاكسي|بترول|بنزين|مواقف|غسيل|صيدلية|دواء|حلاق|سينما|هدية|ملابس)$/iu,
  earlier = /\byesterday\b|أمس/iu,
  year = /^(?:19|20)\d\d$/;
/**
 * Quick notes such as "Coffee 1.200, taxi 3" as one payment per line, each with its currency.
 * A line that is anything else, such as a bank message, stays exactly as it was written.
 */
export function spellOutNotes(input: string, currency: string): string {
  return input
    .split(/\r?\n/)
    .flatMap((line) => {
      const parts = line
          .split(/[,،;؛]\s+|[،؛]/)
          .map((part) => part.trim().replace(/\s{2,}/g, " "))
          .filter(Boolean),
        prices = parts.map((part) => priced.exec(part)?.[1]),
        named = prices.some((one) => one !== undefined);
      if (named && earlier.test(line)) return [line];
      const notes = parts.map((part, index) => {
        const price = prices[index];
        if (price !== undefined) return bought.test(price) ? part : null;
        const [, words = "", amount = ""] = note.exec(part) ?? [];
        return words &&
          !otherNumber.test(words) &&
          !currencyWord.test(words) &&
          !(currency !== "BHD" && dinar.test(words)) &&
          !/^BD$/i.test(words) &&
          !year.test(amount) &&
          (!named || bought.test(words))
          ? `${words} ${currency} ${amount}`
          : null;
      });
      const clear = notes.filter((one) => one !== null);
      return clear.length && clear.length === notes.length ? clear : [line];
    })
    .join("\n");
}
