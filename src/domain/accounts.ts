import { amount, date } from "./model.ts";
export type TermInput = {
  tenure?: unknown;
  startDate?: unknown;
  maturity?: unknown;
  installment?: unknown;
  loanOriginal?: unknown;
  type?: unknown;
  balance?: unknown;
};
/** With `before`, the terms the account had: a new date of maturity then counts for more than they do. */
export function termDetails(data: TermInput, before?: TermInput) {
  const startDate = date(data.startDate, true),
    given = Number(data.tenure || 0);
  let maturity = date(data.maturity, true);
  const dated =
      maturity &&
      before?.maturity &&
      maturity !== before.maturity &&
      startDate === before.startDate &&
      given === Number(before.tenure || 0),
    tenure = dated ? 0 : given;
  if (!Number.isInteger(tenure) || tenure < 0 || tenure > 1200)
    throw Error("Tenure must be 1–1200 whole months, or blank.");
  if (tenure) {
    if (!startDate) throw Error("Enter a start date to calculate maturity.");
    const d = new Date(`${startDate}T12:00:00Z`),
      day = d.getUTCDate();
    d.setUTCDate(1);
    d.setUTCMonth(d.getUTCMonth() + tenure);
    const last = new Date(
      Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0),
    ).getUTCDate();
    d.setUTCDate(Math.min(day, last));
    maturity = d.toISOString().slice(0, 10);
  }
  if (startDate && maturity && maturity <= startDate)
    throw Error("Maturity must be after the start date.");
  return {
    tenure,
    startDate,
    maturity,
    installment: amount(data.installment || 0),
    loanOriginal: amount(data.loanOriginal || 0),
  };
}
