import { useAppearance } from "./appearance.tsx";
import React, { useState } from "react";
import { StyleSheet, View } from "react-native";
import {
  Body,
  Button,
  Chip,
  Columns,
  Empty,
  Facts,
  Heading,
  Hero,
  Label,
  Muted,
  Progress,
  Section,
  Stack,
} from "./ui.tsx";
import type { Fact } from "./ui.tsx";
import Detail, { useDetail } from "./Detail.tsx";
import Field from "./Field";
import DueLine from "./DueLine.tsx";
import { ChipRow, ChoiceChip, PressChip } from "./FilterChip.tsx";
import { remembered } from "./remembered.ts";
import { accountStarters, budgetStarters, goalStarters } from "./starterForms.ts";
import Starters from "./Starters.tsx";
import ListRow from "./ListRow.tsx";
import PageMenu from "./PageMenu.tsx";
import Sheet from "./kit/Sheet";
import SheetBar from "./SheetBar.tsx";
import { useGrowing } from "./kit/growing.ts";
import { AccountChoices } from "./AccountChoices.tsx";
import { TransactionList } from "./TransactionList.tsx";
import { accountNames } from "./accountNames.ts";
import MonthPicker, { monthName } from "./MonthPicker.tsx";
import { accountInUse } from "../domain/commands.ts";
import { paymentForm, planIcon } from "./planKinds.ts";
import { accountIcon, categoryIcon } from "./accountIcon.ts";
import { totalBalance, summary, monthTransactions } from "../finance.ts";
import { bahrainDate, formatMoney as money, formatDate, toFils } from "../locale.ts";
import { asTyped, categoryName, fixed, numeral, say } from "../sentences.ts";
import { upcomingPayments, dueStatus } from "../planning.ts";
import { budgetHealth, plannedInCycle, shiftMonth } from "../reports.ts";
import { costOf, difference, fullDate, total } from "./plans.ts";
import { transactionCSV } from "./workspace.ts";
import { exportFile } from "../platform/runtime";
import { accountDetails, basicBudgetStats } from "../domain/reports.ts";
import { filterTransactions, transactionGroups } from "../domain/organizing.ts";
import { recordValue } from "../domain/model.ts";
import type { ScreenProps } from "./screenTypes.ts";
import { errorMessage } from "../guards.ts";
import { savedColor, space, type } from "./theme.ts";
import type { TransactionFilter } from "../domain/organizing.ts";
import type { Account, Budget, Goal, Workspace } from "../domain/types.ts";
/** The page names the month, so a day needs its year only when it is not of this one. */
const longDate = (date: string) =>
  formatDate(date, {
    weekday: "long",
    day: "numeric",
    month: "long",
    ...(date.slice(0, 4) === bahrainDate().slice(0, 4) ? {} : { year: "numeric" }),
  });
