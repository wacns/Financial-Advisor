import { field, must } from "./guards.ts";
import type { Settings } from "./domain/types.ts";
export const REGION = "BH";
export const CURRENCY = "BHD";
export const TIME_ZONE = "Asia/Bahrain";
export const LOCALE = "en-BH";
export const DEMO_STORAGE_KEY = "northline-bh-demo-v1";
/** Where the device keeps the language used last, for the screens before a workspace has loaded. */
export const LANGUAGE_STORAGE_KEY = "financial-advisor-language-v1";
export const savedLanguage = (value: unknown): Settings["language"] =>
  value === "ar" ? "ar" : "en";

// A formatter is slow to build, and a long list needs the same few for every row.
const dateFormats = new Map<string, Intl.DateTimeFormat>(),
  moneyFormats = new Map<string, Intl.NumberFormat>();
function dateFormat(
  locale: string,
  options: Intl.DateTimeFormatOptions,
): Intl.DateTimeFormat {
  const key = `${locale} ${JSON.stringify(options)}`,
    known = dateFormats.get(key);
  if (known) return known;
  const format = new Intl.DateTimeFormat(locale, {
    timeZone: TIME_ZONE,
    ...options,
  });
  dateFormats.set(key, format);
  return format;
}

export function bahrainDate(date: Date = new Date()): string {
  const parts = dateFormat("en-GB", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    must(
      parts.find((part) => part.type === type),
      `${type} date part`,
    ).value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function formatDate(
  date: string,
  options?: Intl.DateTimeFormatOptions,
): string {
  const locale = displayLocale === "ar-BH" ? "ar-BH" : "en-GB";
  if (!options && displayDateFormat) {
    const parts = dateFormat(locale, {
      calendar: "gregory",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date(`${date}T12:00:00+03:00`));
    const order: Intl.DateTimeFormatPartTypes[] =
      displayDateFormat === "ymd"
        ? ["year", "month", "day"]
        : displayDateFormat === "mdy"
          ? ["month", "day", "year"]
          : ["day", "month", "year"];
    return order
      .map((key) => parts.find((p) => p.type === key)?.value)
      .join(" / ");
  }
  options ||= { day: "2-digit", month: "short" };
  // Stored transaction dates are civil dates, not UTC timestamps.
  return dateFormat(locale, { calendar: "gregory", ...options }).format(
    new Date(`${date}T12:00:00+03:00`),
  );
}

let displayCurrency: string = CURRENCY,
  displayLocale: string = LOCALE,
  displayDateFormat: string = "";
export function setDisplayPreferences(
  settings: Partial<Pick<Settings, "base" | "dateFormat" | "language">> = {},
): void {
  displayCurrency = settings.base || CURRENCY;
  displayDateFormat = settings.dateFormat || "";
  displayLocale = settings.language === "ar" ? "ar-BH" : LOCALE;
}
/** The language on screen, "ar" or "en". */
export const displayLanguage = () => (displayLocale === "ar-BH" ? "ar" : "en");
export function formatMoney(
  amount: number,
  currency: string = displayCurrency,
): string {
  const key = `${displayLocale} ${currency}`;
  let format = moneyFormats.get(key);
  if (!format) {
    format = new Intl.NumberFormat(displayLocale, {
      style: "currency",
      currency,
      currencyDisplay: "code",
      minimumFractionDigits: 3,
      maximumFractionDigits: 3,
    });
    moneyFormats.set(key, format);
  }
  // A rounded −0.0001 is nothing, and a hyphen is too short beside digits.
  return format.format(Math.round(amount * 1000) / 1000 || 0).replace("-", "−");
}

/** Number(), also reading Arabic and Persian digits and the Arabic decimal mark. */
export const typedNumber = (value: unknown): number =>
  Number(
    typeof value === "string"
      ? value
          .trim()
          .replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 1632))
          .replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 1776))
          .replace("٫", ".")
      : value,
  );
export function toFils(value: unknown): number {
  const amount = typedNumber(value);
  const fils = Math.round(amount * 1000);
  if (
    !Number.isFinite(amount) ||
    Math.abs(amount) > 1e12 ||
    Math.abs(amount * 1000 - fils) > 0.0001
  ) {
    throw Error("Enter an amount with no more than three decimal places.");
  }
  return fils;
}

export function requireBahrainWorkspace<T>(state: T): T {
  // A missing workspace used to fail reading .currency; it still fails, with a clear message.
  if (field(must(state, "workspace"), "currency") !== CURRENCY) {
    throw Error(
      "This workspace uses another currency. Its records have been preserved; currency conversion is required before opening it in FinancialAdvisor.",
    );
  }
  return state;
}

export function isCivilDate(value: unknown): value is string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value))) return false;
  const parsed = new Date(`${value}T12:00:00Z`);
  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
}
