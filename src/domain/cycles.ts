import { bahrainDate, isCivilDate, toFils } from "../locale.ts";
import { convert, recordValue, currencyCodes, text } from "./model.ts";
import { commitmentStats } from "./commitments.ts";
import type { CommitmentStats } from "./commitments.ts";
import { repaymentDue, scheduledAmount } from "./schedules.ts";
import { say } from "../sentences.ts";
import type {
  CycleBudget,
  CycleBudgetEntry,
  Debt,
  Installment,
  Recurring,
  Settings,
  Subscription,
  Workspace,
} from "./types.ts";
export function shiftPeriod(month: string, n: number): string {
  const d = new Date(`${month}-01T12:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 7);
}
export const addDays = (value: string, n: number): string =>
  new Date(Date.parse(`${value}T12:00:00Z`) + n * 86400000)
    .toISOString()
    .slice(0, 10);
export function cycleRange(
  state: { settings?: Partial<Pick<Settings, "cycleStartDay">> },
  key: string,
) {
  if (!isCivilDate(`${key}-01`)) throw Error("Choose a valid month.");
  const day = Number(state.settings?.cycleStartDay || 1);
  function anchored(period: string) {
    const last = new Date(`${shiftPeriod(period, 1)}-01T12:00:00Z`);
    last.setUTCDate(0);
    return `${period}-${String(Math.min(day, last.getUTCDate())).padStart(2, "0")}`;
  }
  const from = anchored(day === 1 ? key : shiftPeriod(key, -1)),
    until = anchored(day === 1 ? shiftPeriod(key, 1) : key);
  return { from, until, to: addDays(until, -1) };
}
export function cycleKey(
  state: { settings?: Partial<Pick<Settings, "cycleStartDay">> },
  today: string = bahrainDate(),
): string {
  const key = today.slice(0, 7);
  return today >= cycleRange(state, key).until ? shiftPeriod(key, 1) : key;
}
/** The budget whose days a cycle would share. */
export function cycleBudgetIn(
  s: Pick<Workspace, "cycleBudgets" | "settings">,
  key: string,
): CycleBudget | undefined {
  const { from, until } = cycleRange(s, key);
  return s.cycleBudgets.find((b) => b.from < until && b.until > from);
}
/** The first cycle from the current one that has no budget yet. */
export function freeCycleKey(
  s: Pick<Workspace, "cycleBudgets" | "settings">,
  today: string = bahrainDate(),
): string {
  let key = cycleKey(s, today);
  while (cycleBudgetIn(s, key)) key = shiftPeriod(key, 1);
  return key;
}
export const matchesPath = (path: string, rule: string): boolean =>
  path === rule || path.startsWith(`${rule} / `);
export function budgetMatches(
  b: Partial<Pick<CycleBudgetEntry, "categoryMode" | "include" | "exclude">>,
  category: string,
): boolean {
  let selected = b.categoryMode !== "selected",
    depth = -1;
  for (const rule of b.include || [])
    if (matchesPath(category, rule) && rule.length > depth) {
      selected = true;
      depth = rule.length;
    }
  for (const rule of b.exclude || [])
    if (matchesPath(category, rule) && rule.length >= depth) {
      selected = false;
      depth = rule.length;
    }
  return selected;
}
/** An even split over four weeks. One to three odd fils go to the weeks with the most room. */
export function splitWeeks(
  value: unknown,
  room: readonly number[] = [],
): number[] {
  const total = toFils(value),
    q = Math.floor(total / 4),
    r = total % 4,
    order = [0, 1, 2, 3].sort(
      (a, b) => (room[b] ?? 0) - (room[a] ?? 0) || a - b,
    );
  return Array.from(
    { length: 4 },
    (_, i) => (q + (order.indexOf(i) < r ? 1 : 0)) / 1000,
  );
}
/**
 * As even a split as the weeks allow, in fils: no week below its least or above its most.
 * What fits in no week stays out of the weeks.
 */
function spreadWeeks(
  total: number,
  least: readonly number[],
  most: readonly number[],
): number[] {
  const at = (level: number) =>
      least.map((low, i) => Math.max(low, Math.min(level, most[i] ?? 0))),
    sum = (weeks: number[]) => weeks.reduce((all, n) => all + n, 0);
  let low = 0,
    high = total;
  while (low < high) {
    const level = Math.ceil((low + high) / 2);
    if (sum(at(level)) <= total) low = level;
    else high = level - 1;
  }
  const weeks = at(low);
  let left = total - sum(weeks);
  for (const i of [0, 1, 2, 3].sort(
    (a, b) => (most[b] ?? 0) - (most[a] ?? 0) || a - b,
  ))
    if (left > 0 && weeks[i] === low && low < (most[i] ?? 0)) {
      weeks[i] = low + 1;
      left--;
    }
  return weeks;
}
/** Whether the weeks are an even split of the whole limit, which nobody has to type. */
export function evenWeeks(b: Pick<CycleBudgetEntry, "limit" | "weeks">): boolean {
  const fils = b.weeks.map(toFils);
  return (
    fils.reduce((sum, n) => sum + n, 0) === toFils(b.limit) &&
    Math.max(...fils) - Math.min(...fils) <= 1
  );
}
/**
 * Fits the weeks nobody typed after a budget or one of its sub-budgets changes, so parts that add
 * up to a budget also fit its weeks. `blank` is the record saved with all its weeks empty.
 * Sub-budgets with an even split keep it; only their odd fils move.
 */
export function fitWeeks(b: CycleBudget, blank?: CycleBudgetEntry): void {
  const main = blank === b,
    room = main ? [0, 0, 0, 0] : b.weeks.map(toFils),
    take = (c: CycleBudgetEntry) =>
      c.weeks.forEach((n, i) => (room[i] = (room[i] ?? 0) - toFils(n)));
  const others = b.children.filter((c) => c !== blank);
  others.filter((c) => !evenWeeks(c)).forEach(take);
  for (const c of others.filter(evenWeeks)) {
    c.weeks = splitWeeks(c.limit, room);
    take(c);
  }
  if (!blank) return;
  const total = toFils(blank.limit);
  blank.weeks = (
    main
      ? spreadWeeks(total, room.map((n) => -n), [total, total, total, total])
      : spreadWeeks(total, [0, 0, 0, 0], room.map((n) => Math.max(0, n)))
  ).map((n) => n / 1000);
}
export function budgetStats(
  s: Workspace,
  b: CycleBudget,
  child: CycleBudgetEntry = b,
  today: string = bahrainDate(),
) {
  const rows = s.transactions.filter(
    (t) =>
      t.type === "expense" &&
      t.date >= b.from &&
      t.date < b.until &&
      t.date <= today &&
      budgetMatches(b, t.category) &&
      budgetMatches(child, t.category),
  );
  const spent =
    rows.reduce((sum, t) => sum + toFils(recordValue(s, t, b.currency)), 0) /
    1000;
  const totalDays = Math.round(
      (Date.parse(b.until) - Date.parse(b.from)) / 86400000,
    ),
    elapsed = Math.max(
      0,
      Math.min(
        totalDays,
        Math.round((Date.parse(today) - Date.parse(b.from)) / 86400000) + 1,
      ),
    );
  return {
    rows,
    spent,
    remaining: (toFils(child.limit) - toFils(spent)) / 1000,
    percent: (spent / child.limit) * 100,
    daily:
      Math.floor(
        Math.max(0, toFils(child.limit) - toFils(spent)) /
          Math.max(1, totalDays - elapsed + 1),
      ) / 1000,
    forecast: elapsed
      ? Math.round((spent / elapsed) * totalDays * 1000) / 1000
      : 0,
    weeks: (child.weeks || splitWeeks(child.limit)).map((limit, i) => {
      const from = addDays(b.from, i * 7),
        until = i === 3 ? b.until : addDays(b.from, (i + 1) * 7);
      return {
        from,
        until,
        limit,
        spent:
          rows
            .filter((t) => t.date >= from && t.date < until)
            .reduce(
              (sum, t) => sum + toFils(recordValue(s, t, b.currency)),
              0,
            ) / 1000,
      };
    }),
  };
}
/**
 * A sub-budget's spending by how it was paid: credit card accounts, and everything else as cash.
 * A divided sub-budget also has the limit of each part and what is left of it.
 */
export function budgetParts(
  s: Workspace,
  b: CycleBudget,
  child: CycleBudgetEntry,
  today: string = bahrainDate(),
) {
  const cards = new Set(
      s.accounts.filter((a) => a.type === "Credit card").map((a) => a.id),
    ),
    { rows } = budgetStats(s, b, child, today),
    total = toFils(child.limit),
    // An older version of the app can lower the total without knowing about the card part.
    cardLimit =
      child.cardLimit === undefined
        ? null
        : Math.min(toFils(child.cardLimit), total);
  const part = (limit: number | null, card: boolean) => {
    const spent = rows
      .filter((t) => cards.has(t.accountId) === card)
      .reduce((sum, t) => sum + toFils(recordValue(s, t, b.currency)), 0);
    return {
      limit: limit === null ? null : limit / 1000,
      spent: spent / 1000,
      remaining: limit === null ? null : (limit - spent) / 1000,
    };
  };
  return {
    cash: part(cardLimit === null ? null : total - cardLimit, false),
    card: part(cardLimit, true),
  };
}
export function validateCycleBudgets(s: Workspace): Workspace {
  const keys = new Set<string>();
  for (const b of s.cycleBudgets || []) {
    if (!currencyCodes.includes(b.currency) || !isCivilDate(`${b.key}-01`))
      throw Error("Invalid budget currency or month.");
    if (!Number.isInteger(b.day) || b.day < 1 || b.day > 31)
      throw Error("Invalid stored cycle day.");
    const expected = cycleRange({ settings: { cycleStartDay: b.day } }, b.key);
    if (
      b.from !== expected.from ||
      b.until !== expected.until ||
      b.to !== expected.to
    )
      throw Error("Budget dates must match the stored cycle day.");
    if (keys.has(b.key)) throw Error("A budget already exists for this cycle.");
    keys.add(b.key);
    if (!isCivilDate(b.from) || !isCivilDate(b.until) || b.until <= b.from)
      throw Error("Invalid budget cycle dates.");
    for (const other of s.cycleBudgets)
      if (other.id !== b.id && b.from < other.until && b.until > other.from)
        throw Error("Budget cycles cannot overlap.");
    if (
      !Array.isArray(b.children) ||
      b.children.length > 100 ||
      new Set(b.children.map((c) => c.id)).size !== b.children.length
    )
      throw Error("Invalid sub-budgets.");
    const all = [b, ...b.children];
    for (const e of all) {
      text(e.name);
      if (
        !Array.isArray(e.weeks) ||
        !Array.isArray(e.include) ||
        !Array.isArray(e.exclude) ||
        [...e.include, ...e.exclude].some(
          (p) => typeof p !== "string" || !p || p.length > 500,
        ) ||
        !["all", "selected"].includes(e.categoryMode)
      )
        throw Error("Invalid category rules.");
      if (
        !(e.limit > 0) ||
        e.weeks.length !== 4 ||
        e.weeks.some((n) => n < 0) ||
        e.weeks.reduce((a, n) => a + toFils(n), 0) > toFils(e.limit)
      )
        throw Error("Four weekly allocations must not exceed the budget.");
      if (
        e.cardLimit !== undefined &&
        !(Number.isFinite(e.cardLimit) && toFils(e.cardLimit) >= 0)
      )
        throw Error("Invalid credit card part of a budget.");
      if (e.categoryMode === "selected" && !e.include.length)
        throw Error("Select at least one category.");
    }
    if (
      b.children.reduce((sum, c) => sum + toFils(c.limit), 0) > toFils(b.limit)
    )
      throw Error("Sub-budgets exceed the main budget.");
    for (let i = 0; i < 4; i++)
      if (
        b.children.reduce((sum, c) => sum + toFils(c.weeks[i]), 0) >
        toFils(b.weeks[i])
      )
        throw Error("Sub-budget weekly allocations exceed the main week.");
    const paths = new Set([
      "__future__",
      ...s.transactions.map((t) => t.category),
      ...s.settings.categories,
      ...all.flatMap((e) => [...e.include, ...e.exclude]),
    ]);
    for (const path of paths)
      if (
        budgetMatches(b, path) &&
        b.children.filter((c) => budgetMatches(c, path)).length > 1
      )
        throw Error(
          "Sub-budget categories overlap. Exclude shared categories first.",
        );
  }
  return s;
}
/** The budgets of past cycles, without those whose spending went with a new start. */
export const finishedCycles = (s: Workspace, today: string = bahrainDate()): CycleBudget[] =>
  s.cycleBudgets.filter((b) => b.until <= today && b.from >= (s.settings.freshStart?.since ?? ""));
export function accumulatedSavings(s: Workspace, today: string = bahrainDate()) {
  return finishedCycles(s, today).map((b) => ({
    key: b.key,
    name: b.name,
    amount: convert(s, budgetStats(s, b, b, today).remaining, b.currency),
  }));
}
/** A regular payment and what it comes to in a month, in the reporting currency. */
export type ForecastRow =
  | (Recurring & { value: number })
  | ((Subscription | Installment) & { type: "expense"; value: number })
  | (Debt & { type: "expense"; frequency: "monthly"; value: number });
export function recurringForecast(s: Workspace) {
  const factors: Record<string, number> = {
    daily: 365 / 12,
    weekly: 52 / 12,
    monthly: 1,
    yearly: 1 / 12,
  };
  const rows: ForecastRow[] = s.recurring
    .filter((r) => !r.paused && scheduledAmount(s, r) > 0)
    .map((r) => ({
      ...r,
      value:
        Math.round(
          (recordValue(s, { ...r, amount: scheduledAmount(s, r) }) +
            convert(
              s,
              r.loanInstallment ? r.interest || 0 : 0,
              r.currency || "BHD",
            )) *
            (factors[r.frequency] || 0) *
            1000,
        ) / 1000,
    }));
  const addPlan = (plan: Subscription | Installment, stats: CommitmentStats) => {
    if (plan.status === "active" && !stats.complete)
      rows.push({
        ...plan,
        type: "expense",
        value: convert(s, stats.monthly, plan.currency),
      });
  };
  for (const plan of s.subscriptions || [])
    addPlan(plan, commitmentStats(s, plan, "subscription"));
  for (const plan of s.installments || [])
    addPlan(plan, commitmentStats(s, plan, "installment"));
  // Money that someone else owes is not a commitment. A loan account has a schedule above.
  for (const debt of s.debts)
    if (debt.balance > 0 && debt.direction !== "lent")
      rows.push({
        ...debt,
        type: "expense",
        frequency: "monthly",
        value: convert(s, repaymentDue(debt), debt.currency || "BHD"),
      });
  const income = rows
      .filter((r) => r.type === "income")
      .reduce((sum, r) => sum + r.value, 0),
    expenses = rows
      .filter((r) => r.type !== "income")
      .reduce((sum, r) => sum + r.value, 0);
  return {
    rows,
    income: Math.round(income * 1000) / 1000,
    expenses: Math.round(expenses * 1000) / 1000,
    remaining: Math.round((income - expenses) * 1000) / 1000,
    percent: income ? (expenses / income) * 100 : 0,
  };
}

export function budgetHistory(
  s: Workspace,
  b: CycleBudget,
  today: string = bahrainDate(),
) {
  return Array.from({ length: 6 }, (_, i) => {
    const key = shiftPeriod(b.key, i - 6),
      range = cycleRange({ settings: { cycleStartDay: b.day || 1 } }, key),
      spent =
        s.transactions
          .filter(
            (t) =>
              t.type === "expense" &&
              t.date >= range.from &&
              t.date < range.until &&
              t.date <= today &&
              budgetMatches(b, t.category),
          )
          .reduce((n, t) => n + toFils(recordValue(s, t, b.currency)), 0) /
        1000;
    return { key, ...range, spent };
  });
}
