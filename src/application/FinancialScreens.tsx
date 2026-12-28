import { useAppearance } from "./appearance.tsx";
import React, { useState } from "react";
import { View } from "react-native";
import {
  Amount,
  Card,
  Label,
  Heading,
  Muted,
  Row,
  Stack,
  Stat,
  Button,
  Progress,
  Empty,
  styles,
  useAmountFit,
  fromTo,
} from "./ui.tsx";
import Field from "./Field";
import { AccountChoices } from "./AccountChoices.tsx";
import {
  totalBalance,
  summary,
  categorySpend,
  monthTransactions,
} from "../finance.ts";
import { formatMoney as money, formatDate, toFils } from "../locale.ts";
import { asTyped, categoryName, fixed, say } from "../sentences.ts";
import { upcomingPayments, dueStatus } from "../planning.ts";
import { budgetHealth, shiftMonth } from "../reports.ts";
import TrendChart from "./TrendChart.tsx";
import { transactionCSV } from "./workspace.ts";
import { exportFile } from "../platform/runtime";
import { accountDetails, basicBudgetStats } from "../domain/reports.ts";
import { filterTransactions, transactionGroups } from "../domain/organizing.ts";
import { copyTransaction } from "../domain/ledger.ts";
import { convert, recordValue } from "../domain/model.ts";
import type { OpenForm, ScreenProps } from "./screenTypes.ts";
import { errorMessage, must } from "../guards.ts";
import type { TransactionFilter } from "../domain/organizing.ts";
import type { Account, Transaction, Workspace } from "../domain/types.ts";
export function TransactionList({
  state,
  transactions,
  open,
  onPin,
}: {
  state: Workspace;
  transactions: Transaction[];
  /** Without it the list is read-only. */
  open?: OpenForm;
  onPin?: (id: string) => void;
}) {
  const { colors, language, t: translate } = useAppearance();
  const accountName = (id?: string) => {
    const name = state.accounts.find((a) => a.id === id)?.name;
    return name ? asTyped(name) : translate("Account");
  };
  if (!transactions.length)
    return <Empty>No transactions match this view.</Empty>;
  return (
    <View testID="transaction-list">
      {transactions.map((t) => (
        <Row
          testID="transaction-row"
          key={t.id}
          style={{
            paddingVertical: 15,
            borderBottomWidth: 1,
            borderColor: colors.line,
            justifyContent: "space-between",
            alignItems: "flex-start",
          }}
        >
          <View style={{ flex: 1, minWidth: 90, gap: 2 }}>
            <Label style={{ fontWeight: "600" }}>
              {t.pinned ? "★ " : ""}
              {asTyped(t.name)}
            </Label>
            <Muted>
              {formatDate(t.date)} · {categoryName(t.category)}
            </Muted>
            <Muted>
              {t.type === "transfer"
                ? fromTo(language, accountName(t.accountId), accountName(t.toAccountId))
                : accountName(t.accountId)}
            </Muted>
            {t.payeeId ? (
              <Muted>
                {asTyped(state.payees?.find((p) => p.id === t.payeeId)?.name ?? "")}
              </Muted>
            ) : null}
            {t.labels?.length ? (
              <Muted>{t.labels.map(asTyped).join(" · ")}</Muted>
            ) : null}
            {t.location ? <Muted>{asTyped(t.location)}</Muted> : null}
            {(t.rewardPoints ?? 0) > 0 ? (
              <Muted>
                {say("{count} reward points", { count: t.rewardPoints ?? 0 })}
              </Muted>
            ) : null}
          </View>
          <Label
            testID={t.type === "income" ? "positive" : "transaction-amount"}
            style={[
              styles.amount,
              {
                fontWeight: "600",
                color: t.type === "income" ? colors.income : colors.ink,
              },
            ]}
          >
            {t.type === "income" ? "+" : t.type === "expense" ? "−" : ""}
            {money(
              t.amount,
              t.currency ||
                state.accounts.find((a) => a.id === t.accountId)?.currency ||
                "BHD",
            )}
          </Label>
          {open ? (
            // Pulled up so the labels line up with the amount beside them.
            <Row style={{ flexShrink: 1, gap: 4, marginTop: -10 }}>
              {onPin ? (
                <Button
                  quiet
                  label={say(t.pinned ? "Unpin {name}" : "Pin {name}", { name: t.name })}
                  onPress={() => onPin(t.id)}
                >
                  {t.pinned ? "Unpin" : "Pin"}
                </Button>
              ) : null}
              <Button
                quiet
                label={say("Edit {name}", { name: t.name })}
                onPress={() => open("editTransaction", t.id)}
              >
                Edit
              </Button>
              <Button
                quiet
                label={say("Copy {name}", { name: t.name })}
                onPress={() =>
                  open(
                    t.type === "transfer" ? "transfer" : "transaction",
                    null,
                    { draft: copyTransaction(t) },
                  )
                }
              >
                Copy
              </Button>
              <Button
                quiet
                label={say("Template {name}", { name: t.name })}
                onPress={() => open("template", null, { transactionId: t.id })}
              >
                Template
              </Button>
              <Button
                quiet
                danger
                label={say("Delete {name}", { name: t.name })}
                onPress={() => open("deleteTransaction", t.id)}
              >
                Delete
              </Button>
            </Row>
          ) : null}
        </Row>
      ))}
    </View>
  );
}
export function Overview({ workspace: w, month, open }: Pick<ScreenProps, "workspace" | "month" | "open">) {
  const { colors } = useAppearance();
  const { state } = w,
    totals = summary(state, month),
    health = budgetHealth(state, month),
    upcoming = upcomingPayments(state).slice(0, 4);
  const prior = summary(state, shiftMonth(month, -1)).expenses,
    change = prior
      ? Math.round(((totals.expenses - prior) / prior) * 100)
      : null;
  const scheduled = upcomingPayments(state).filter(
    (row) => row.type === "expense" && row.nextDue.startsWith(month),
  );
  const planned =
    scheduled.reduce((sum, row) => sum + toFils(recordValue(state, row)), 0) /
    1000;
  const balance = money(totalBalance(state)),
    income = money(totals.income),
    expenses = money(totals.expenses);
  const fit = useAmountFit();
  // The four cards wrap in pairs, so none is left alone on a line.
  const pair = {
    flex: 1,
    alignItems: "stretch",
    minWidth: Math.min(
      fit.page,
      2 * Math.max(...[balance, income, expenses].map((text) => fit.cardWidth(text))) + 12,
    ),
  } as const;
  return (
    <Stack>
      <Row testID="stats-grid" style={{ alignItems: "stretch" }}>
        <Row style={pair}>
          <Stat
            dark
            title="TOTAL BALANCE"
            value={balance}
            note="Across included tracked accounts"
            testID="balance"
          />
          <Stat title="MONEY IN" value={income} note="Recorded this month" />
        </Row>
        <Row style={pair}>
          <Stat title="MONEY OUT" value={expenses} note="Recorded this month" />
          <Stat
            title="SAVINGS RATE"
            value={
              totals.income
                ? say("{percent}%", {
                    percent: Math.round(
                      ((totals.income - totals.expenses) / totals.income) * 100,
                    ),
                  })
                : "—"
            }
            note="Income left after spending"
          />
        </Row>
      </Row>
      <Row style={{ alignItems: "stretch" }}>
        <Card style={{ flex: 1, minWidth: 260 }} testID="financial-pulse">
          <Muted>YOUR FINANCIAL PULSE</Muted>
          <Heading>A little perspective goes a long way.</Heading>
          <Label>
            {say("Net this month: {amount}", {
              amount: money((toFils(totals.income) - toFils(totals.expenses)) / 1000),
            })}
          </Label>
          <Label>
            {say("Budget remaining: {amount}", { amount: money(health.remaining) })}
          </Label>
          <Muted>
            {change === null
              ? "No spending baseline in the previous month."
              : say(
                  change <= 0
                    ? "{percent}% less spending than the previous month."
                    : "{percent}% more spending than the previous month.",
                  { percent: Math.abs(change) },
                )}
          </Muted>
          <Label>
            {say("{amount} in next scheduled payments this month", {
              amount: money(planned),
            })}
          </Label>
          <Muted>
            {health.exceeded
              ? say(
                  health.exceeded === 1
                    ? "{count} category is over budget."
                    : "{count} categories are over budget.",
                  { count: health.exceeded },
                )
              : "Your everyday plans, in view."}
          </Muted>
        </Card>
        <Card style={{ flex: 1, minWidth: 260 }}>
          <Row style={{ justifyContent: "space-between" }}>
            <Heading>Coming up</Heading>
            <Button secondary onPress={() => w.navigate("bills")}>
              View plans
            </Button>
          </Row>
          {upcoming.length ? (
            upcoming.map((r) => (
              <Row
                key={`${r.kind}-${r.id}`}
                style={{ justifyContent: "space-between" }}
              >
                <View style={{ flex: 1 }}>
                  <Label>{asTyped(r.name)}</Label>
                  <Muted>
                    {dueStatus(r.nextDue)} · {formatDate(r.nextDue)}
                  </Muted>
                </View>
                <Label style={styles.amount}>{money(r.amount, r.currency)}</Label>
              </Row>
            ))
          ) : (
            <Empty>No payments scheduled yet.</Empty>
          )}
        </Card>
      </Row>
      <TrendChart state={state} month={month} />
      <Card>
        <Row style={{ justifyContent: "space-between" }}>
          <Heading>Recent transactions</Heading>
          <Button secondary onPress={() => w.navigate("transactions")}>
            View all
          </Button>
        </Row>
        <TransactionList
          state={state}
          transactions={monthTransactions(state, month).slice(0, 6)}
        />
      </Card>
      <Row style={{ alignItems: "stretch" }}>
        <Card style={{ flex: 1, minWidth: 260 }}>
          <Heading>Your accounts</Heading>
          {state.accounts.map((a) => (
            <Row key={a.id} style={{ justifyContent: "space-between" }}>
              <Label style={{ flex: 1 }}>{asTyped(a.name)}</Label>
              <Label>{money(a.balance, a.currency || "BHD")}</Label>
            </Row>
          ))}
          <Button secondary onPress={() => open("account")}>
            Add account
          </Button>
        </Card>
        <Card style={{ flex: 1, minWidth: 260 }}>
          <Heading>A little closer to your goals</Heading>
          {state.goals.slice(0, 3).map((g) => (
            <Stack key={g.id} style={{ gap: 7 }}>
              <Row style={{ justifyContent: "space-between" }}>
                <Label>{asTyped(g.name)}</Label>
                <Muted>
                  {say("{percent}%", { percent: Math.round((g.saved / g.target) * 100) })}
                </Muted>
              </Row>
              <Progress label={asTyped(g.name)} value={(g.saved / g.target) * 100} />
            </Stack>
          ))}
          <Button secondary onPress={() => w.navigate("goals")}>
            Explore goals
          </Button>
        </Card>
      </Row>
    </Stack>
  );
}
export function Accounts({ workspace: w, open }: Pick<ScreenProps, "workspace" | "open">) {
  const { colors } = useAppearance();
  const fit = useAmountFit();
  return (
    <Stack>
      <Card testID="account-total" style={{ backgroundColor: colors.primary }}>
        <Muted style={{ color: colors.onPrimaryMuted }}>
          TOTAL ACROSS YOUR ACCOUNTS
        </Muted>
        <Amount size={36} style={{ color: colors.onPrimary }}>
          {money(totalBalance(w.state))}
        </Amount>
        <Muted style={{ color: colors.onPrimaryMuted }}>
          A clear view of where your money lives.
        </Muted>
      </Card>
      <Row style={{ alignItems: "stretch" }}>
        {w.state.accounts.map((a) => (
          <Card
            testID="account-detail"
            key={a.id}
            style={{
              flexGrow: 1,
              flexShrink: 1,
              flexBasis: 280,
              minWidth: fit.cardWidth(money(a.balance, a.currency || "BHD")),
              borderTopWidth: 5,
              borderTopColor: a.color || colors.primary,
            }}
          >
            <Muted>
              {a.icon || "▣"} {a.type}
              {w.state.settings.defaultAccountId === a.id ? " · Default" : ""}
              {a.includeInTotal === false ? " · Excluded from total" : ""}
            </Muted>
            <Heading>{asTyped(a.name)}</Heading>
            <Amount>{money(a.balance, a.currency || "BHD")}</Amount>
            <Muted>
              {a.last4 ? `•••• ${a.last4}` : "Manually tracked account"}
            </Muted>
            <AccountTerms state={w.state} account={a} />
            {(a.rewardRate ?? 0) > 0 ? (
              <Muted>
                {say(
                  "{rate} reward points per currency unit · {points} earned points",
                  {
                    rate: a.rewardRate ?? 0,
                    points: fixed(
                      w.state.transactions
                        .filter((t) => t.accountId === a.id)
                        .reduce((sum, t) => sum + Number(t.rewardPoints || 0), 0),
                      3,
                    ),
                  },
                )}
              </Muted>
            ) : null}
            {a.type === "Loan" ? (
              <Button
                secondary
                onPress={() => open("loanInstallment", null, { loanId: a.id })}
              >
                Schedule installment
              </Button>
            ) : null}
            <Row>
              <Button secondary onPress={() => open("editAccount", a.id)}>
                Edit account
              </Button>
              <Button secondary onPress={() => open("reconcile", a.id)}>
                Reconcile balance
              </Button>
              <Button secondary danger onPress={() => open("deleteAccount", a.id)}>
                Delete account
              </Button>
            </Row>
          </Card>
        ))}
      </Row>
      {!w.state.accounts.length ? (
        <Card>
          <Empty>Add your first account to start tracking your money.</Empty>
        </Card>
      ) : null}
      <Row>
        <Button onPress={() => open("account")}>Add account</Button>
        <Button secondary onPress={() => open("defaultAccount")}>
          Choose default account
        </Button>
        <Button secondary onPress={() => open("transfer")}>
          Record transfer
        </Button>
      </Row>
      <Muted>
        FinancialAdvisor tracks balances manually. Recording a transfer does not
        move real money.
      </Muted>
    </Stack>
  );
}
export function Transactions({ workspace: w, month, open }: Pick<ScreenProps, "workspace" | "month" | "open">) {
  const { colors } = useAppearance();
  const [search, setSearch] = useState(""),
    [type, setType] = useState("all"),
    [account, setAccount] = useState("all"),
    [accountScopes, setAccountScopes] = useState<string[]>([]),
    [limit, setLimit] = useState(50);
  const [advanced, setAdvanced] = useState(false),
    [filters, setFilters] = useState<TransactionFilter>({
      query: "",
      type: "all",
      from: "",
      to: "",
      minimum: "",
      maximum: "",
      payeeId: "",
      label: "",
      pinned: false,
    }),
    [allDates, setAllDates] = useState(false);
  let transactions: Transaction[] = [],
    filterError: string | undefined = "";
  try {
    transactions = filterTransactions(
      w.state,
      {
        ...filters,
        query: search,
        type,
        accountIds: accountScopes.length
          ? accountScopes
          : account === "all"
            ? []
            : [account],
      },
      allDates ? w.state.transactions : monthTransactions(w.state, month),
    );
  } catch (e) {
    filterError = errorMessage(e);
  }
  const updateFilter = <K extends keyof TransactionFilter>(
    name: K,
    value: TransactionFilter[K],
  ) => {
    setFilters((previous) => ({ ...previous, [name]: value }));
    setLimit(50);
  };
  async function pin(id: string) {
    try {
      await w.save("pinTransaction", {}, id);
    } catch (e) {
      w.setMessage(errorMessage(e));
    }
  }
  async function download() {
    try {
      await exportFile(
        transactionCSV(w.state, transactions),
        "text/csv",
        `financial-advisor-${month}.csv`,
      );
    } catch (error) {
      w.setMessage(errorMessage(error));
    }
  }
  return (
    <Card>
      <Row style={{ alignItems: "flex-end" }}>
        <View style={{ flex: 2, minWidth: 180 }}>
          <Field
            label="Search transactions"
            value={search}
            onChange={(value) => {
              setSearch(value);
              setLimit(50);
            }}
          />
        </View>
        <View style={{ flex: 1, minWidth: 150 }}>
          <Field
            label="Transaction type"
            type="select"
            value={type}
            onChange={setType}
            options={[
              { value: "all", label: "All types" },
              "expense",
              "income",
              "transfer",
              "adjustment",
            ]}
          />
        </View>
        <View style={{ flex: 1, minWidth: 150 }}>
          <Field
            label="Transaction account"
            type="select"
            value={account}
            onChange={(value) => {
              setAccount(value);
              setAccountScopes([]);
              setLimit(50);
            }}
            options={[
              { value: "all", label: "All accounts" },
              ...w.state.accounts.map((a) => ({ value: a.id, label: asTyped(a.name) })),
            ]}
          />
        </View>
      </Row>
      <Row>
        <Button secondary onPress={() => setAdvanced(!advanced)}>
          {advanced ? "Hide advanced filters" : "Advanced filters"}
        </Button>
        <Button
          secondary
          onPress={() => {
            setAllDates(!allDates);
            setLimit(50);
          }}
        >
          {allDates ? "Use selected month" : "Search all dates"}
        </Button>
        <Button
          secondary
          onPress={() => {
            setSearch("");
            setType("all");
            setAccount("all");
            setAccountScopes([]);
            setFilters({});
            setAllDates(false);
          }}
        >
          Clear filters
        </Button>
      </Row>
      {advanced ? (
        <Stack>
          <AccountChoices
            state={w.state}
            selected={accountScopes}
            label="Search accounts"
            onChange={(values) => {
              setAccountScopes(values);
              setAccount("all");
              setLimit(50);
            }}
          />
          <Row>
            <Field
              label="Filter from date"
              type="date"
              value={filters.from || ""}
              onChange={(v) => updateFilter("from", v)}
            />
            <Field
              label="Filter to date"
              type="date"
              value={filters.to || ""}
              onChange={(v) => updateFilter("to", v)}
            />
          </Row>
          <Muted>
            {say(
              "Choose Search all dates to search outside the selected reporting month. Amount limits use {currency}.",
              { currency: w.state.settings.base },
            )}
          </Muted>
          <Row>
            <Field
              label="Minimum amount"
              type="number"
              value={filters.minimum || ""}
              onChange={(v) => updateFilter("minimum", v)}
            />
            <Field
              label="Maximum amount"
              type="number"
              value={filters.maximum || ""}
              onChange={(v) => updateFilter("maximum", v)}
            />
            <Field
              label="Filter contact"
              type="select"
              value={filters.payeeId || ""}
              onChange={(v) => updateFilter("payeeId", v)}
              options={[
                { value: "", label: "All contacts" },
                ...w.state.payees.map((p) => ({
                  value: p.id,
                  label: asTyped(p.name),
                })),
              ]}
            />
            <Field
              label="Filter tag"
              type="select"
              value={filters.label || ""}
              onChange={(v) => updateFilter("label", v)}
              options={[
                { value: "", label: "All tags" },
                ...[
                  ...new Set(
                    w.state.transactions.flatMap((t) => t.labels || []),
                  ),
                ].map((name) => ({ value: name, label: asTyped(name) })),
              ]}
            />
          </Row>
          <Button
            secondary
            onPress={() => updateFilter("pinned", !filters.pinned)}
          >
            {filters.pinned ? "Show pinned and unpinned" : "Show pinned only"}
          </Button>
        </Stack>
      ) : null}
      {filterError ? (
        <Label accessibilityRole="alert">{filterError}</Label>
      ) : null}
      <Row style={{ justifyContent: "space-between" }}>
        <Muted>
          {say("{count} transactions · {currency}", {
            count: transactions.length,
            currency: w.state.settings.base,
          })}
        </Muted>
        <Row>
          <Button secondary onPress={() => open("transfer")}>
            Record transfer
          </Button>
          <Button secondary onPress={download}>
            Export CSV
          </Button>
        </Row>
      </Row>
      {transactionGroups(transactions.slice(0, limit)).map((group) => (
        <View key={group.date}>
          <Heading>
            {group.date === "Pinned"
              ? "Pinned"
              : formatDate(group.date, {
                  day: "2-digit",
                  month: "long",
                  year: "numeric",
                })}
          </Heading>
          <TransactionList
            state={w.state}
            transactions={group.transactions}
            open={open}
            onPin={pin}
          />
        </View>
      ))}
      {!transactions.length ? (
        <Empty>No transactions match this view.</Empty>
      ) : null}
      {transactions.length > limit ? (
        <Button secondary onPress={() => setLimit(limit + 50)}>
          Show more transactions
        </Button>
      ) : null}
    </Card>
  );
}
export function Budgets({ workspace: w, month, open }: Pick<ScreenProps, "workspace" | "month" | "open">) {
  const { colors } = useAppearance();
  return (
    <Stack>
      <Row>
        <Button secondary onPress={() => w.navigate("advanced-budgets")}>
          Cycle budgets & weekly allocations
        </Button>
      </Row>
      {w.state.budgets.length ? (
        w.state.budgets.map((b) => {
          const { spent, limit, daysLeft, dailyAllowance } = basicBudgetStats(
              w.state,
              b,
              month,
            ),
            percentage = (spent / limit) * 100;
          return (
            <Card key={b.id} testID="wide-budget">
              <Row style={{ justifyContent: "space-between" }}>
                <Heading style={{ flexGrow: 1, flexShrink: 1, flexBasis: "auto" }}>
                  {categoryName(b.category)}
                  {b.period === "Yearly" ? " · Yearly" : ""}
                </Heading>
                <Label style={styles.amount}>
                  {money(spent)} /{" "}
                  {money(convert(w.state, b.limit, b.currency || "BHD"))}
                </Label>
              </Row>
              <Progress label={categoryName(b.category)} value={percentage} />
              <Muted>
                {say("{count} days left · {amount} per day available", {
                  count: daysLeft,
                  amount: money(dailyAllowance),
                })}
                {percentage >= 100
                  ? " · Budget limit reached"
                  : percentage >= 80
                    ? " · Approaching the budget limit"
                    : ""}
              </Muted>
              <Muted>
                {say("{amount} remaining · {percent}% used", {
                  amount: money(
                    (toFils(convert(w.state, b.limit, b.currency || "BHD")) -
                      toFils(spent)) /
                      1000,
                  ),
                  percent: Math.round(percentage),
                })}
              </Muted>
              <Row>
                <Button
                  secondary
                  danger
                  onPress={() => open("deleteBudget", b.id)}
                >
                  Delete budget
                </Button>
              </Row>
            </Card>
          );
        })
      ) : (
        <Card>
          <Empty>
            Set a monthly budget for a category to keep spending in view.
          </Empty>
        </Card>
      )}
    </Stack>
  );
}
export function Goals({ workspace: w, open }: Pick<ScreenProps, "workspace" | "open">) {
  const fit = useAmountFit();
  return (
    <Row style={{ alignItems: "stretch" }}>
      {w.state.goals.length ? (
        w.state.goals.map((g) => (
          <Card
            key={g.id}
            testID="goal-card"
            style={{
              flexBasis: 285,
              flexGrow: 1,
              flexShrink: 1,
              minWidth: fit.cardWidth(money(g.saved, g.currency || "BHD")),
            }}
          >
            <Muted>ON YOUR HORIZON</Muted>
            <Heading>{asTyped(g.name)}</Heading>
            <Amount>{money(g.saved, g.currency || "BHD")}</Amount>
            <Muted>
              {say("of {amount} · {percent}%", {
                amount: money(g.target, g.currency || "BHD"),
                percent: Math.round((g.saved / g.target) * 100),
              })}
            </Muted>
            <Progress label={asTyped(g.name)} value={(g.saved / g.target) * 100} />
            <Button
              secondary
              label={say("Update {name} progress", { name: g.name })}
              onPress={() => open("fund", g.id)}
            >
              Update progress
            </Button>
            <Row>
              <Button secondary onPress={() => open("editGoal", g.id)}>
                Edit goal
              </Button>
              <Button secondary danger onPress={() => open("deleteGoal", g.id)}>
                Delete goal
              </Button>
            </Row>
          </Card>
        ))
      ) : (
        <Card style={{ flex: 1 }}>
          <Empty>Give your next goal a name and a target.</Empty>
        </Card>
      )}
    </Row>
  );
}

