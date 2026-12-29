import { accountAppearance, accountIcons } from "./organizing.ts";
import type { AppearanceInput } from "./organizing.ts";
import { termDetails } from "./accounts.ts";
import type { TermInput } from "./accounts.ts";
import { saveRecurring } from "../planning.ts";
import {
  clone,
  normalizeWorkspace,
  validateWorkspace,
  amount,
  text,
  date,
  exchangeRate,
  currencyCodes,
  isCurrencyCode,
} from "./model.ts";
import {
  budgetMatches,
  cycleBudgetIn,
  cycleRange,
  fitWeeks,
  splitWeeks,
  validateCycleBudgets,
} from "./cycles.ts";
import {
  saveTransaction,
  deleteTransaction,
  earnedPoints,
  nameFromCategory,
  templateRecord,
} from "./ledger.ts";
import type { TransactionInput } from "./ledger.ts";
import { settlePayments } from "./milestones.ts";
import { bahrainDate, formatDate, formatMoney, toFils, typedNumber } from "../locale.ts";
import {
  categoryName,
  say,
  storedCategory,
  typedList,
  unmarked,
} from "../sentences.ts";
import { categories } from "../finance.ts";
import { checkedLater, isOneOf, matches, must } from "../guards.ts";
const isSalaryMonth = matches(/^\d{4}-(0[1-9]|1[0-2])$/);
import type {
  CurrencyCode,
  CycleBudget,
  CycleBudgetEntry,
  Warranty,
  Workspace,
} from "./types.ts";
/** Every record and rule that names a category. */
const categorized = (s: Workspace): { category?: string }[] => [
  ...(s.transactions || []),
  ...(s.recurring || []),
  ...(s.budgets || []),
  ...(s.subscriptions || []),
  ...(s.installments || []),
  ...(s.warranties || []),
  ...(s.templates || []).map((t) => t.record),
];
/** The categories to choose from. One that was renamed or deleted is back while a record names it. */
export function categoryPaths(s: Workspace): string[] {
  const hidden = new Set(s.settings?.hiddenCategories || []),
    used = categorized(s)
      .map((row) => row.category)
      .filter((path): path is string => typeof path === "string" && !!path.trim());
  return [
    ...new Set([
      ...[...categories, ...(s.settings?.categories || [])].filter((path) => !hidden.has(path)),
      ...used,
    ]),
  ];
}
const categoryList = (s: Workspace, value: unknown): string[] =>
  Array.isArray(value)
    ? value
    : typedList(value, categoryPaths(s)).map((name) => storedCategory(name, categoryPaths(s)));
/** Whether records, schedules, plans or templates need this account. */
export const accountInUse = (s: Workspace, id: string | null | undefined): boolean =>
  [...s.transactions, ...s.recurring, ...s.templates.map((t) => t.record)].some(
    (t) => t.accountId === id || t.toAccountId === id,
  ) || [...s.subscriptions, ...s.installments].some((p) => p.accountId === id);
