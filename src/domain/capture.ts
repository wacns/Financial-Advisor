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
const months =
  "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?";
/** The currency someone means by a word. In Bahrain a riyal is most often the Saudi one. */
export function currencyOf(word: string, usual: string): string {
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
      matches = [...payment.matchAll(pattern)],
      // A wrong amount is worse than none, so in doubt the person is asked. New rules may only add
      // doubt: every list of numbers that "cannot be the amount" has let a card or a flat through.
      written = `[0-9]{1,4}[-/:][0-9]|[0-9]{1,2}\\.[0-9]{1,2}\\.[0-9]|[0-9]{1,2}\\s*(?:${months})(?!\\p{L})`,
      after = `\\s*(?:${words})[\\s.:]*-?(?!${written})`,
      // What is left beside a currency once those are gone is an amount that cannot be read.
      rest = `(?<![\\p{L}\\p{N}])(?:${codes})\\.?\\s*[0-9]|[0-9]\\s*(?:${words})(?![\\p{L}\\p{N}])`,
      doubtful = [
        // In "card 4321 BHD 5" and "12.30 BHD 4" nobody can tell which one was paid. Only a date or a
        // time after an amount is clear, and so is "2.500 BHD 10 points".
        `(?<![0-9.,])(?:[0-9]+|[0-3]?[0-9]\\.[0-5][0-9])${after}[0-9]|[0-9]${after}[0-9][0-9,]*\\.[0-9]`,
        // The end of a date or a time: "12/2026 BHD".
        `[0-9][-/:][0-9]+(?:,[0-9]{3})*(?:\\.[0-9]+)?\\s*(?:${words})(?![\\p{L}\\p{N}])`,
        "[0-9]\\s*(?:fils|فلس)",
      ],
      inDoubt =
        new RegExp(rest, "iu").test(payment.replace(pattern, "|")) ||
        new RegExp(doubtful.join("|"), "iu").test(payment) ||
        matches.some(
          ({ 1: code, 2: next, 3: number, index }) =>
            // "1 250 BHD 4321": the number that cannot be read stands in front of the currency.
            (code &&
              /[0-9]\s*$/.test(payment.slice(Math.max(0, index - 3), index)) &&
              !/[0-9]\.[0-9]{1,2}\.[0-9]{2,4}\s*$/.test(payment.slice(Math.max(0, index - 14), index))) ||
            // Banks write amounts down to the fils, so beside one the 4321 of "account 4321 BHD" is none.
            (/^[0-9,]+$/.test(next ?? number ?? "") &&
              /(?<![0-9.,])[0-9][0-9,]*\.[0-9]{3}(?![0-9.])/.test(payment)),
        );
    const amounts = matches.map((match) => ({
      // One side of the alternation always matched.
      currency: currencyOf(must(match[1] || match[4], "currency"), defaultCurrency),
      value: must(match[2] || match[3], "amount").replaceAll(",", ""),
    }));
    let amount = "",
      currency = amounts[0]?.currency || defaultCurrency;
    const warnings: string[] = [];
    if (amounts.length === 1 && !inDoubt) {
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
        .replace(/\s+/g, " ")
        .replace(/^[\s.,:;،؛-]+|(?<![\s.,:;،؛-])[\s.,:;،؛-]+$/g, "")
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
