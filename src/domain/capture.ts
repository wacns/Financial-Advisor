import { bahrainDate, isCivilDate, toFils } from "../locale.ts";
import { currencyCodes, isCurrencyCode } from "./model.ts";
import { isOneOf, must } from "../guards.ts";
import { say } from "../sentences.ts";
function fingerprint(value: string): string {
  // An idempotency hint, not a security credential. Four independent lanes
  // avoid the birthday collisions of a single 32-bit hash in large imports.
  const hashes = [2166136261, 2246822507, 3266489909, 668265263];
  for (const char of value)
    for (let i = 0; i < hashes.length; i++)
      // `?? 0` never applies here, and bitwise operators already read undefined as 0.
      hashes[i] = Math.imul(
        (hashes[i] ?? 0) ^ (char.codePointAt(0) ?? 0),
        16777619 + i * 2,
      );
  return `text-${hashes.map((h) => (h >>> 0).toString(16).padStart(8, "0")).join("")}`;
}
/** What stands in front of the number of a card, an account or a message. */
const numbered =
    /(?:\b(?:card|account|acct|a\/c|ending|ends|ref|reference|otp|code|pin|no|number)|(?:بطاق|حساب|رقم|مرجع|رمز)\p{L}*)(?:\s+(?:in|with|no|number|is))?[\s:.#*x•-]{0,24}$/iu,
  months =
    "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?|يناير|فبراير|مارس|[أا]بريل|مايو|يونيو|يوليو|[أا]غسطس|سبتمبر|[أا]كتوبر|نوفمبر|ديسمبر",
  units =
    "kg|g|grams|km|l|ltrs?|lit(?:er|re)s|ml|h|hrs?|hours|mins?|minutes|days|nights|weeks|months|years|people|persons|guests|points|كيلو|لتر|ساع(?:ة|ات)|يوم|أيام|ليال|أسابيع|شهر|أشهر|شهور|سن(?:ة|وات)|أشخاص|نقطة|نقاط",
  /** A date, a time or a quantity: a number that cannot be an amount. */
  otherwise = [
    "[0-9]{1,4}[-/][0-9]{1,2}(?:[-/][0-9]{2,4})?(?![0-9.])",
    "(?:0?[1-9]|1[0-2])[-/]20[0-9]{2}(?![0-9.])",
    "[0-9]{1,2}\\.[0-9]{1,2}\\.[0-9]{2,4}(?![0-9])",
    "20[0-9]{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12][0-9]|3[01])(?![0-9.])",
    `[0-9]{1,2}(?:st|nd|rd|th)?[ -]?(?:of )?(?:${months})(?!\\p{L})`,
    "[0-9]{1,2}(?:st|nd|rd|th)(?!\\p{L})",
    "[0-9]{1,2}:[0-9]{2}",
    "[0-9]{1,2}(?:\\.[0-9]{2})?\\s?(?:am|pm|ص|م|صباحا|مساء)(?!\\p{L})",
    // "12 BHD 250 month" can be the rent of flat 12, so one of something is only that.
    `[0-9]{1,3}(?:\\.[0-9]{1,3})?\\s?(?:${units})(?!\\p{L})`,
    "1\\s?(?:gram|lit(?:er|re)|hour|minute|day|night|week|month|year|person|guest|point)(?!\\p{L})",
    "[0-9]{1,2}-\\p{L}",
    "[0-9]{1,2} of [0-9]",
  ].join("|"),
  clear = new RegExp(`^(?:${otherwise})`, "iu"),
  allClear = new RegExp(`(?<![0-9.,])(?:${otherwise})`, "giu"),
  fils = /\.[0-9]{3}$/;
/**
 * Whether the number in front of a currency may be no amount: "card 4321 BHD 5", "flat 12 BHD 250"
 * and "12.30 BHD 4.500" look just like "5 BHD 2026". Then the person has to say what was paid, as
 * a wrong amount is worse than none. Only an amount down to the fils is one whatever comes next.
 */
function mayBeAnother(text: string, match: RegExpExecArray): boolean {
  const number = match[3];
  if (!number) return false;
  const after = text.slice(match.index + match[0].length),
    next = /^[.:]?\s*:?\s*-?([0-9][0-9,]*(?:\.[0-9]+)?)/.exec(after);
  if (next) {
    const [all, second = ""] = next;
    if (!clear.test(after.slice(all.length - second.length)))
      return !(fils.test(number) && !fils.test(second));
  }
  return (
    /^[0-9]{4,}$/.test(number) &&
    numbered.test(text.slice(Math.max(0, match.index - 60), match.index)) &&
    /[0-9]/.test(after.replace(allClear, ""))
  );
}
/** The currency someone means by a word. In Bahrain a riyal is most often the Saudi one. */
function currencyOf(word: string, usual: string): string {
  const code = word.toUpperCase(),
    meant = /^(?:BD|د\.ب)$/.test(code)
      ? ["BHD"]
      : /^(?:DINAR|دينار|دنانير)/.test(code)
        ? ["BHD", "KWD"]
        : /^RIYAL/.test(code)
          ? ["SAR", "QAR", "OMR"]
          : code === "درهم"
            ? ["AED"]
            : [code];
  return meant.includes(usual) ? usual : must(meant[0], "currency");
}
export function parseTransactionText(
  input: unknown,
  {
    today = bahrainDate(),
    defaultCurrency = "BHD",
  }: { today?: string; defaultCurrency?: string } = {},
) {
  if (typeof input !== "string" || input.length > 20000)
    throw Error("Use at most 20,000 characters.");
  const lines = input
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length > 25) throw Error("Review at most 25 messages at a time.");
  return lines.map((original) => {
    const text = original
      .replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 1632))
      .replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 1776))
      .replaceAll("٫", ".")
      .replaceAll("٬", ",");
    // split always returns at least one part.
    const [payment = ""] = text
      .replace(/\s{3,}/g, "  ")
      .split(/\b(?:(?:available|remaining|current)\s+)?balance\b|الرصيد/i);
    // Most banks in Bahrain write BD, or د.ب in Arabic.
    const codes = [...currencyCodes, "BD", "د\\.ب"].join("|"),
      words = `${codes}|dinars?|riyals?|درهم|دينار|دنانير`,
      // Only a whole amount counts. The 5 of "12,5 BHD" and the 250 of "1 250 BHD" are parts of one.
      // With its decimals an amount is complete, whatever number comes after it.
      ends = "(?![0-9]|[.,،'’][0-9]|(?<!\\.[0-9]{1,3}) [0-9]{3}(?![0-9]))",
      starts = "(?<![0-9.,،'’])(?<!(?<![0-9/.:-])[0-9]{1,3} (?=[0-9]{3}(?![0-9])))",
      pattern = new RegExp(
        `(?<![\\p{L}\\p{N}])(${codes})(?:\\.(?=\\s|[0-9,]+\\.[0-9]))?\\s*([0-9]+(?:,[0-9]{3})*(?:\\.[0-9]{1,3})?)${ends}|${starts}([0-9]+(?:,[0-9]{3})*(?:\\.[0-9]{1,3})?)\\s*(${words})(?![\\p{L}\\p{N}])`,
        "giu",
      ),
      // What is left beside a currency once those are gone is an amount that cannot be read.
      rest = `(?<![\\p{L}\\p{N}])(?:${codes})\\.?\\s*[0-9]|[0-9]\\s*(?:${words})(?![\\p{L}\\p{N}])`,
      matches = [...payment.matchAll(pattern)],
      unread =
        new RegExp(rest, "iu").test(payment.replace(pattern, "|")) ||
        matches.some((match) => mayBeAnother(payment, match));
    const amounts = matches.map((match) => ({
      // One side of the alternation always matched.
      currency: currencyOf(must(match[1] || match[4], "currency"), defaultCurrency),
      value: must(match[2] || match[3], "amount").replaceAll(",", ""),
    }));
    let amount = "",
      currency = amounts[0]?.currency || defaultCurrency;
    const warnings: string[] = [];
    if (amounts.length === 1 && !unread) {
      try {
        const fils = toFils(must(amounts[0], "amount").value);
        if (fils > 0) amount = String(fils / 1000);
      } catch {
        warnings.push("Check the amount precision.");
      }
    } else
      warnings.push(
        amounts.length
          ? "Several amounts were found; enter the payment amount."
          : "No explicit currency amount was found; enter it before saving.",
      );
    const iso = text.match(/\b\d{4}-\d{2}-\d{2}\b/);
    let date = iso?.[0] || today;
    if (iso && !isCivilDate(date)) {
      date = "";
      warnings.push("The written date is invalid.");
    }
    if (!iso) {
      if (/\byesterday\b|أمس/i.test(text)) {
        const d = new Date(`${today}T12:00:00Z`);
        d.setUTCDate(d.getUTCDate() - 1);
        date = d.toISOString().slice(0, 10);
      } else if (/\b\d{1,2}[/.]\d{1,2}[/.]\d{2,4}\b/.test(text)) {
        date = "";
        warnings.push("Check the written date and enter it explicitly.");
      } else warnings.push("Date defaults to today; check it.");
    }
    const income =
        /\b(received|credited|salary|refund|income)\b|استلمت|راتب|إيداع/i.test(
          payment,
        ),
      expense =
        /\b(spent|paid|debited|purchase|expense|bought)\b|دفعت|شراء|خصم/i.test(
          payment,
        );
    const type = income && !expense ? "income" : "expense";
    if (income && expense)
      warnings.push(
        "Both income and expense wording appear; choose the direction.",
      );
    const merchant = payment
      .match(
        new RegExp(
          `\\b(?:at|from|to)\\s+(.+?)(?=\\s+(?:on|using|with|for|card)\\b|\\s(?:${codes})\\.?\\s?[0-9]|\\s[0-9]{1,9}(?:,[0-9]{3}){0,3}(?:\\.[0-9]{1,3})?\\s?(?:${words})(?![\\p{L}\\p{N}])|[.;]|$)`,
          "iu",
        ),
      )?.[1]
      ?.trim();
    const name =
      (
        merchant ||
        payment
          .replace(pattern, "")
          .replace(
            /\b(?:spent|paid|received|debited|credited|purchase|income|expense|today|yesterday|on)\b/gi,
            "",
          )
          .replace(/\b\d{4}-\d{2}-\d{2}\b/g, "")
      )
        .replace(/^[\s.,:;،؛-]+|[\s.,:;،؛-]+$/g, "")
        .slice(0, 80) || say("Review captured transaction");
    const category =
      type === "income"
        ? "Income"
        : /coffee|restaurant|lunch|dinner|food|grocer|supermarket|cafe|مطعم|قهوة/i.test(
              payment,
            )
          ? "Food & drink"
          : /taxi|uber|fuel|petrol|parking|بترول/i.test(payment)
            ? "Transport"
            : /rent|internet|electric|water|subscription|bill|إيجار/i.test(
                  payment,
                )
              ? "Utilities"
              : "Shopping";
    return {
      draft: {
        name,
        type,
        amount,
        date,
        currency,
        category,
        note: "",
        captureFingerprint: fingerprint(`${text.toLowerCase()}|${date}`),
      },
      warnings,
      source: original,
    };
  });
}
export function captureURL(url: string) {
  let value: URL;
  try {
    value = new URL(url);
  } catch {
    return null;
  }
  if (
    value.protocol !== "com.wacns.financialadvisor:" ||
    value.hostname !== "capture" ||
    !["", "/"].includes(value.pathname)
  )
    return null;
  const text = value.searchParams.get("text");
  if (text && text.length <= 20000) return { text };
  const amount = value.searchParams.get("amount"),
    currency = value.searchParams.get("currency") || "BHD",
    name = value.searchParams.get("name") || say("Captured expense"),
    type = value.searchParams.get("type") || "expense";
  if (
    !amount ||
    !isCurrencyCode(currency) ||
    !isOneOf(["expense", "income"], type)
  )
    return null;
  try {
    if (toFils(amount) <= 0) return null;
  } catch {
    return null;
  }
  return {
    draft: {
      name: name.slice(0, 80),
      type,
      amount,
      currency,
      date: bahrainDate(),
      category: type === "income" ? "Income" : "Shopping",
    },
  };
}