const positive = (value: unknown) => amount(value, true);
const isBlank = (value: unknown) => value == null || String(value).trim() === "";
/** A cash or card part of a budget. */
function budgetPart(value: unknown): number {
  const result = isBlank(value) ? 0 : amount(value);
  if (result < 0) throw Error("Budget amounts cannot be negative.");
  return result;
}
/** The days of a cycle that has no budget yet; one that has is refused by the name of its budget. */
function freeCycle(s: Workspace, key: string) {
  const taken = cycleBudgetIn(s, key),
    day = (value: string) =>
      formatDate(value, { day: "numeric", month: "short", year: "numeric" });
  if (taken)
    throw Error(
      say(
        "{name} already covers {from} to {to}. Choose another month, or edit that budget instead.",
        { name: taken.name, from: day(taken.from), to: day(taken.to) },
      ),
    );
  return cycleRange(s, key);
}
/** Fields the settings and management forms submit; each command kind reads its own subset. */
export type FeatureInput = TransactionInput &
  TermInput &
  AppearanceInput &
  Partial<Record<CurrencyCode, unknown>> & {
    [week: `week${number}`]: unknown;
    hour?: unknown;
    interest?: unknown;
    apr?: unknown;
    limit?: unknown;
    cardLimit?: unknown;
    cash?: unknown;
    card?: unknown;
    cost?: unknown;
    last4?: unknown;
    frequency?: unknown;
    expenses?: unknown;
    salary?: unknown;
    advice?: unknown;
    enabled?: unknown;
    loanId?: unknown;
    transactionId?: unknown;
    balance?: unknown;
    target?: unknown;
    saved?: unknown;
    lender?: unknown;
    nextDue?: unknown;
    base?: unknown;
    language?: unknown;
    theme?: unknown;
    cycleStartDay?: unknown;
    motion?: unknown;
    parent?: unknown;
    parentId?: unknown;
    categoryMode?: unknown;
    include?: unknown;
    exclude?: unknown;
    key?: unknown;
    salaryMonth?: unknown;
    purchased?: unknown;
    expires?: unknown;
    brand?: unknown;
    serial?: unknown;
    retailer?: unknown;
    notes?: unknown;
    receipt?: unknown;
  };
