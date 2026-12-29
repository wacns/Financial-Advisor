import { toFils } from "../locale.ts";
import { isOneOf } from "../guards.ts";
import { amount, normalizeWorkspace, text, validateWorkspace } from "./model.ts";
import type { PlanLine, PlanLineKind, PlanMonth, Workspace } from "./types.ts";
// A plan is a forecast. Nothing here reads or writes accounts or transactions, and every sum
// is made in whole fils before it is turned back into BHD.
export const planKinds: PlanLineKind[] = ["income", "deduction", "card", "cash"];
/** The longest range the screen adds up at once: ten years. */
export const maxPlanMonths = 120;
/**
 * YYYY-MM in this century. A browser's month field reports years such as 0002 while someone is
 * still typing 2026, and those must not count as a chosen month.
 */
export const isPlanMonth = (value: unknown): value is string =>
  typeof value === "string" && /^20\d{2}-(0[1-9]|1[0-2])$/.test(value);
function planMonth(value: unknown): string {
  if (!isPlanMonth(value)) throw Error("Choose a valid plan month.");
  return value;
}
const isBlank = (value: unknown) => value == null || String(value).trim() === "";
function planAmount(value: unknown): number {
  const result = amount(isBlank(value) ? "" : value);
  if (result < 0) throw Error("Planned amounts cannot be negative.");
  return result;
}
export function shiftMonth(month: string, by: number): string {
  const index = Number(month.slice(0, 4)) * 12 + Number(month.slice(5)) - 1 + by;
  return `${String(Math.floor(index / 12)).padStart(4, "0")}-${String((index % 12) + 1).padStart(2, "0")}`;
}
/** Every month from one to the other, in order, whichever is given first. */
export function planMonths(from: string, to: string): string[] {
  const [first, last] =
    planMonth(from) <= planMonth(to) ? [from, to] : [to, from];
  const months: string[] = [];
  for (let month = first; month <= last; month = shiftMonth(month, 1)) {
    if (months.length === maxPlanMonths)
      throw Error("Choose a range of 120 months or less.");
    months.push(month);
  }
  return months;
}
type PlanState = Pick<Workspace, "planLines" | "planMonths" | "settings">;
type PlanSchedule = Pick<PlanLine, "amounts" | "overrides" | "until">;
/** The first month with a planned amount. */
export const planLineStart = (line: Pick<PlanLine, "amounts">): string =>
  line.amounts.reduce(
    (first, row) => (!first || row.from < first ? row.from : first),
    "",
  );
/** The plan's first month: the saved one, or the earliest planned amount until one is saved. */
export const planStart = (s: PlanState): string | undefined =>
  s.settings.plan?.startMonth ??
  s.planLines.map(planLineStart).sort()[0];
export const planPeople = (s: PlanState): number => s.settings.plan?.people ?? 1;
function lineFils(line: PlanSchedule, month: string): number {
  if (line.until && month > line.until) return 0;
  let current: PlanLine["amounts"][number] | undefined;
  for (const row of line.amounts)
    if (row.from <= month && (!current || row.from > current.from)) current = row;
  if (!current) return 0;
  const once = line.overrides.find((row) => row.month === month);
  return toFils((once ?? current).amount);
}
export const planLineAmount = (line: PlanSchedule, month: string): number =>
  lineFils(line, month) / 1000;
const kindFils = (s: PlanState, kind: PlanLineKind, month: string) =>
  s.planLines
    .filter((line) => line.kind === kind)
    .reduce((sum, line) => sum + lineFils(line, month), 0);
const record = (s: PlanState, month: string) =>
  s.planMonths.find((row) => row.month === month);