/** The day above its transactions: smaller than a section, as there is one for every day. */
function DayHeading({ children }: { children: string }) {
  const { colors } = useAppearance();
  return (
    <Heading level={3} style={[type.subhead, { fontWeight: "600", color: colors.muted }]}>
      {children}
    </Heading>
  );
}
const percent = (value: number) => say("{percent}%", { percent: Math.round(value) });
/** The form that records the next payment of a plan, by the list the plan is in. */
export function Overview({
  workspace: w,
  month,
  open,
}: Pick<ScreenProps, "workspace" | "month" | "open">) {
  const { colors, t } = useAppearance(),
    { state } = w,
    totals = summary(state, month),
    health = budgetHealth(state, month),
    upcoming = upcomingPayments(state);
  const prior = summary(state, shiftMonth(month, -1)).expenses,
    change = prior ? Math.round(((totals.expenses - prior) / prior) * 100) : null;
  const { late, due } = plannedInCycle(state, month),
    today = bahrainDate(),
    planned = total([...late, ...due].map((row) => costOf(state, row))),
    overdue = total(
      [...late, ...due.filter((row) => row.date < today)].map((row) => costOf(state, row)),
    );
  const detail = useDetail(state.accounts);
  const net = (toFils(totals.income) - toFils(totals.expenses)) / 1000,
    recent = monthTransactions(state, month).slice(0, 6);
  if (!state.accounts.length)
    return (
      <Section>
        <Empty
          icon="wallet"
          title="Start with an account"
          action={{ label: "Add account", onPress: () => open("account") }}
          after={<Starters kind="account" starters={accountStarters()} open={open} />}
        >
          Add your bank account, card or cash. Then every payment you record shows up here.
        </Empty>
      </Section>
    );
  return (
    <Body>
      <View testID="stats-grid">
        <Hero
          label="Total balance"
          value={money(totalBalance(state))}
          testID="balance"
          note={counted(state)}
          facts={[
            { label: "Money in", value: money(totals.income) },
            { label: "Money out", value: money(totals.expenses) },
          ]}
        />
      </View>
      <Columns>
        <Body>
          <Section
            title="Coming up"
            action={
              <Button quiet onPress={() => w.navigate("bills")}>
                View plans
              </Button>
            }
          >
            {upcoming.length ? (
              upcoming.slice(0, 4).map((r) => {
                const late = dueStatus(r.nextDue) === "Overdue",
                  due = `${t(dueStatus(r.nextDue))} · ${formatDate(r.nextDue)}`;
                return (
                  <ListRow
                    key={`${r.kind}-${r.id}`}
                    icon={planIcon(r.kind, r.type)}
                    title={asTyped(r.name)}
                    says={r.type === "income" ? "Record income" : "Record payment"}
                    subtitle={
                      <DueLine late={late} income={r.type === "income"}>
                        {due}
                      </DueLine>
                    }
                    spoken={due}
                    value={(r.type === "income" ? "+" : "") + money(r.amount, r.currency)}
                    tone={r.type === "income" ? "income" : undefined}
                    onPress={() => open(paymentForm[r.kind], r.id)}
                  />
                );
              })
            ) : (
              <Empty
                icon="calendar"
                action={{ label: "New schedule", onPress: () => open("recurring") }}
              >
                Plan a bill or your salary, and see here what is due next.
              </Empty>
            )}
          </Section>
          <Section title="This month" testID="financial-pulse">
            <ListRow
              icon="insights"
              title="Left after spending"
              subtitle={
                change === null
                  ? "Nothing was spent last month"
                  : say(
                      change <= 0
                        ? "{percent}% less spent than last month"
                        : "{percent}% more spent than last month",
                      { percent: Math.abs(change) },
                    )
              }
              value={money(net)}
              tone={net < 0 ? "danger" : undefined}
              chevron
              onPress={() => w.navigate("insights")}
            />
            {health.limit ? (
              <ListRow
                icon="budgets"
                title="Left in budgets"
                subtitle={
                  health.exceeded
                    ? say(
                        health.exceeded === 1
                          ? "{count} category is over budget."
                          : "{count} categories are over budget.",
                        { count: health.exceeded },
                      )
                    : "All budgets are on track."
                }
                value={money(health.remaining)}
                tone={health.remaining < 0 ? "danger" : undefined}
                chevron
                onPress={() => w.navigate("budgets")}
              />
            ) : null}
            {planned ? (
              <ListRow
                icon="bills"
                title="Still to pay"
                subtitle={
                  overdue
                    ? say("Including {amount} overdue", { amount: money(overdue) })
                    : "Bills due this month"
                }
                value={money(planned)}
                chevron
                onPress={() => w.navigate("bills")}
              />
            ) : null}
          </Section>
          {state.goals.length ? (
            <Section
              title="Goals"
              action={
                <Button quiet label="Explore goals" onPress={() => w.navigate("goals")}>
                  View all
                </Button>
              }
            >
              {state.goals.slice(0, 3).map((g) => (
                <ListRow
                  key={g.id}
                  icon="goals"
                  title={asTyped(g.name)}
                  value={percent((g.saved / g.target) * 100)}
                  after={
                    <Progress
                      tone="good"
                      label={asTyped(g.name)}
                      value={(g.saved / g.target) * 100}
                    />
                  }
                  says="Update progress"
                  onPress={() => open("fund", g.id)}
                />
              ))}
            </Section>
          ) : null}
        </Body>
        <Body>
          <TransactionList
            title="Recent transactions"
            brief
            action={
              recent.length ? (
                <Button
                  quiet
                  label="View all transactions"
                  onPress={() => w.navigate("transactions")}
                >
                  View all
                </Button>
              ) : null
            }
            state={state}
            transactions={recent}
            open={open}
            empty="Nothing recorded this month yet."
          />
          <Section
            title="Accounts"
            action={
              <Button quiet label="View all accounts" onPress={() => w.navigate("accounts")}>
                View all
              </Button>
            }
          >
            {state.accounts.slice(0, 5).map((a) => (
              <ListRow
                key={a.id}
                icon={accountIcon(a)}
                color={savedColor(a.color, colors)}
                title={asTyped(a.name)}
                value={money(a.balance, a.currency || "BHD")}
                tone={a.balance < 0 ? "danger" : undefined}
                onPress={() => detail.show(a.id)}
              />
            ))}
          </Section>
        </Body>
      </Columns>
      {detail.record ? (
        <AccountSheet workspace={w} account={detail.record} open={open} sheet={detail} />
      ) : null}
    </Body>
  );
}
const accountGroups = [
  { title: "Cash and bank", has: (type: string) => !/card|saving|deposit|invest|loan/i.test(type) },
  { title: "Cards", has: (type: string) => /card/i.test(type) },
  { title: "Savings and investments", has: (type: string) => /saving|deposit|invest/i.test(type) },
  { title: "Loans", has: (type: string) => /loan/i.test(type) },
];
export function Accounts({ workspace: w, open }: Pick<ScreenProps, "workspace" | "open">) {
  const { colors, t } = useAppearance(),
    { state } = w,
    detail = useDetail(state.accounts);
  if (!state.accounts.length)
    return (
      <Section>
        <Empty
          icon="wallet"
          title="No accounts yet"
          action={{ label: "Add account", onPress: () => open("account") }}
          after={<Starters kind="account" starters={accountStarters()} open={open} />}
        >
          Add your bank account, card or cash to start tracking your money.
        </Empty>
      </Section>
    );
  return (
    <Body>
      <PageMenu
        items={[
          {
            id: "transfer",
            label: "Record transfer",
            icon: "transfer",
            onPress: () => open("transfer"),
          },
          {
            id: "default",
            label: "Choose default account",
            icon: "star",
            onPress: () => open("defaultAccount"),
          },
        ]}
      />
      <View testID="account-total">
        <Hero
          label="Total balance"
          value={money(totalBalance(state))}
          note={counted(state)}
        />
      </View>
      {accountGroups.map(({ title, has }) => {
        const accounts = state.accounts.filter((a) => has(a.type));
        return accounts.length ? (
          <Section key={title} title={title}>
            {accounts.map((a) => {
              const { utilization, termProgress } = accountDetails(a),
                used = utilization ?? (a.type === "Fixed deposit" ? termProgress : null);
              return (
                <ListRow
                  key={a.id}
                  testID="account-detail"
                  icon={accountIcon(a)}
                  color={savedColor(a.color, colors)}
                  title={asTyped(a.name)}
                  subtitle={[
                    t(a.type),
                    a.last4 ? `•••• ${a.last4}` : "",
                    state.settings.defaultAccountId === a.id ? t("Default") : "",
                    a.includeInTotal === false ? t("Not in total") : "",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                  value={money(a.balance, a.currency || "BHD")}
                  tone={a.balance < 0 ? "danger" : undefined}
                  after={
                    used === null ? null : (
                      <Progress
                        label={asTyped(a.name)}
                        tone={utilization === null ? "good" : undefined}
                        value={used}
                      />
                    )
                  }
                  chevron
                  onPress={() => detail.show(a.id)}
                />
              );
            })}
          </Section>
        ) : null;
      })}
      <Muted>
        FinancialAdvisor tracks balances manually. Recording a transfer does not move real money.
      </Muted>
      {detail.record ? (
        <AccountSheet
          workspace={w}
          account={detail.record}
          open={open}
          sheet={detail}
        />
      ) : null}
    </Body>
  );
}
/** Which accounts a total is about, as some can be left out of it. */
function counted({ accounts }: Workspace) {
  const some = accounts.filter((a) => a.includeInTotal !== false).length;
  return some === accounts.length
    ? "In all your accounts"
    : say("In {some} of {all} accounts", { some, all: accounts.length });
}
function AccountSheet({
  workspace: w,
  account: a,
  open,
  sheet: { open: shown, close, closed },
}: Pick<ScreenProps, "workspace" | "open"> & {
  account: Account;
  sheet: Pick<ReturnType<typeof useDetail>, "open" | "close" | "closed">;
}) {
  const { colors, t } = useAppearance(),
    { state } = w,
    used = accountInUse(state, a.id),
    d = accountDetails(a),
    own = state.transactions
      .filter((t) => t.accountId === a.id || t.toAccountId === a.id)
      .sort((x, y) => y.date.localeCompare(x.date)),
    points = own.reduce(
      (sum, t) => sum + (t.accountId === a.id ? Number(t.rewardPoints || 0) : 0),
      a.pointsBefore ?? 0,
    ),
    original = a.loanOriginal ?? 0;
  return (
    <Detail
      open={shown}
      onClose={close}
      onClosed={closed}
      title={asTyped(a.name)}
      icon={accountIcon(a)}
      color={savedColor(a.color, colors)}
      value={money(a.balance, a.currency || "BHD")}
      subtitle={[t(a.type), a.last4 ? `•••• ${a.last4}` : ""].filter(Boolean).join(" · ")}
      chips={
        state.settings.defaultAccountId === a.id || a.includeInTotal === false ? (
          <>
            {state.settings.defaultAccountId === a.id ? <Chip>Default</Chip> : null}
            {a.includeInTotal === false ? <Chip>Not in total</Chip> : null}
          </>
        ) : null
      }
      progress={
        d.utilization !== null ? (
          <Progress label="Credit used" value={d.utilization} />
        ) : a.type === "Fixed deposit" && d.termProgress !== null ? (
          <Progress label="Term completed" tone="good" value={d.termProgress} />
        ) : a.type === "Loan" && original > 0 ? (
          <Progress
            label="Loan repaid"
            tone="good"
            value={(1 - Math.max(0, -a.balance) / original) * 100}
          />
        ) : null
      }
      main={
        a.type === "Loan" ? (
          <Button
            icon="calendar"
            onPress={() => open("loanInstallment", null, { loanId: a.id })}
          >
            Schedule installment
          </Button>
        ) : null
      }
      facts={[
        ...(d.utilization === null
          ? []
          : [
              ["Credit used", money(Math.max(0, -a.balance), a.currency)],
              ["Credit limit", money(a.limit ?? 0, a.currency)],
              ["Credit left", money((a.limit ?? 0) + a.balance, a.currency)],
            ]),
        ["Yearly interest rate", (a.apr ?? 0) > 0 && say("{percent}%", { percent: a.apr ?? 0 })],
        [
          "Estimated yearly interest",
          d.annualInterest !== null && (a.apr ?? 0) > 0 && money(d.annualInterest, a.currency),
        ],
        ["Cost basis", (a.cost ?? 0) > 0 && money(a.cost ?? 0, a.currency)],
        ["Gain", d.valuation !== null && money(d.valuation, a.currency)],
        ["Matures", a.maturity && fullDate(a.maturity)],
        ["Days left", d.daysRemaining !== null && numeral(Math.max(0, d.daysRemaining))],
        [
          "Estimated at maturity",
          a.type === "Fixed deposit" &&
            d.maturityValue !== null &&
            money(d.maturityValue, a.currency),
        ],
        ["Original loan", original > 0 && money(original, a.currency)],
        [
          "Payments left (estimate)",
          a.type === "Loan" && original > 0 && d.paymentsRemaining !== null &&
            numeral(d.paymentsRemaining),
        ],
        ["Reward points", (a.rewardRate ?? 0) > 0 && numeral(Math.round(points * 1000) / 1000)],
        ["Points per unit spent", (a.rewardRate ?? 0) > 0 && numeral(a.rewardRate ?? 0)],
      ].flatMap(([label, value]): [string, string][] =>
        label && value ? [[String(label), String(value)]] : [],
      )}
      actions={[
        { id: "edit", label: "Edit account", icon: "edit", onPress: () => open("editAccount", a.id) },
        {
          id: "reconcile",
          label: "Reconcile balance",
          icon: "reconcile",
          onPress: () => open("reconcile", a.id),
        },
        ...(own.length > 5
          ? [
              {
                id: "all",
                label: say("All {count} transactions", { count: own.length }),
                icon: "transactions" as const,
                onPress: () => {
                  close();
                  useView.change({ ...everything, accounts: [a.id], allDates: true });
                  w.navigate("transactions");
                },
              },
            ]
          : []),
        ...(used
          ? []
          : [
              {
                id: "delete",
                label: "Delete account",
                icon: "delete" as const,
                danger: true,
                onPress: () => open("deleteAccount", a.id),
              },
            ]),
      ]}
      footer={
        used
          ? "It has records, so it cannot be deleted. Edit the account to leave it out of your total."
          : undefined
      }
    >
      {own.length ? (
        <TransactionList
          title="Latest transactions"
          state={state}
          transactions={own.slice(0, 5)}
          inAccount={a.id}
        />
      ) : null}
    </Detail>
  );
}
const noFilters: TransactionFilter = {
  from: "",
  to: "",
  minimum: "",
  maximum: "",
  payeeId: "",
  label: "",
  pinned: false,
};
/** What the page shows before anyone filters it. */
const everything: {
  search: string;
  type: string;
  accounts: string[];
  filters: TransactionFilter;
  allDates: boolean;
} = { search: "", type: "all", accounts: [], filters: noFilters, allDates: false };
const useView = remembered(everything);
/** The month control of Transactions. It names the dates in the list, and a month takes their place. */
export function TransactionDates({
  month,
  setMonth,
}: {
  month: string;
  setMonth: (month: string) => void;
}) {
  const { t } = useAppearance(),
    [{ allDates, filters }, setView] = useView(),
    { from, to } = filters;
  const instead =
    from && to
      ? `${fullDate(from)} – ${fullDate(to)}`
      : from
        ? say("From {date}", { date: fullDate(from) })
        : to
          ? say("Until {date}", { date: fullDate(to) })
          : allDates
            ? t("All dates")
            : undefined;
  return (
    <MonthPicker
      month={month}
      instead={instead}
      setMonth={(chosen) => {
        if (instead) setView({ allDates: false, filters: { ...filters, from: "", to: "" } });
        setMonth(chosen);
      }}
    />
  );
}
export function Transactions({
  workspace: w,
  month,
  open,
}: Pick<ScreenProps, "workspace" | "month" | "open">) {
  const { t } = useAppearance(),
    { state } = w;
  const named = accountNames(state.accounts),
    [view, setView] = useView(),
    { search, type, filters, allDates } = view,
    // An account that was deleted in the meantime no longer filters anything.
    accounts = React.useMemo(
      () => view.accounts.filter((id) => state.accounts.some((a) => a.id === id)),
      [view.accounts, state.accounts],
    ),
    setAccounts = (ids: string[]) => setView({ accounts: ids }),
    [sheet, setSheet] = useState<"open" | "closing" | null>(null);
  // The save function is a new one on every render, but the rows only need the latest.
  const latest = React.useRef(w);
  latest.current = w;
  const pin = React.useCallback(async (id: string) => {
    try {
      await latest.current.save("pinTransaction", {}, id);
    } catch (e) {
      latest.current.tellProblem(e);
    }
  }, []);
  const { rows, problem } = React.useMemo(() => {
    try {
      return {
        rows: filterTransactions(
          state,
          { ...filters, query: search, type, accountIds: accounts },
          allDates || filters.from || filters.to
            ? state.transactions
            : monthTransactions(state, month),
        ),
        problem: undefined,
      };
    } catch (e) {
      return { rows: [], problem: errorMessage(e) };
    }
  }, [state, filters, search, type, accounts, allDates, month]);
  const shown = useGrowing(rows.length),
    groups = transactionGroups(rows.slice(0, shown));
  const total = (kind: string) =>
    rows
      .filter((row) => row.type === kind)
      .reduce((sum, row) => sum + Math.abs(toFils(recordValue(state, row))), 0) / 1000;
  const extra = Object.entries(filters).filter(([, value]) => value).length,
    filtered = Boolean(search || type !== "all" || accounts.length || allDates || extra);
  const facts: Fact[] = [
    { label: "Money in", value: money(total("income")), tone: "income" },
    { label: "Money out", value: money(total("expense")) },
  ];
  const clear = () => setView(everything),
    ranged = Boolean(filters.from || filters.to),
    // A first or a last day takes the place of the month and of all dates alike.
    every = allDates && !ranged,
    lookEverywhere = () => setView({ allDates: true, filters: { ...filters, from: "", to: "" } });
  const change = <K extends keyof TransactionFilter>(name: K, value: TransactionFilter[K]) =>
    setView({ filters: { ...filters, [name]: value } });
  async function download() {
    const { from, to } = filters,
      dates = ranged
        ? [from && `from-${from}`, to && `to-${to}`].filter(Boolean).join("-")
        : every
          ? "all-dates"
          : month;
    try {
      await exportFile(transactionCSV(state, rows), "text/csv", `financial-advisor-${dates}.csv`);
    } catch (error) {
      w.tellProblem(error);
    }
  }
  const [only] = accounts;
  return (
    <Body>
      <PageMenu
        items={[
          {
            id: "transfer",
            label: "Record transfer",
            icon: "transfer",
            onPress: () => open("transfer"),
          },
          { id: "export", label: "Export CSV", icon: "share", onPress: download },
        ]}
      />
      <Stack style={{ gap: space.s }}>
        <Field
          label="Search transactions"
          type="search"
          bare
          value={search}
          onChange={(words) => setView({ search: words })}
        />
        <ChipRow>
          <ChoiceChip
            label="Transaction type"
            value={type}
            onChange={(kind) => setView({ type: kind })}
            options={[
              { value: "all", label: "All types" },
              { value: "expense", label: "expense" },
              { value: "income", label: "income" },
              { value: "transfer", label: "transfer" },
              { value: "adjustment", label: "adjustment" },
            ]}
          />
          <ChoiceChip
            label="Transaction account"
            value={accounts.length > 1 ? "several" : (only ?? "all")}
            onChange={(id) => setAccounts(id === "all" ? [] : [id])}
            options={[
              { value: "all", label: "All accounts" },
              ...(accounts.length > 1
                ? [{ value: "several", label: say("{count} accounts", { count: accounts.length }) }]
                : []),
              ...state.accounts.map((a) => ({ value: a.id, label: named(a) })),
            ]}
          />
          <PressChip
            icon="calendar"
            active={every}
            toggles
            onPress={every ? () => setView({ allDates: false }) : lookEverywhere}
          >
            All dates
          </PressChip>
          <PressChip
            icon="filter"
            active={extra > 0}
            onPress={() => setSheet("open")}
          >
            {extra ? `${t("More filters")} · ${extra}` : "More filters"}
          </PressChip>
          {filtered ? (
            <PressChip icon="clear" onPress={clear}>
              Clear filters
            </PressChip>
          ) : null}
        </ChipRow>
      </Stack>
      {problem ? <Label accessibilityRole="alert">{problem}</Label> : null}
      {rows.length ? <Facts facts={facts} testID="transaction-totals" /> : null}
      {groups.map((group) => (
        <TransactionList
          key={group.date}
          title={<DayHeading>{group.date === "Pinned" ? "Pinned" : longDate(group.date)}</DayHeading>}
          dated={group.date === "Pinned"}
          state={state}
          transactions={group.transactions}
          open={open}
          onPin={pin}
        />
      ))}
      {rows.length || problem ? null : (
        <Section>
          {filtered ? (
            <Empty
              icon="search"
              title="No transactions match this view."
              action={
                every || ranged
                  ? { label: "Clear filters", icon: "clear", onPress: clear }
                  : { label: "Search all dates", icon: "history", onPress: lookEverywhere }
              }
            >
              {every || ranged
                ? "Try another word, or clear the filters."
                : "This looks only at the month above. It may be in another one."}
            </Empty>
          ) : (
            <Empty
              icon="transactions"
              title="Nothing recorded this month yet."
              action={{ label: "Add transaction", onPress: () => open("transaction") }}
            >
              Record what you spend and earn, and your balances follow.
            </Empty>
          )}
        </Section>
      )}
      {sheet ? (
        <Sheet
          open={sheet === "open"}
          onRequestClose={() => setSheet("closing")}
          onClosed={() => setSheet(null)}
          label="Filters"
          testID="filter-sheet"
          bar={
            <SheetBar
              title="Filters"
              start={
                filtered ? (
                  <Button quiet onPress={clear}>
                    Clear
                  </Button>
                ) : null
              }
              onDone={() => setSheet("closing")}
            />
          }
        >
          <AccountChoices
            state={state}
            selected={accounts}
            label="Accounts"
            onChange={setAccounts}
          />
          <Field
            label="From date"
            type="date"
            value={filters.from || ""}
            onChange={(v) => change("from", v)}
          />
          <Field
            label="To date"
            type="date"
            value={filters.to || ""}
            onChange={(v) => change("to", v)}
          />
          <Field
            label={`${t("Minimum amount")} (${state.settings.base})`}
            type="number"
            value={filters.minimum || ""}
            onChange={(v) => change("minimum", v)}
          />
          <Field
            label={`${t("Maximum amount")} (${state.settings.base})`}
            type="number"
            value={filters.maximum || ""}
            onChange={(v) => change("maximum", v)}
          />
          <Field
            label="Payee or payer"
            type="select"
            value={filters.payeeId || ""}
            onChange={(v) => change("payeeId", v)}
            options={[
              { value: "", label: "All contacts" },
              ...state.payees.map((p) => ({ value: p.id, label: asTyped(p.name) })),
            ]}
          />
          <Field
            label="Tag"
            type="select"
            value={filters.label || ""}
            onChange={(v) => change("label", v)}
            options={[
              { value: "", label: "All tags" },
              ...[...new Set(state.transactions.flatMap((row) => row.labels || []))].map(
                (name) => ({ value: name, label: asTyped(name) }),
              ),
            ]}
          />
          <View style={styles.start}>
            <PressChip
              toggles
              icon="pin"
              active={Boolean(filters.pinned)}
              onPress={() => change("pinned", !filters.pinned)}
            >
              Show pinned only
            </PressChip>
          </View>
        </Sheet>
      ) : null}
    </Body>
  );
}
export function Budgets({
  workspace: w,
  month,
  open,
}: Pick<ScreenProps, "workspace" | "month" | "open">) {
  const { t } = useAppearance(),
    { state } = w,
    detail = useDetail(state.budgets),
    health = budgetHealth(state, month);
  const budgets = state.budgets
      .map((budget) => {
        const stats = basicBudgetStats(state, budget, month);
        return { budget, stats, used: (stats.spent / stats.limit) * 100 };
      })
      .sort((a, b) => b.used - a.used),
    groups = [
      { title: "Over the limit", rows: budgets.filter((b) => b.used > 100) },
      { title: "Near the limit", rows: budgets.filter((b) => b.used >= 80 && b.used <= 100) },
      { title: "On track", rows: budgets.filter((b) => !(b.used >= 80)) },
    ];
  const menu = (
    <PageMenu
      items={[
        {
          id: "cycle",
          label: "Cycle budgets & weekly allocations",
          icon: "advanced-budgets",
          onPress: () => w.navigate("advanced-budgets"),
        },
      ]}
    />
  );
  if (!budgets.length)
    return (
      <Section>
        {menu}
        <Empty
          icon="budgets"
          title="No budgets yet"
          action={{ label: "Set a budget", onPress: () => open("budget") }}
          after={<Starters kind="budget" starters={budgetStarters(state)} open={open} />}
        >
          Set a monthly limit for a category, such as food, and see what is left at a glance.
        </Empty>
      </Section>
    );
  const chosen = budgets.find((b) => b.budget.id === detail.record?.id);
  return (
    <Body>
      {menu}
      {health.limit ? (
        <Hero
          label={health.remaining < 0 ? "Over all budgets" : "Left in budgets"}
          value={money(Math.abs(health.remaining))}
          facts={[
            { label: "Spent", value: money(health.spent) },
            { label: "Budgeted", value: money(health.limit) },
          ]}
        />
      ) : null}
      {groups.map(({ title, rows }) =>
        rows.length ? (
          <Section key={title} title={title}>
            {rows.map(({ budget: b, stats, used }) => (
              <ListRow
                key={b.id}
                testID="wide-budget"
                icon={categoryIcon(b.category, state.settings.categoryStyles) ?? "budgets"}
                title={
                  categoryName(b.category) + (b.period === "Yearly" ? ` · ${t("Yearly")}` : "")
                }
                subtitle={say("{spent} of {limit}", {
                  spent: money(stats.spent),
                  limit: money(stats.limit),
                })}
                {...difference(stats.remaining)}
                after={<Progress label={categoryName(b.category)} value={used} />}
                chevron
                onPress={() => detail.show(b.id)}
              />
            ))}
          </Section>
        ) : null,
      )}
      {detail.record ? (
        <BudgetSheet
          state={state}
          budget={detail.record}
          month={month}
          used={chosen?.used ?? 0}
          open={open}
          sheet={{ open: detail.open, onClose: detail.close, onClosed: detail.closed }}
        />
      ) : null}
    </Body>
  );
}
function BudgetSheet({
  state,
  budget: b,
  month,
  used,
  open,
  sheet,
}: {
  state: Workspace;
  budget: Budget;
  month: string;
  used: number;
  open: ScreenProps["open"];
  sheet: { open: boolean; onClose: () => void; onClosed: () => void };
}) {
  const stats = basicBudgetStats(state, b, month),
    spent = monthTransactions(state, month).filter(
      (t) =>
        t.type === "expense" &&
        (t.category === b.category || t.category.startsWith(`${b.category} / `)),
    );
  return (
    <Detail
      {...sheet}
      title={categoryName(b.category)}
      icon={categoryIcon(b.category, state.settings.categoryStyles) ?? "budgets"}
      value={money(Math.abs(stats.remaining))}
      subtitle={stats.remaining < 0 ? "Over this budget" : "Left in this budget"}
      progress={<Progress label={categoryName(b.category)} value={used} />}
      facts={[
        ["Spent", money(stats.spent)],
        ["Limit", money(stats.limit)],
        ["Used", percent(used)],
        ["Repeats", b.period === "Yearly" ? "Yearly" : "Monthly"],
        ["Days left", numeral(stats.daysLeft)],
        ["Per day until then", stats.daysLeft && stats.remaining > 0 ? money(stats.dailyAllowance) : ""],
      ]}
      actions={[
        {
          id: "edit",
          label: "Change limit",
          icon: "edit",
          onPress: () => open("budget", b.id),
        },
        {
          id: "delete",
          label: "Delete budget",
          icon: "delete",
          danger: true,
          onPress: () => open("deleteBudget", b.id),
        },
      ]}
    >
      {spent.length ? (
        <TransactionList
          title="Latest transactions"
          state={state}
          transactions={spent.slice(0, 5)}
          inCategory={b.category}
        />
      ) : null}
    </Detail>
  );
}
export function Goals({ workspace: w, open }: Pick<ScreenProps, "workspace" | "open">) {
  const { state } = w,
    detail = useDetail(state.goals);
  if (!state.goals.length)
    return (
      <Section>
        <Empty
          icon="goals"
          title="No goals yet"
          action={{ label: "New goal", onPress: () => open("goal") }}
          after={<Starters kind="goal" starters={goalStarters()} open={open} />}
        >
          Give your next goal a name and a target.
        </Empty>
      </Section>
    );
  const reached = (g: Goal) => g.saved >= g.target,
    saved =
      state.goals.reduce(
        (sum, g) => sum + toFils(recordValue(state, { amount: g.saved, currency: g.currency })),
        0,
      ) / 1000;
  const list = (title: string, goals: Goal[]) =>
    goals.length ? (
      <Section title={title}>
        {goals.map((g) => (
          <ListRow
            key={g.id}
            testID="goal-card"
            icon="goals"
            title={asTyped(g.name)}
            subtitle={say("of {amount} · {percent}%", {
              amount: money(g.target, g.currency || "BHD"),
              percent: Math.round((g.saved / g.target) * 100),
            })}
            value={money(g.saved, g.currency || "BHD")}
            after={
              <Progress tone="good" label={asTyped(g.name)} value={(g.saved / g.target) * 100} />
            }
            chevron
            onPress={() => detail.show(g.id)}
          />
        ))}
      </Section>
    ) : null;
  const g = detail.record;
  return (
    <Body>
      <Hero label="Saved in total" value={money(saved)} />
      {list(
        "In progress",
        state.goals.filter((goal) => !reached(goal)),
      )}
      {list("Reached", state.goals.filter(reached))}
      {g ? (
        <Detail
          open={detail.open}
          onClose={detail.close}
          onClosed={detail.closed}
          title={asTyped(g.name)}
          icon="goals"
          value={money(g.saved, g.currency || "BHD")}
          subtitle={say("of {amount} · {percent}%", {
            amount: money(g.target, g.currency || "BHD"),
            percent: Math.round((g.saved / g.target) * 100),
          })}
          progress={
            <Progress tone="good" label={asTyped(g.name)} value={(g.saved / g.target) * 100} />
          }
          main={
            <Button
              icon="add"
              label={say("Update {name} progress", { name: g.name })}
              onPress={() => open("fund", g.id)}
            >
              Update progress
            </Button>
          }
          facts={[
            [
              "Still to save",
              reached(g)
                ? ""
                : money((toFils(g.target) - toFils(g.saved)) / 1000, g.currency || "BHD"),
            ],
          ]}
          actions={[
            { id: "edit", label: "Edit goal", icon: "edit", onPress: () => open("editGoal", g.id) },
            {
              id: "delete",
              label: "Delete goal",
              icon: "delete",
              danger: true,
              onPress: () => open("deleteGoal", g.id),
            },
          ]}
        />
      ) : null}
    </Body>
  );
}
const styles = StyleSheet.create({ start: { alignItems: "flex-start" } });
