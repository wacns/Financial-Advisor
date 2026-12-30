import { addDays, cycleRange, shiftPeriod, validateCycleBudgets } from "../../src/domain/cycles.ts";
import { normalizeWorkspace, validateWorkspace } from "../../src/domain/model.ts";
import { validateProjects } from "../../src/domain/projects.ts";
import type { StoredWorkspace, Workspace } from "../../src/domain/types.ts";
import { blankState, demoState } from "../../src/finance.ts";
import { bahrainDate } from "../../src/locale.ts";
import { must } from "../../src/guards.ts";

const image =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

/** The demo with at least one record of every kind, so that every part of every page shows. */
export function fullWorkspace(): Workspace {
  const demo = demoState(),
    today = bahrainDate(),
    month = today.slice(0, 7),
    last = shiftPeriod(month, -1),
    day = (n: number) => addDays(today, n),
    rules = { include: [], exclude: [], categoryMode: "all" as const },
    plan = {
      accountId: "current",
      currency: "BHD" as const,
      category: "Utilities",
      interval: 1,
      payeeId: "landlord",
      provider: "Provider",
      note: "A note",
    };
  const cycle = (key: string) => ({
    ...rules,
    ...cycleRange({ settings: { cycleStartDay: 1 } }, key),
    id: `cycle-${key}`,
    name: "Monthly cycle",
    key,
    currency: "BHD" as const,
    day: 1,
    limit: 900,
    weeks: [225, 225, 225, 225],
    children: [
      {
        ...rules,
        id: `sub-${key}`,
        name: "Eating",
        limit: 200,
        weeks: [50, 50, 50, 50],
        include: ["Food & drink"],
        exclude: ["Food & drink / Snacks"],
        categoryMode: "selected" as const,
      },
      // One person's money, divided between cash and the credit card.
      {
        ...rules,
        id: `personal-${key}`,
        name: "Sam",
        limit: 60,
        cardLimit: 20,
        weeks: [15, 15, 15, 15],
        include: ["Shopping"],
        categoryMode: "selected" as const,
      },
    ],
  });
  const stored: StoredWorkspace = {
    ...demo,
    accounts: [
      ...(demo.accounts ?? []),
      {
        id: "loan",
        name: "Car loan",
        type: "Loan",
        balance: -3000,
        apr: 5.5,
        installment: 200,
        loanOriginal: 5000,
        startDate: day(-300),
        maturity: day(400),
        includeInTotal: false,
      },
      {
        id: "deposit",
        name: "One-year deposit",
        type: "Fixed deposit",
        balance: 2000,
        apr: 4,
        startDate: day(-100),
        maturity: day(265),
      },
      { id: "card", name: "Travel card", type: "Credit card", balance: -250, limit: 1000, rewardRate: 1.5 },
      { id: "fund", name: "Index fund", type: "Investment", balance: 1000, cost: 900 },
      { id: "dollars", name: "Dollar account", type: "Money lent", balance: 300, currency: "USD" },
    ],
    transactions: [
      ...(demo.transactions ?? []),
      {
        id: "move",
        name: "Moved to savings",
        category: "Transfer",
        amount: 100,
        date: today,
        type: "transfer",
        accountId: "current",
        toAccountId: "savings",
      },
      {
        id: "correction",
        name: "Correction",
        category: "Adjustment",
        amount: 5,
        date: today,
        type: "adjustment",
        accountId: "cash",
      },
      {
        id: "pinned",
        name: "Hotel",
        category: "Food & drink / Snacks",
        amount: 60,
        date: today,
        type: "expense",
        accountId: "card",
        payeeId: "landlord",
        labels: ["Trip"],
        location: "Manama",
        pinned: true,
        rewardPoints: 90,
        note: "A note",
        time: "10:30",
      },
      {
        id: "bonus",
        name: "Bonus",
        category: "Income",
        amount: 100,
        date: today,
        type: "income",
        accountId: "current",
        salaryMonth: month,
      },
      {
        id: "paid-debt",
        name: "Car repayment",
        category: "Debts & loans",
        amount: 150,
        principal: 120,
        date: today,
        type: "expense",
        accountId: "current",
        debtId: "car-finance",
      },
      {
        id: "paid-work",
        name: "Paint",
        category: "Home",
        amount: 40,
        date: today,
        type: "expense",
        accountId: "current",
        projectId: "home-refresh",
        contractId: "painter",
        milestoneId: "first-coat",
      },
      {
        id: "paid-plan",
        name: "Films",
        category: "Entertainment",
        amount: 4,
        date: day(-31),
        type: "expense",
        accountId: "current",
        commitmentId: "films",
        commitmentType: "subscription",
        commitmentOccurrence: 0,
      },
    ],
    budgets: [
      ...(demo.budgets ?? []),
      { id: "home", category: "Home", limit: 400 },
      { id: "health", category: "Health", limit: 20 },
      { id: "fun", category: "Entertainment", limit: 500, period: "Yearly" },
    ],
    recurring: [
      ...(demo.recurring ?? []).map((row, i) => ({ ...row, nextDue: day(i * 5 - 5) })),
      {
        id: "pay-plan",
        name: "Second job",
        type: "income",
        category: "Income",
        amount: 200,
        accountId: "current",
        frequency: "weekly",
        nextDue: day(3),
        anchorDay: 1,
        isSalary: true,
      },
      {
        id: "move-plan",
        name: "Save each month",
        type: "transfer",
        category: "Transfer",
        amount: 50,
        accountId: "current",
        toAccountId: "savings",
        frequency: "yearly",
        nextDue: day(4),
        anchorDay: 1,
        paused: true,
      },
      {
        id: "daily-plan",
        name: "Bus",
        type: "expense",
        category: "Transport",
        amount: 1,
        accountId: "cash",
        frequency: "daily",
        nextDue: today,
        anchorDay: 1,
      },
    ],
    debts: [
      ...(demo.debts ?? []).map((row) => ({ ...row, nextDue: day(-2) })),
      {
        id: "lent",
        name: "Lent to a friend",
        direction: "lent",
        originalBalance: 100,
        balance: 0,
        installment: 10,
        nextDue: today,
      },
      {
        id: "small",
        name: "Small debt",
        originalBalance: 100,
        balance: 50,
        installment: 10,
        nextDue: day(6),
      },
    ],
    projects: [
      ...(demo.projects ?? []).map((project) => ({
        ...project,
        reserve: 50,
        startDate: day(-60),
        targetDate: day(60),
        categories: [{ id: "paint", name: "Painting", budget: 500 }],
        contracts: [
          {
            id: "painter",
            name: "Painting contract",
            vendor: "Painter",
            categoryId: "paint",
            notes: "A note",
            original: 300,
            startDate: day(-50),
            variations: [{ id: "ceiling", name: "Ceiling", amount: 20, date: today }],
          },
        ],
        milestones: [
          { id: "first-coat", name: "First coat", contractId: "painter", amount: 40, due: day(-5) },
          { id: "second", name: "Second coat", contractId: "painter", amount: 50, due: day(5), complete: true, kind: "Advance" },
          { id: "third", name: "Third coat", contractId: "painter", amount: 50, due: day(6), kind: "Retention" },
          { id: "late", name: "Late coat", contractId: "painter", amount: 50, due: day(-1) },
        ],
        documents: [{ id: "scan", name: "Contract scan", file: image, contractId: "painter" }],
      })),
      { id: "done", name: "Finished project", budget: 10, archived: true },
    ],
    warranties: [
      {
        id: "laptop",
        name: "Laptop",
        category: "Home",
        brand: "Brand",
        serial: "12345",
        retailer: "Shop",
        notes: "A note",
        purchased: day(-100),
        expires: day(300),
        receipt: image,
      },
      { id: "phone", name: "Phone", category: "Other", purchased: day(-100), expires: day(10) },
      { id: "watch", name: "Watch", category: "Other", purchased: day(-100), expires: day(-10) },
    ],
    cycleBudgets: [cycle(last), cycle(month)],
    templates: [
      {
        id: "rent",
        name: "Rent template",
        record: {
          name: "Rent",
          category: "Home",
          amount: 350,
          type: "expense",
          accountId: "current",
          labels: ["Trip"],
        },
      },
    ],
    payees: [
      { id: "landlord", name: "Landlord", role: "payee", note: "A note" },
      { id: "employer", name: "Employer", role: "payer" },
      { id: "friend", name: "Friend", role: "both" },
    ],
    tags: [{ id: "work", name: "Work", color: "#214b39" }],
    subscriptions: [
      {
        ...plan,
        id: "films",
        name: "Films",
        status: "active",
        amount: 4,
        frequency: "monthly",
        firstDue: day(-31),
        trialEnds: day(20),
        payments: [
          { id: "p0", index: 0, date: day(-31), due: day(-31), amount: 4, method: "transaction", transactionId: "paid-plan" },
        ],
      },
      { ...plan, id: "music", name: "Music", status: "active", amount: 3, frequency: "monthly", interval: 3, firstDue: day(-3), payments: [], provider: "" },
      { ...plan, id: "news", name: "News", status: "paused", amount: 2, frequency: "yearly", firstDue: day(3), payments: [] },
      { ...plan, id: "games", name: "Games", status: "cancelled", amount: 2, frequency: "weekly", firstDue: day(3), payments: [] },
    ],
    installments: [
      {
        ...plan,
        id: "sofa",
        name: "Sofa",
        status: "active",
        total: 300,
        count: 15,
        frequency: "monthly",
        firstDue: day(-31),
        payments: [{ id: "i0", index: 0, date: day(-31), due: day(-31), amount: 20, method: "manual" }],
      },
      {
        ...plan,
        id: "table",
        name: "Table",
        status: "active",
        total: 20,
        count: 1,
        frequency: "daily",
        firstDue: day(-31),
        payments: [{ id: "i1", index: 0, date: day(-31), due: day(-31), amount: 20, method: "manual" }],
      },
    ],
    settings: {
      cycleStartDay: 1,
      categories: ["Food & drink / Snacks", "Pets"],
      categoryStyles: [{ path: "Pets", color: "#23566d", icon: "●" }],
      ratesAsOf: today,
      ratesSource: "ExchangeRate-API",
      defaultAccountId: "current",
      rateHistory: [
        {
          asOf: today,
          source: "ExchangeRate-API",
          savedAt: `${today}T09:00:00.000Z`,
          rates: { BHD: 1, USD: 0.376, EUR: 0.41, GBP: 0.49, SAR: 0.1, AED: 0.1, KWD: 1.2, OMR: 0.97, QAR: 0.1, INR: 0.004 },
        },
      ],
    },
  };
  return checked(stored);
}

/** A workspace without any records, which shows the hints for a first entry. */
export const emptyWorkspace = () => checked(blankState());

// A fixture that the app would refuse to save would hide the texts shown after saving.
function checked(stored: StoredWorkspace) {
  return validateProjects(validateCycleBudgets(validateWorkspace(normalizeWorkspace(stored))));
}

/**
 * Replaces everything a person would have typed with the given text, so that the only words left
 * on a page are the app's own. Categories stay, as the app comes with its own.
 */
export function withTypedText(state: Workspace, text: string): Workspace {
  const typed = new Set([
    ...["name", "note", "notes", "lender", "provider", "vendor", "location"],
    ...["brand", "retailer", "serial"],
  ]);
  const own = state.settings.categories.filter((path) => !path.includes(" / "));
  const replaced: unknown = JSON.parse(JSON.stringify(state), (key, value: unknown) => {
    if (typeof value === "string" && value && typed.has(key)) return text;
    if (key === "labels" && Array.isArray(value)) return value.map(() => text);
    if (typeof value === "string" && own.includes(value)) return text;
    return typeof value === "string" ? value.replace(" / Snacks", ` / ${text}`) : value;
  });
  return checked(normalizeWorkspace(must(replaced, "workspace")));
}
