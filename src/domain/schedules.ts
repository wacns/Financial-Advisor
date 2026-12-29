import { isCivilDate } from "../locale.ts";
import type { Frequency } from "./types.ts";
export const frequencies: Record<Frequency, string> = {
  daily: "Daily",
  weekly: "Weekly",
  monthly: "Monthly",
  yearly: "Yearly",
};
/** For a repeat that skips some, such as "Every 3 months". */
export const everyFew = {
  daily: "Every {count} days",
  weekly: "Every {count} weeks",
  monthly: "Every {count} months",
  yearly: "Every {count} years",
} as const;
export function nextOccurrence(
  date: string,
  frequency: string,
  anchorDay: number = Number(date.slice(8)),
  anchorMonth: number = Number(date.slice(5, 7)),
): string {
  if (!isCivilDate(date)) throw Error("Choose a valid date.");
  if (!Object.hasOwn(frequencies, frequency))
    throw Error("Choose a repeat frequency.");
  // A valid civil date always has three parts; NaN defaults match the old undefined arithmetic.
  const [year = NaN, month = NaN, day = NaN] = date.split("-").map(Number);
  if (frequency === "weekly" || frequency === "daily") {
    const next = new Date(`${date}T12:00:00Z`);
    next.setUTCDate(day + (frequency === "daily" ? 1 : 7));
    return next.toISOString().slice(0, 10);
  }
  const target = new Date(
    Date.UTC(
      year + (frequency === "yearly" ? 1 : 0),
      frequency === "yearly" ? anchorMonth - 1 : month,
      1,
      12,
    ),
  );
  const days = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0),
  ).getUTCDate();
  target.setUTCDate(Math.min(anchorDay, days));
  return target.toISOString().slice(0, 10);
}