function AccountTerms({ state, account: a }: { state: Workspace; account: Account }) {
  const d = accountDetails(a);
  // Each detail below is computed whenever its branch shows (accountDetails uses the same tests).
  return (
    <Stack style={{ gap: 5 }}>
      {(a.apr ?? 0) > 0 ? (
        <Muted>
          {say("APR: {rate}% · Estimated annual interest: {amount}", {
            rate: a.apr ?? 0,
            amount: money(must(d.annualInterest, "annual interest"), a.currency),
          })}
        </Muted>
      ) : null}
      {(a.limit ?? 0) > 0 ? (
        <Muted>
          {say("Credit utilization: {percent}% of {amount}", {
            percent: fixed(must(d.utilization, "utilization"), 1),
            amount: money(must(a.limit, "credit limit"), a.currency),
          })}
        </Muted>
      ) : null}
      {(a.cost ?? 0) > 0 ? (
        <Muted>
          {say("Cost basis: {cost} · Gain: {gain}", {
            cost: money(must(a.cost, "cost basis"), a.currency),
            gain: money(must(d.valuation, "valuation"), a.currency),
          })}
        </Muted>
      ) : null}
      {a.maturity ? (
        <Muted>
          {say("Maturity: {date} · {count} days", {
            date: formatDate(a.maturity),
            count: d.daysRemaining ?? "",
          })}
        </Muted>
      ) : null}
      {a.type === "Fixed deposit" && d.maturityValue ? (
        <>
          <Progress value={must(d.termProgress, "term progress")} />
          <Muted>
            {say("Term completed: {percent}% · Estimated maturity: {amount}", {
              percent: fixed(must(d.termProgress, "term progress"), 1),
              amount: money(d.maturityValue, a.currency),
            })}
          </Muted>
          <Muted>
            Simple interest, actual/365. Estimate only; balances are unchanged.
          </Muted>
        </>
      ) : null}
      {a.type === "Loan" && (a.loanOriginal ?? 0) > 0 ? (
        <>
          <Progress
            value={(1 - Math.max(0, -a.balance) / must(a.loanOriginal, "loan amount")) * 100}
          />
          <Muted>
            {say("Original loan: {amount} · {count} estimated payments remaining", {
              amount: money(must(a.loanOriginal, "loan amount"), a.currency),
              count: d.paymentsRemaining || "—",
            })}
          </Muted>
        </>
      ) : null}
      <Muted>
        {say("{count} recorded transactions", {
          count: state.transactions.filter(
            (t) => t.accountId === a.id || t.toAccountId === a.id,
          ).length,
        })}
      </Muted>
    </Stack>
  );
}
