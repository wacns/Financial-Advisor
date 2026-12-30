import type { CurrencyCode } from "../domain/types.ts";
/** What each currency is called. The compiler asks for a name when one is added. */
export const currencyNames: Record<CurrencyCode, string> = {
  BHD: "Bahraini dinar",
  USD: "US dollar",
  EUR: "Euro",
  GBP: "British pound",
  SAR: "Saudi riyal",
  AED: "UAE dirham",
  KWD: "Kuwaiti dinar",
  OMR: "Omani rial",
  QAR: "Qatari riyal",
  INR: "Indian rupee",
};