/** Last month's card charges, or null when the plan has no month before this one. */
function expectedFils(s: PlanState, month: string): number | null {
  const start = planStart(s);
  return start === undefined || month <= start
    ? null
    : kindFils(s, "card", shiftMonth(month, -1));
}
function extraFils(s: PlanState, month: string): number | null {
  const actual = record(s, month)?.actualBill,
    expected = expectedFils(s, month);
  return actual === undefined || expected === null
    ? null
    : toFils(actual) - expected;
}
// Math.round can give -0, which would be shown as a negative amount.
const roundFils = (value: number) => Math.round(value) || 0;
function typicalExtraFils(s: PlanState): number {
  const extras = s.planMonths
    .map((row) => extraFils(s, row.month))
    .filter((value) => value !== null);
  return extras.length
    ? Math.max(0, roundFils(extras.reduce((a, b) => a + b, 0) / extras.length))
    : 0;
}
/** The average amount recorded card bills came in above plan, never below zero. */
export const typicalCardExtra = (s: PlanState): number =>
  typicalExtraFils(s) / 1000;
const bhd = (fils: number | null) => (fils === null ? null : fils / 1000);
function monthFils(s: PlanState, month: string, typicalExtra: number) {
  const saved = record(s, month),
    actual = saved?.actualBill === undefined ? null : toFils(saved.actualBill),
    expected = expectedFils(s, month),
    bill = actual ?? expected ?? 0;
  const cash = s.planLines
    .filter((line) => line.kind === "cash")
    .map((line) => ({
      fils: lineFils(line, month),
      paid: !!saved?.paidLineIds.includes(line.id),
    }));
  const netIncome =
      kindFils(s, "income", month) - kindFils(s, "deduction", month),
    goingOut = bill + cash.reduce((sum, row) => sum + row.fils, 0),
    leftOver = netIncome - goingOut;
  return {
    month,
    netIncome,
    cardCharges: kindFils(s, "card", month),
    expected,
    actual,
    extra: extraFils(s, month),
    bill,
    billPaid: !!saved?.billPaid,
    goingOut,
    leftOver,
    leftOverIfOver: actual === null ? leftOver - typicalExtra : leftOver,
    stillToPay:
      (saved?.billPaid ? 0 : bill) +
      cash.reduce((sum, row) => sum + (row.paid ? 0 : row.fils), 0),
  };
}
/** The figures for each month from one to the other, and for all of them together, in BHD. */
export function planFigures(s: PlanState, from: string, to: string = from) {
  const typicalExtra = typicalExtraFils(s),
    rows = planMonths(from, to).map((month) => monthFils(s, month, typicalExtra));
  const sum = (
    key:
      | "netIncome"
      | "cardCharges"
      | "goingOut"
      | "leftOver"
      | "leftOverIfOver"
      | "stillToPay",
  ) => rows.reduce((total, row) => total + row[key], 0);
  return {
    months: rows.map((row) => ({
      month: row.month,
      netIncome: row.netIncome / 1000,
      cardCharges: row.cardCharges / 1000,
      /** null when there is no earlier month to work it out from. */
      expectedBill: bhd(row.expected),
      /** null until the statement is entered; 0 is a real bill. */
      actualBill: bhd(row.actual),
      extra: bhd(row.extra),
      bill: row.bill / 1000,
      billPaid: row.billPaid,
      goingOut: row.goingOut / 1000,
      leftOver: row.leftOver / 1000,
      leftOverIfOver: row.leftOverIfOver / 1000,
      stillToPay: row.stillToPay / 1000,
    })),
    total: {
      netIncome: sum("netIncome") / 1000,
      cardCharges: sum("cardCharges") / 1000,
      goingOut: sum("goingOut") / 1000,
      leftOver: sum("leftOver") / 1000,
      each: roundFils(sum("leftOver") / planPeople(s)) / 1000,
      leftOverIfOver: sum("leftOverIfOver") / 1000,
      stillToPay: sum("stillToPay") / 1000,
    },
  };
}
export type PlanFigures = ReturnType<typeof planFigures>;
/** What one line adds up to over some months, and how many of its payments are marked paid. */
export function planLineTotals(s: PlanState, line: PlanLine, months: string[]) {
  const due = months.filter((month) => lineFils(line, month) > 0);
  return {
    amount: due.reduce((sum, month) => sum + lineFils(line, month), 0) / 1000,
    due: due.length,
    paid: due.filter((month) => record(s, month)?.paidLineIds.includes(line.id))
      .length,
  };
}
const fail: (message: string) => never = (message) => {
  throw Error(message);
};
const isAmount = (value: unknown) =>
  typeof value === "number" && toFils(value) >= 0;