export function featureCommand(
  input: unknown,
  kind: string,
  data: FeatureInput,
  id?: string | null,
  uuid: () => string = () => crypto.randomUUID(),
): Workspace | null {
  const s = normalizeWorkspace(input),
    row = <T extends { id: string }>(rows: T[]): T => {
      const r = rows.find((r) => r.id === id);
      if (!r) throw Error("This record no longer exists.");
      return r;
    };
  if (kind === "reminderPreferences") {
    const hour = Number(data.hour);
    const frequency = data.frequency;
    if (
      !Number.isInteger(hour) ||
      hour < 0 ||
      hour > 23 ||
      !isOneOf(["daily", "weekly"], frequency)
    )
      throw Error("Choose a reminder hour (0–23) and frequency.");
    s.settings.reminders = {
      hour,
      frequency,
      expenses: data.expenses === "yes",
      salary: data.salary === "yes",
      advice: data.advice === "yes",
    };
  } else if (kind === "widgetPreferences")
    s.settings.widgetsEnabled = data.enabled === "yes";
  else if (kind === "loanInstallment") {
    const loan = s.accounts.find((a) => a.id === data.loanId),
      source = s.accounts.find((a) => a.id === data.accountId);
    if (
      !loan ||
      loan.type !== "Loan" ||
      !source ||
      source.id === loan.id ||
      source.currency !== loan.currency
    )
      throw Error("Choose a loan and payment account in the same currency.");
    const existing = s.recurring.find(
        (r) => r.loanInstallment && r.toAccountId === loan.id,
      ),
      principal = positive(data.amount),
      interest = amount(data.interest || 0);
    if (interest < 0) throw Error("Interest cannot be negative.");
    const r = saveRecurring(
      s,
      {
        ...data,
        name: unmarked(say("{name} installment", { name: loan.name })),
        type: "transfer",
        frequency: "monthly",
        category: "Debts & loans",
        toAccountId: loan.id,
        received: principal,
        amount: principal,
      },
      existing?.id || uuid(),
    );
    r.loanInstallment = true;
    r.interest = interest;
    r.paused = false;
    delete r.repaid;
    loan.installment = principal;
  } else if (kind === "editTransaction")
    saveTransaction(
      s,
      typeof data.name === "string" && !data.name.trim()
        ? { ...data, name: nameFromCategory(data.category) }
        : data,
      id,
      uuid,
    );
  else if (kind === "deleteTransaction") deleteTransaction(s, id);
  else if (kind === "template") {
    const source = s.transactions.find((t) => t.id === data.transactionId);
    if (!source) throw Error("Choose an existing transaction.");
    s.templates.push({
      id: uuid(),
      name: text(data.name),
      record: templateRecord(source),
    });
  } else if (kind === "editTemplate") {
    const template = row(s.templates),
      { record } = template;
    template.name = text(data.name);
    // Not of a transfer: between two currencies its amount belongs to the one that arrives.
    if (record.type === "income" || record.type === "expense") {
      const { rewardPoints, ...rest } = record;
      template.record = {
        ...rest,
        // Points that were worked out are worked out again. Ones that were typed stay.
        ...(rewardPoints === earnedPoints(s, record) ? {} : { rewardPoints }),
        amount: amount(data.amount),
      };
    }
  } else if (kind === "deleteTemplate")
    s.templates = s.templates.filter((t) => t.id !== id);
  else if (kind === "reconcile") {
    const a = row(s.accounts),
      target = amount(data.balance),
      difference = (toFils(target) - toFils(a.balance)) / 1000;
    if (difference)
      saveTransaction(
        s,
        {
          accountId: a.id,
          type: "adjustment",
          amount: difference,
          name: "Balance reconciliation",
          category: "Adjustment",
          date: data.date || bahrainDate(),
        },
        undefined,
        uuid,
      );
  } else if (kind === "editAccount") {
    const a = row(s.accounts),
      installmentBefore = a.installment,
      // Left out, the balance stays as it is by now.
      target = data.balance === undefined ? a.balance : amount(data.balance);
    if (
      data.currency !== a.currency &&
      [...s.transactions, ...s.recurring].some(
        (t) => t.accountId === id || t.toAccountId === id,
      )
    )
      throw Error("An account with transactions cannot change currency.");
    Object.assign(a, {
      ...termDetails({ ...data, balance: target }),
      ...accountAppearance(data),
      name: text(data.name),
      type: data.type,
      currency: data.currency,
      apr: amount(data.apr || 0),
      limit: amount(data.limit || 0),
      cost: amount(data.cost || 0),
      last4: String(data.last4 || ""),
    });
    if (
      (a.apr ?? 0) < 0 ||
      (a.limit ?? 0) < 0 ||
      (a.cost ?? 0) < 0 ||
      (a.startDate && a.maturity && a.maturity < a.startDate)
    )
      throw Error("Check the account term dates and non-negative amounts.");
    for (const r of s.recurring.filter(
      (r) => r.loanInstallment && r.toAccountId === a.id,
    )) {
      const installment = a.installment;
      if (a.type !== "Loan" || !(installment !== undefined && installment > 0))
        throw Error(
          "A linked installment requires a loan with a positive installment.",
        );
      // A schedule that was given another amount keeps it, unless the installment is changed here.
      if (installment === installmentBefore) continue;
      r.amount = installment;
      r.received = installment;
    }
    // A balance correction is an explicit adjustment rather than a hidden edit.
    if (target !== a.balance)
      saveTransaction(
        s,
        {
          accountId: id,
          type: "adjustment",
          amount: (toFils(target) - toFils(a.balance)) / 1000,
          name: "Opening balance correction",
          category: "Adjustment",
          date: bahrainDate(),
        },
        undefined,
        uuid,
      );
  } else if (kind === "deleteAccount") {
    if (accountInUse(s, id))
      throw Error(
        "An account linked to records or schedules cannot be deleted.",
      );
    s.accounts = s.accounts.filter((a) => a.id !== id);
    if (s.settings.defaultAccountId === id) s.settings.defaultAccountId = "";
  } else if (kind === "editGoal")
    Object.assign(row(s.goals), {
      name: text(data.name),
      target: positive(data.target),
      saved: amount(data.saved),
    });
  else if (kind === "deleteGoal") s.goals = s.goals.filter((r) => r.id !== id);
  else if (kind === "deleteBudget")
    s.budgets = s.budgets.filter((r) => r.id !== id);
  else if (kind === "deleteSchedule")
    s.recurring = s.recurring.filter((r) => r.id !== id);
  else if (kind === "editDebt") {
    const debt = row(s.debts),
      nextDue = date(data.nextDue);
    // The same date keeps its anchor: 28 February can stand for the last day of every month.
    if (nextDue !== debt.nextDue) debt.anchorDay = Number(nextDue.slice(8));
    Object.assign(debt, {
      name: text(data.name),
      lender: String(data.lender || ""),
      installment: positive(data.installment),
      nextDue,
    });
  } else if (kind === "deleteDebt") {
    if (s.transactions.some((t) => t.debtId === id))
      throw Error(
        "Keep debts with payment history; mark them settled through repayments instead.",
      );
    s.debts = s.debts.filter((r) => r.id !== id);
  } else if (kind === "preferences") {
    const { base, language, theme } = data;
    if (
      !isCurrencyCode(base) ||
      !isOneOf(["en", "ar"], language) ||
      !isOneOf(["light", "dark", "system"], theme)
    )
      throw Error("Choose supported preferences.");
    const day = typedNumber(data.cycleStartDay);
    if (!Number.isInteger(day) || day < 1 || day > 31)
      throw Error("Cycle day must be 1–31.");
    Object.assign(s.settings, {
      base,
      language,
      theme,
      cycleStartDay: day,
      motion: data.motion !== "no",
    });
  } else if (kind === "rates") {
    settlePayments(s);
    delete s.settings.ratesAsOf;
    delete s.settings.ratesSource;
    for (const code of currencyCodes)
      s.settings.rates[code] = code === "BHD" ? 1 : exchangeRate(data[code]);
  } else if (kind === "category") {
    const typed = text(data.name),
      name = data.parent ? typed : storedCategory(typed, categoryPaths(s));
    if (name.includes(" / "))
      throw Error("Enter the name without / separators.");
    const path = data.parent ? `${data.parent} / ${name}` : name;
    if (
      categoryPaths(s).some(
        (c) => c.toLowerCase() === path.toLowerCase() && c !== id,
      )
    )
      throw Error("This category already exists.");
    if (id) {
      if (id === "Other") throw Error("Other is the reserved fallback.");
      const replace = (value: string) =>
        value === id
          ? path
          : value?.startsWith(`${id} / `)
            ? path + value.slice(id.length)
            : value;
      s.settings.categories = [...new Set(categoryPaths(s).map(replace))];
      s.settings.hiddenCategories = [
        ...(s.settings.hiddenCategories || []),
        id,
      ];
      for (const key of [
        "transactions",
        "recurring",
        "budgets",
        "subscriptions",
        "installments",
      ] as const)
        for (const r of s[key]) r.category = replace(r.category);
      for (const item of s.warranties) if (item.category) item.category = replace(item.category);
      for (const style of s.settings.categoryStyles || [])
        style.path = replace(style.path);
      for (const t of s.templates)
        t.record.category = replace(t.record.category);
      for (const b of s.cycleBudgets)
        for (const c of [b, ...b.children])
          for (const key of ["include", "exclude"] as const)
            c[key] = c[key].map(replace);
    } else s.settings.categories.push(path);
    s.settings.hiddenCategories = (s.settings.hiddenCategories || []).filter(
      (c) => c !== path,
    );
    // Without a color, and with the first icon, a category looks the way it does by itself.
    const chosen = !!data.color || (!!data.icon && data.icon !== accountIcons[0]);
    if (chosen || data.color === "") {
      const { color, icon } = accountAppearance(data);
      s.settings.categoryStyles = [
        ...(s.settings.categoryStyles || []).filter((style) => style.path !== path),
        ...(chosen ? [{ path, color, icon }] : []),
      ];
    }
  } else if (kind === "deleteCategory") {
    const used =
      categorized(s).some((r) => r.category === id || r.category?.startsWith(`${id} / `)) ||
      s.cycleBudgets.some((b) =>
        [b, ...b.children].some((c) =>
          [...c.include, ...c.exclude].some(
            (p) => p === id || p.startsWith(`${id} / `),
          ),
        ),
      );
    if (
      id === "Other" ||
      used ||
      categoryPaths(s).some((c) => c.startsWith(`${id} / `))
    )
      throw Error(
        "Only unused categories without subcategories can be deleted.",
      );
    s.settings.categories = s.settings.categories.filter((c) => c !== id);
    s.settings.categoryStyles = (s.settings.categoryStyles || []).filter(
      (style) => style.path !== id,
    );
    s.settings.hiddenCategories = [...(s.settings.hiddenCategories || []), id];
  } else if (kind === "cycleBudget" || kind === "subBudget") {
    const parent =
      kind === "subBudget"
        ? s.cycleBudgets.find((b) => b.id === data.parentId)
        : null;
    if (kind === "subBudget" && !parent)
      throw Error("Choose a main cycle budget.");
    // Without a parent, the record being edited is a main cycle budget.
    const main = parent ? undefined : s.cycleBudgets.find((c) => c.id === id);
    const existing: CycleBudgetEntry | undefined = parent
      ? parent.children.find((c) => c.id === id)
      : main;
    const called = text(data.name),
      limit = positive(data.limit),
      typed = [1, 2, 3, 4].map((week) => data[`week${week}`]),
      blank = typed.every(isBlank),
      weeks = splitWeeks(limit).map((even, i) =>
        isBlank(typed[i]) ? even : amount(typed[i]),
      );
    const { cardLimit: before, ...kept } = existing ?? {},
      // A form without the field leaves the card part as it is; an emptied field removes it.
      cardLimit =
        data.cardLimit === undefined
          ? before
          : isBlank(data.cardLimit)
            ? undefined
            : budgetPart(data.cardLimit);
    if (
      data.cardLimit !== undefined &&
      cardLimit !== undefined &&
      cardLimit > limit
    )
      throw Error("The credit card part cannot be more than the total limit.");
    const record = checkedLater<CycleBudgetEntry>({
      ...kept,
      ...(parent && cardLimit !== undefined ? { cardLimit } : {}),
      id: id || uuid(),
      name: called,
      limit,
      weeks,
      categoryMode: data.categoryMode || "all",
      include: categoryList(s, data.include),
      exclude: categoryList(s, data.exclude),
    });
    if (parent) {
      parent.children = parent.children.filter((c) => c.id !== record.id);
      parent.children.push(record);
      fitWeeks(parent, blank ? record : undefined);
    } else {
      // The month of a saved budget stays, whatever a form still sends.
      const key = main?.key ?? String(data.key);
      const budget = checkedLater<CycleBudget>(
        Object.assign(record, {
          key,
          day: main?.day || s.settings.cycleStartDay,
          currency: main?.currency || data.currency || s.settings.base,
          ...(main
            ? { from: main.from, until: main.until, to: main.to }
            : freeCycle(s, key)),
          children: main?.children || [],
        }),
      );
      s.cycleBudgets = s.cycleBudgets.filter((c) => c.id !== budget.id);
      s.cycleBudgets.push(budget);
      fitWeeks(budget, blank ? budget : undefined);
    }
    validateCycleBudgets(s);
  } else if (kind === "personalBudget") {
    // One person's own money: a sub-budget for a category with their name.
    const parent = s.cycleBudgets.find((b) => b.id === data.parentId);
    if (!parent) throw Error("Choose a main cycle budget.");
    const name = storedCategory(text(data.name), categoryPaths(s));
    if (name.includes(" / "))
      throw Error("Enter the name without / separators.");
    // The sub-budget form lists categories with commas between them.
    if (/[,،]/.test(name)) throw Error("Enter the name without commas.");
    const path =
        categoryPaths(s).find((c) => c.toLowerCase() === name.toLowerCase()) ??
        name,
      holder = parent.children.find((c) => budgetMatches(c, path));
    if (holder)
      throw Error(
        say("{name} already covers {category}. Edit that sub-budget instead.", {
          name: holder.name,
          category: categoryName(path),
        }),
      );
    const cash = toFils(budgetPart(data.cash)),
      card = toFils(budgetPart(data.card)),
      free =
        toFils(parent.limit) -
        parent.children.reduce((sum, c) => sum + toFils(c.limit), 0);
    if (!(cash + card > 0))
      throw Error("Enter a cash amount, a card amount or both.");
    if (cash + card > free)
      throw Error(
        say(
          "Only {amount} of this budget is free. Raise its total limit first, under Edit cycle budget.",
          { amount: formatMoney(Math.max(0, free) / 1000, parent.currency) },
        ),
      );
    if (!categoryPaths(s).includes(path)) {
      s.settings.categories.push(path);
      s.settings.hiddenCategories = (s.settings.hiddenCategories || []).filter(
        (c) => c !== path,
      );
    }
    if (!budgetMatches(parent, path) && parent.categoryMode === "selected")
      parent.include.push(path);
    if (!budgetMatches(parent, path))
      throw Error(
        say(
          "This budget leaves out {category}. Remove it from the excluded categories first.",
          { category: categoryName(path) },
        ),
      );
    return featureCommand(
      s,
      "subBudget",
      {
        parentId: parent.id,
        name: text(data.name),
        limit: (cash + card) / 1000,
        cardLimit: card / 1000,
        categoryMode: "selected",
        include: [path],
        exclude: [],
      },
      undefined,
      uuid,
    );
  } else if (kind === "copyCycle") {
    const original = row(s.cycleBudgets),
      copy = clone(original),
      key = String(data.key);
    Object.assign(copy, {
      id: uuid(),
      key,
      day: s.settings.cycleStartDay,
      ...freeCycle(s, key),
    });
    copy.children = copy.children.map((c) => ({ ...c, id: uuid() }));
    s.cycleBudgets.push(copy);
    validateCycleBudgets(s);
  } else if (kind === "deleteCycle")
    s.cycleBudgets = s.cycleBudgets.filter((b) => b.id !== id);
  else if (kind === "deleteSubBudget") {
    const b = s.cycleBudgets.find((b) => b.id === data.parentId);
    if (!b) throw Error("Budget not found.");
    b.children = b.children.filter((c) => c.id !== id);
  } else if (kind === "salaryLink") {
    const t = row(s.transactions);
    if (t.type !== "income")
      throw Error("Only recorded income can be assigned to a salary month.");
    const salaryMonth = data.salaryMonth;
    if (!isSalaryMonth(salaryMonth))
      throw Error("Choose a valid salary month.");
    t.salaryMonth = salaryMonth;
  } else if (kind === "warranty") {
    const purchased = date(data.purchased),
      expires = date(data.expires);
    if (expires <= purchased)
      throw Error("Expiry must be after the purchase date.");
    const record = checkedLater<Warranty>({
      id: id || uuid(),
      name: text(data.name),
      category: String(data.category || "Other"),
      brand: String(data.brand || ""),
      serial: String(data.serial || ""),
      retailer: String(data.retailer || ""),
      purchased,
      expires,
      notes: String(data.notes || "").slice(0, 1000),
      receipt: data.receipt || "",
    });
    if (
      record.receipt &&
      !/^data:image\/(png|jpeg|webp);base64,/.test(record.receipt)
    )
      throw Error("Choose a receipt image.");
    s.warranties = s.warranties.filter((r) => r.id !== record.id);
    s.warranties.push(record);
  } else if (kind === "deleteWarranty")
    s.warranties = s.warranties.filter((r) => r.id !== id);
  else return null;
  validateWorkspace(s);
  return s;
}
