import { currencyOf } from "../domain/capture.ts";
import { currencyCodes } from "../domain/model.ts";
// "Coffee 1.200" or "taxi 3": words first, then one amount and nothing else.
const number = "[0-9٠-٩۰-۹]+(?:[.٫][0-9٠-٩۰-۹]{1,3})?",
  codes = `${currencyCodes.join("|")}|BD|د\\.ب`,
  note = new RegExp(`^(\\p{L}[\\p{L}\\p{M}'’& -]*?)\\s+(${number})$`, "u"),
  // One that names its currency: "taxi BD 3" or "taxi 3 dinars".
  priced = new RegExp(
    `^(\\p{L}[\\p{L}\\p{M} ]*?)\\s+(?:(${codes})\\s*(${number})|(${number})\\s*(${codes}|dinars?|riyals?|درهم|دينار|دنانير))$`,
    "iu",
  ),
  // A number after one of these is rarely what was paid: a card, a code, a time or a balance.
  otherNumber =
    /\b(?:card|account|acct|ending|ref|reference|otp|code|pin|no|number|balance|visa|mastercard|mada|atm|terminal|branch|flat|room|mobile|phone|tel|at|on|by|to|from|for|of|until|since|is|was|are)$|(?:بطاقة|البطاقة|حساب|الحساب|رمز|الرمز|رقم|الرقم|مرجع|المرجع|رصيد|الرصيد|مدى|هاتف|جوال|شقة|الساعة|يوم|في|من|إلى)$/iu,
  currencyWord = new RegExp(`\\b(?:${codes}|dinars?|riyals?)\\b|درهم|دينار|دنانير|د\\.ب`, "iu"),
  // A year, or the number of a phone, a card or an account.
  noPrice = /^(?:(?:19|20)\d\d|[0-9٠-٩۰-۹]{7,})$/,
  // These make the parts of a line belong together, so only the person can say what was paid.
  joined =
    /\b(?:yesterday|including|incl|of which|instead|total|subtotal|sum|discount)\b|أمس|منها|شامل|بدل|[إا]جمالي|مجموع|خصم/iu,
  // Beside a price in a currency, a number can as well be a flat, a fee or a balance. So such a line
  // is only taken apart when every part is nothing but one of these and its price.
  bought =
    /^(?:coffee|tea|juice|snacks?|breakfast|lunch|dinner|food|groceries|taxi|uber|careem|fuel|petrol|parking|laundry|pharmacy|medicine|haircut|cinema|gift|clothes|قهوة|شاي|عصير|فطور|غداء|عشاء|طعام|بقالة|تاكسي|بترول|بنزين|مواقف|غسيل|صيدلية|دواء|حلاق|سينما|هدية|ملابس)$/iu;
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
          .map((part) => part.trim().replace(/\s+/g, " "))
          .filter(Boolean),
        prices = parts.map((part) => priced.exec(part)),
        named = parts.length > 1 && prices.some(Boolean),
        // On a trip the 12 of "lunch SAR 45, coffee 12" may be riyals too.
        allNamed = prices.every(Boolean);
      if (parts.length > 1 && joined.test(line)) return [line];
      const notes = parts.map((part, index) => {
        const [, item, before, second, first, after] = (named && prices[index]) || [],
          [, words = "", amount = ""] = item ? ["", item, first ?? second] : (note.exec(part) ?? []),
          code = before ?? after,
          own = code ? currencyOf(code, currency) : currency;
        return words &&
          !otherNumber.test(words) &&
          !currencyWord.test(words) &&
          !noPrice.test(amount) &&
          (!named || bought.test(words)) &&
          (allNamed || own === currency)
          ? `${words} ${own} ${amount}`
          : null;
      });
      const clear = notes.filter((one) => one !== null);
      return clear.length && clear.length === notes.length ? clear : [line];
    })
    .join("\n");
}
