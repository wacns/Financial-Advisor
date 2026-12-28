import React, { useState } from "react";
import { View } from "react-native";
import Field from "./Field";
import {
  Amount,
  Button,
  Card,
  Empty,
  Heading,
  Label,
  Muted,
  Row,
  Stack,
  Progress,
  Stat,
} from "./ui.tsx";
import { useAppearance } from "./appearance.tsx";
import { formatMoney as money, formatDate, bahrainDate } from "../locale.ts";
import { asTyped, say } from "../sentences.ts";
import { convert } from "../domain/model.ts";
import { contactSummary } from "../domain/organizing.ts";
import {
  commitmentStats,
  commitmentCalendar,
  commitmentDue,
  installmentAmount,
} from "../domain/commitments.ts";
import { TransactionList } from "./FinancialScreens.tsx";
import type { ScreenProps } from "./screenTypes.ts";
import type { CommitmentRef } from "../domain/commitments.ts";
import type { CommitmentKind } from "../domain/types.ts";
import { field, must } from "../guards.ts";
import { errorMessage } from "../guards.ts";
export { AccountChoices } from "./AccountChoices.tsx";
export function Contacts({ workspace: w, open }: Pick<ScreenProps, "workspace" | "open">) {
  const [search, setSearch] = useState(""),
    [role, setRole] = useState("all"),
    [expanded, setExpanded] = useState("");
  const rows = w.state.payees.filter(
    (p) =>
      (role === "all" || p.role === role || p.role === "both") &&
      p.name.toLowerCase().includes(search.toLowerCase()),
  );
  return (
    <Stack>
      <Row style={{ alignItems: "flex-end" }}>
        <Button onPress={() => open("payee")}>New payee or payer</Button>
        <Field label="Search contacts" value={search} onChange={setSearch} />
        <Field
          label="Contact direction"
          type="select"
          value={role}
          onChange={setRole}
          options={[
            { value: "all", label: "All contacts" },
            { value: "payee", label: "Payees" },
            { value: "payer", label: "Payers" },
          ]}
        />
      </Row>
      {rows.map((p) => {
        const stats = contactSummary(w.state, p.id);
        return (
          <Card key={p.id} testID="contact-card">
            <Row style={{ justifyContent: "space-between" }}>
              <Heading>{asTyped(p.name)}</Heading>
              <Muted>{p.role}</Muted>
            </Row>
            {p.note ? <Muted>{asTyped(p.note)}</Muted> : null}
            <Row>
              <Label>{say("Paid: {amount}", { amount: money(stats.expenses) })}</Label>
              <Label>{say("Received: {amount}", { amount: money(stats.income) })}</Label>
              <Muted>{say("{count} transactions", { count: stats.rows.length })}</Muted>
            </Row>
            <Row>
              <Button secondary onPress={() => open("payee", p.id)}>
                Edit contact
              </Button>
              <Button
                secondary
                onPress={() => setExpanded(expanded === p.id ? "" : p.id)}
              >
                View contact transactions
              </Button>
              <Button secondary danger onPress={() => open("deletePayee", p.id)}>
                Delete contact
              </Button>
            </Row>
            {expanded === p.id ? (
              <TransactionList
                state={w.state}
                transactions={stats.rows}
                open={open}
              />
            ) : null}
          </Card>
        );
      })}
      {!rows.length ? (
        <Card>
          <Empty>
            Add the people or businesses you pay and receive money from. Link
            them when reviewing a transaction.
          </Empty>
        </Card>
      ) : null}
    </Stack>
  );
}
export function Tags({ workspace: w, open }: Pick<ScreenProps, "workspace" | "open">) {
  const [expanded, setExpanded] = useState("");
  const names = [
    ...new Set([
      ...w.state.tags.map((t) => t.name),
      ...w.state.transactions.flatMap((t) => t.labels || []),
    ]),
  ];
  return (
    <Stack>
      <Row>
        <Button onPress={() => open("tag")}>New tag</Button>
      </Row>
      <Muted>
        Use up to five tags per transaction. Existing free-text labels appear
        here too.
      </Muted>
      {names.map((name) => {
        const tag = w.state.tags.find((t) => t.name === name),
          rows = w.state.transactions.filter((t) => t.labels?.includes(name));
        return (
          <Card key={name}>
            <Row style={{ justifyContent: "space-between" }}>
              <Heading>{asTyped(name)}</Heading>
              <View
                style={{
                  height: 18,
                  width: 18,
                  borderRadius: 9,
                  backgroundColor: tag?.color || "#214b39",
                }}
              />
            </Row>
            <Muted>{say("{count} linked transactions", { count: rows.length })}</Muted>
            <Row>
              {tag ? (
                <>
                  <Button secondary onPress={() => open("tag", tag.id)}>
                    Edit tag
                  </Button>
                  <Button secondary danger onPress={() => open("deleteTag", tag.id)}>
                    Delete tag
                  </Button>
                </>
              ) : (
                <Button secondary onPress={() => open("tag", null, { name })}>
                  Customize tag
                </Button>
              )}
              <Button
                secondary
                onPress={() => setExpanded(expanded === name ? "" : name)}
              >
                View tagged transactions
              </Button>
            </Row>
            {expanded === name ? (
              <TransactionList
                state={w.state}
                transactions={rows}
                open={open}
              />
            ) : null}
          </Card>
        );
      })}
      {!names.length ? (
        <Card>
          <Empty>
            Create tags for trips, households, work or any purpose that matters
            to you.
          </Empty>
        </Card>
      ) : null}
    </Stack>
  );
}
function Plans({
  workspace: w,
  open,
  kind,
  month,
}: Pick<ScreenProps, "workspace" | "open" | "month"> & { kind: CommitmentKind }) {
  const [status, setStatus] = useState("active"),
    [search, setSearch] = useState(""),
    [expanded, setExpanded] = useState(""),
    [view, setView] = useState("list"),
    [calendarMonth, setCalendarMonth] = useState(
      month || bahrainDate().slice(0, 7),
    );
  const isInstallment = kind === "installment",
    // Each plan is paired with its kind, so the installment and subscription branches below can
    // read their own fields. ref.kind is "installment" exactly when isInstallment is true.
    plans: CommitmentRef[] = isInstallment
      ? w.state.installments.map((plan) => ({ kind: "installment" as const, plan }))
      : w.state.subscriptions.map((plan) => ({ kind: "subscription" as const, plan }));
  const rows = plans.filter(
    ({ plan: p }) =>
      (status === "all" || p.status === status) &&
      `${p.name} ${p.provider}`.toLowerCase().includes(search.toLowerCase()),
  );
  const active = plans.filter(({ plan: p }) => p.status === "active");
  const total = active.reduce((n, { plan: p }) => {
    const stats = commitmentStats(w.state, p, kind);
    return (
      n +
      convert(
        w.state,
        isInstallment ? stats.remaining : stats.monthly,
        p.currency,
      )
    );
  }, 0);
  async function action(name: string, id: string) {
    try {
      await w.save(name, {}, id);
    } catch (e) {
      w.setMessage(errorMessage(e));
    }
  }
  const calendar = commitmentCalendar(w.state, calendarMonth).filter(
    (row) => row.kind === kind,
  );
  return (
    <Stack>
      <Row style={{ alignItems: "stretch" }}>
        <Stat
          title={
            isInstallment
              ? "REMAINING INSTALLMENTS"
              : "MONTHLY SUBSCRIPTION EQUIVALENT"
          }
          value={money(total)}
          note={
            isInstallment
              ? "Scheduled principal still unpaid; no new debt is posted."
              : "Annualized active plans, converted to reporting currency."
          }
        />
        <Stat title="ACTIVE PLANS" value={active.length} />
      </Row>
      <Row style={{ alignItems: "flex-end" }}>
        <Button onPress={() => open(kind)}>
          {isInstallment ? "New installment" : "New subscription"}
        </Button>
        <Field
          label={isInstallment ? "Search installments" : "Search subscriptions"}
          value={search}
          onChange={setSearch}
        />
        <Field
          label="Plan status"
          type="select"
          value={status}
          onChange={setStatus}
          options={["active", "paused", "cancelled", "all"]}
        />
        <Field
          label="Plan view"
          type="select"
          value={view}
          onChange={setView}
          options={["list", "calendar"]}
        />
      </Row>
      {view === "calendar" ? (
        <Card>
          <Heading>
            {isInstallment ? "Installment calendar" : "Subscription calendar"}
          </Heading>
          <Field
            label="Plan calendar month"
            type="month"
            value={calendarMonth}
            onChange={(v) => {
              if (/^\d{4}-\d{2}$/.test(v)) setCalendarMonth(v);
            }}
          />
          {calendar.length ? (
            calendar.map((row) => (
              <Row
                key={`${row.key}-${row.status}`}
                style={{ justifyContent: "space-between" }}
              >
                <Label>
                  {row.date} · {asTyped(row.name)}
                </Label>
                <Muted>{row.status}</Muted>
                <Label>{money(row.amount, row.currency)}</Label>
                {row.status === "due" ? (
                  <Button
                    secondary
                    onPress={() => open(`${kind}Payment`, row.id)}
                  >
                    Record payment
                  </Button>
                ) : null}
              </Row>
            ))
          ) : (
            <Empty>No payments in this month.</Empty>
          )}
          <Muted>Projected occurrences never change balances.</Muted>
        </Card>
      ) : (
        rows.map((ref) => {
          const p = ref.plan;
          const stats = commitmentStats(w.state, p, kind);
          // Only subscriptions set a trial end; read it the way p.trialEnds did for any plan.
          const trialEnds = field(p, "trialEnds");
          return (
            <Card key={p.id} testID={`${kind}-card`}>
              <Row style={{ justifyContent: "space-between" }}>
                <View style={{ flex: 1 }}>
                  <Muted>
                    {p.provider ? asTyped(p.provider) : "PERSONAL PLAN"} · {p.status}
                  </Muted>
                  <Heading>{asTyped(p.name)}</Heading>
                </View>
                <Amount size={24}>
                  {money(
                    ref.kind === "installment" ? ref.plan.total : ref.plan.amount,
                    p.currency,
                  )}
                </Amount>
              </Row>
              {ref.kind === "installment" ? (
                <>
                  <Progress
                    label={asTyped(p.name)}
                    value={(p.payments.length / ref.plan.count) * 100}
                  />
                  <Muted>
                    {say(
                      "{number} / {count} paid · {paid} paid · {remaining} remaining",
                      {
                        number: p.payments.length,
                        count: ref.plan.count,
                        paid: money(stats.paid, p.currency),
                        // Installment stats always carry a remaining amount.
                        remaining: money(
                          must(stats.remaining, "remaining amount"),
                          p.currency,
                        ),
                      },
                    )}
                  </Muted>
                </>
              ) : (
                <Muted>
                  {say("{repeat} · {amount} / month equivalent", {
                    repeat: say(`Every {count} ${ref.plan.frequency}` as const, {
                      count: ref.plan.interval,
                    }),
                    amount: money(stats.monthly, p.currency),
                  })}
                </Muted>
              )}
              <Label>
                {stats.complete
                  ? "All installments paid"
                  : say(
                      stats.overdue
                        ? "Overdue: {date} · {amount}"
                        : "Next payment: {date} · {amount}",
                      {
                        date: formatDate(stats.due, {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                        }),
                        amount: money(stats.amount, p.currency),
                      },
                    )}
              </Label>
              {trialEnds ? (
                <Muted>
                  {say("Trial ends: {date}", {
                    date: formatDate(String(trialEnds), {
                      day: "2-digit",
                      month: "short",
                      year: "numeric",
                    }),
                  })}
                </Muted>
              ) : null}
              {p.note ? <Muted>{asTyped(p.note)}</Muted> : null}
              <Row>
                <Button
                  disabled={stats.complete || p.status !== "active" || w.saving}
                  onPress={() => open(`${kind}Payment`, p.id)}
                >
                  {isInstallment
                    ? "Record installment payment"
                    : "Record subscription payment"}
                </Button>
                <Button secondary onPress={() => open(kind, p.id)}>
                  Edit plan
                </Button>
                {!isInstallment ? (
                  <Button
                    secondary
                    disabled={w.saving}
                    onPress={() =>
                      action(
                        p.status === "active"
                          ? "pauseSubscription"
                          : "resumeSubscription",
                        p.id,
                      )
                    }
                  >
                    {p.status === "active" ? "Pause" : "Resume"}
                  </Button>
                ) : null}
                {!isInstallment && p.status !== "cancelled" ? (
                  <Button
                    secondary
                    onPress={() => action("cancelSubscription", p.id)}
                  >
                    Cancel renewal
                  </Button>
                ) : null}
                <Button
                  secondary
                  onPress={() => setExpanded(expanded === p.id ? "" : p.id)}
                >
                  Schedule & payment history
                </Button>
                {!p.payments.length ? (
                  <Button
                    secondary
                    danger
                    onPress={() =>
                      open(
                        isInstallment
                          ? "deleteInstallment"
                          : "deleteSubscription",
                        p.id,
                      )
                    }
                  >
                    Delete plan
                  </Button>
                ) : null}
              </Row>
              {expanded === p.id ? (
                <Stack>
                  <Heading>Payment history</Heading>
                  {p.payments.length ? (
                    p.payments.map((payment) => (
                      <Row
                        key={payment.id}
                        style={{ justifyContent: "space-between" }}
                      >
                        <Label>
                          #{payment.index + 1} · {payment.date}
                        </Label>
                        <Label>{money(payment.amount, p.currency)}</Label>
                        <Muted>
                          {payment.method === "manual"
                            ? "Marked paid — no transaction"
                            : "Expense recorded"}
                        </Muted>
                        {payment.transactionId ? (
                          <Button
                            secondary
                            onPress={() =>
                              open("deleteTransaction", payment.transactionId)
                            }
                          >
                            Reverse payment
                          </Button>
                        ) : null}
                      </Row>
                    ))
                  ) : (
                    <Empty>No payments yet.</Empty>
                  )}
                  {ref.kind === "installment" ? (
                    <>
                      <Heading>Upcoming installments</Heading>
                      {Array.from({ length: ref.plan.count }, (_, index) => index)
                        .filter(
                          (index) =>
                            !p.payments.some(
                              (payment) => payment.index === index,
                            ),
                        )
                        .slice(0, 12)
                        .map((index) => (
                          <Row
                            key={index}
                            style={{ justifyContent: "space-between" }}
                          >
                            <Label>
                              #{index + 1} · {commitmentDue(p, index)}
                            </Label>
                            <Label>
                              {money(installmentAmount(ref.plan, index), p.currency)}
                            </Label>
                          </Row>
                        ))}
                      {ref.plan.count - stats.index > 12 ? (
                        <Muted>Showing the next 12 payments.</Muted>
                      ) : null}
                    </>
                  ) : null}
                </Stack>
              ) : null}
            </Card>
          );
        })
      )}
      {view === "list" && !rows.length ? (
        <Card>
          <Empty>
            {isInstallment
              ? "No installments match this view. Create a plan to track its next payment and history."
              : "No subscriptions match this view. Create a plan to track its next payment and history."}
          </Empty>
        </Card>
      ) : null}
    </Stack>
  );
}
export const Subscriptions = (props: ScreenProps) => (
  <Plans {...props} kind="subscription" />
);
export const Installments = (props: ScreenProps) => <Plans {...props} kind="installment" />;