/** At most one row for each month, each with a real month and an amount that is not negative. */
const isSchedule = (rows: { month: unknown; amount: unknown }[]) =>
  rows.length <= 1200 &&
  new Set(rows.map((row) => row.month)).size === rows.length &&
  rows.every((row) => isPlanMonth(row.month) && isAmount(row.amount));
export function validatePlan(s: Workspace): void {
  const plan = s.settings.plan;
  if (
    plan !== undefined &&
    (!plan ||
      !isPlanMonth(plan.startMonth) ||
      !Number.isInteger(plan.people) ||
      plan.people < 1 ||
      plan.people > 20)
  )
    fail("Choose a valid start month and 1–20 people.");
  for (const line of s.planLines) {
    text(line.name);
    text(line.category, "Category", 500);
    if (!isOneOf(planKinds, line.kind)) fail("Choose a valid kind of planned line.");
    if (
      !Array.isArray(line.amounts) ||
      !line.amounts.length ||
      !isSchedule(
        line.amounts.map((row) => ({ month: row?.from, amount: row?.amount })),
      ) ||
      !Array.isArray(line.overrides) ||
      !isSchedule(
        line.overrides.map((row) => ({ month: row?.month, amount: row?.amount })),
      )
    )
      fail("Planned lines need one valid amount for each month.");
    if (
      line.until !== undefined &&
      (!isPlanMonth(line.until) || line.until < planLineStart(line))
    )
      fail("A planned line cannot end before its first month.");
    if (
      line.note !== undefined &&
      (typeof line.note !== "string" || line.note.length > 500)
    )
      fail("Invalid planned line note.");
  }
  const cash = new Set(
      s.planLines.filter((line) => line.kind === "cash").map((line) => line.id),
    ),
    seen = new Set<string>();
  for (const row of s.planMonths) {
    if (!isPlanMonth(row.month) || seen.has(row.month))
      fail("Invalid or duplicate plan month.");
    seen.add(row.month);
    if (row.actualBill !== undefined && !isAmount(row.actualBill))
      fail("Card bills cannot be negative.");
    if (typeof row.billPaid !== "boolean") fail("Invalid card bill status.");
    if (
      !Array.isArray(row.paidLineIds) ||
      new Set(row.paidLineIds).size !== row.paidLineIds.length ||
      row.paidLineIds.some((id) => !cash.has(id))
    )
      fail("Paid marks must belong to existing cash lines.");
  }
}
/** Fields the plan forms submit; each command kind reads its own subset. */
export type PlanInput = {
  name?: unknown;
  category?: unknown;
  kind?: unknown;
  note?: unknown;
  amount?: unknown;
  /** The month a command applies to, YYYY-MM. */
  month?: unknown;
  /** "onward" from this month, "once" for this month only, or "regular" to undo "once". */
  scope?: unknown;
  until?: unknown;
  actualBill?: unknown;
  paid?: unknown;
  startMonth?: unknown;
  people?: unknown;
};
export function planCommand(
  input: unknown,
  kind: string,
  data: PlanInput,
  id: string | null | undefined,
  uuid: () => string,
): Workspace | null {
  const supported = [
    "planLine",
    "deletePlanLine",
    "planAmount",
    "endPlanLine",
    "planBill",
    "planPaid",
    "planSettings",
  ];
  if (!supported.includes(kind)) return null;
  const s = normalizeWorkspace(input);
  const line = (): PlanLine =>
    s.planLines.find((row) => row.id === id) ??
    fail("This planned line no longer exists.");
  const unmark = (lineId: string) => {
    for (const row of s.planMonths)
      row.paidLineIds = row.paidLineIds.filter((paid) => paid !== lineId);
  };
  const forMonth = (): PlanMonth => {
    const month = planMonth(data.month);
    let row = s.planMonths.find((saved) => saved.month === month);
    if (!row) {
      row = { id: uuid(), month, billPaid: false, paidLineIds: [] };
      s.planMonths.push(row);
    }
    return row;
  };
  if (kind === "planLine") {
    const lineKind = data.kind;
    if (!isOneOf(planKinds, lineKind))
      throw Error("Choose a valid kind of planned line.");
    const details = {
        name: text(data.name),
        category: text(data.category, "Category", 500),
        kind: lineKind,
      },
      note = String(data.note ?? "").trim();
    if (note.length > 500) throw Error("Notes can have up to 500 characters.");
    if (id) {
      const saved = Object.assign(line(), details);
      if (note) saved.note = note;
      else delete saved.note;
      // Only cash lines are paid one by one; the card bill covers the rest.
      if (lineKind !== "cash") unmark(saved.id);
    } else
      s.planLines.push({
        id: uuid(),
        ...details,
        amounts: [
          { from: planMonth(data.month), amount: planAmount(data.amount) },
        ],
        overrides: [],
        ...(isBlank(data.until) ? {} : { until: planMonth(data.until) }),
        ...(note ? { note } : {}),
      });
  } else if (kind === "deletePlanLine") {
    const removed = line();
    s.planLines = s.planLines.filter((row) => row !== removed);
    unmark(removed.id);
  } else if (kind === "planAmount") {
    const saved = line(),
      month = planMonth(data.month),
      scope = data.scope;
    if (!isOneOf(["onward", "once", "regular"], scope))
      throw Error("Choose which months this amount applies to.");
    if (saved.until && month > saved.until)
      throw Error("This line has ended by that month. Change its last month first.");
    // An amount from this month on also replaces a one-off amount for the month itself.
    const overrides = saved.overrides.filter((row) => row.month !== month);
    if (scope === "onward")
      saved.amounts = [
        ...saved.amounts.filter((row) => row.from !== month),
        { from: month, amount: planAmount(data.amount) },
      ].sort((a, b) => a.from.localeCompare(b.from));
    else if (month < planLineStart(saved))
      throw Error("This line starts after that month.");
    else if (scope === "once")
      overrides.push({ month, amount: planAmount(data.amount) });
    saved.overrides = overrides.sort((a, b) => a.month.localeCompare(b.month));
  } else if (kind === "endPlanLine") {
    const saved = line();
    if (isBlank(data.until)) delete saved.until;
    else saved.until = planMonth(data.until);
  } else if (kind === "planBill") {
    const row = forMonth();
    if (isBlank(data.actualBill)) delete row.actualBill;
    else row.actualBill = planAmount(data.actualBill);
  } else if (kind === "planPaid") {
    const row = forMonth(),
      paid = data.paid === true;
    if (!id) row.billPaid = paid;
    else {
      const saved = line();
      if (saved.kind !== "cash")
        throw Error("Only cash lines and the card bill can be marked paid.");
      row.paidLineIds = [
        ...row.paidLineIds.filter((lineId) => lineId !== saved.id),
        ...(paid ? [saved.id] : []),
      ];
    }
  } else
    s.settings.plan = {
      startMonth: planMonth(data.startMonth),
      people: isBlank(data.people) ? 1 : toFils(data.people) / 1000,
    };
  // A month with nothing recorded is the same as no month at all.
  s.planMonths = s.planMonths.filter(
    (row) =>
      row.actualBill !== undefined || row.billPaid || row.paidLineIds.length,
  );
  return validateWorkspace(s);
}
