import React, { useMemo, useState } from "react";
import { useAppearance } from "./appearance.tsx";
import { Body, Button, Columns, Empty, Hero, Muted, Section } from "./ui.tsx";
import ListRow from "./ListRow.tsx";
import MonthPicker, { monthName } from "./MonthPicker.tsx";
import { useGrowing } from "./kit/growing.ts";
import type { MenuItem } from "./kit/contracts.ts";
import type { IconName } from "./kit/iconNames.ts";
import { fullDate, total } from "./plans.ts";
import { recurringForecast } from "../domain/cycles.ts";
import type { ForecastRow } from "../domain/cycles.ts";
import { recordValue } from "../domain/model.ts";
import { bahrainDate, formatMoney as money, toFils } from "../locale.ts";
import { everyFew, frequencies } from "../planning.ts";
import { asTyped, fixed, say } from "../sentences.ts";
import type { ScreenProps } from "./screenTypes.ts";
import { planIcon } from "./planKinds.ts";
import type { Frequency, Recurring, Transaction, Workspace } from "../domain/types.ts";
const planSalary = { draft: { type: "income", isSalary: "yes", category: "Income" } };
type Source = {
  /** The form that changes it. */
  form: string;
  icon: IconName;
  frequency: Frequency;
  interval?: number;
  /** What is paid each time, where that is one amount. */
  amount?: number;
};
/** The schedule, plan or debt a row of the forecast is about. */
function sourceOf(state: Workspace, row: ForecastRow): Source {
  if ("status" in row) {
    const same = ({ id }: { id: string }) => id === row.id,
      subscription = state.subscriptions.find(same),
      plan = subscription ?? state.installments.find(same);
    return {
      form: subscription ? "subscription" : "installment",
      icon: subscription ? "subscriptions" : "installments",
      frequency: plan?.frequency ?? "monthly",
      interval: plan?.interval,
      amount: subscription?.amount,
    };
  }
  if ("balance" in row) return { form: "editDebt", icon: "debts", frequency: "monthly" };
  return {
    form: "recurring",
    icon: planIcon("recurring", row.type),
    frequency: row.frequency,
    amount: row.amount,
  };
}
export function Forecast({ workspace: w, open }: Pick<ScreenProps, "workspace" | "open">) {
  const { colors, t } = useAppearance(),
    f = recurringForecast(w.state);
  const inOrder = [...f.rows].sort((a, b) => b.value - a.value),
    income = inOrder.filter((row) => row.type === "income"),
    commitments = inOrder.filter((row) => row.type !== "income"),
    shown = useGrowing(commitments.length);
  if (!f.rows.length)
    return (
      <Section>
        <Empty
          icon="forecast"
          title="Nothing planned yet"
          action={{ label: "Plan a bill", onPress: () => open("recurring") }}
        >
          Add your salary and your regular bills, and see what is left of a month before it starts.
        </Empty>
      </Section>
    );
  const list = (rows: ForecastRow[]) =>
    rows.map((row) => {
      const { form, icon, frequency, interval = 1, amount } = sourceOf(w.state, row),
        often =
          interval > 1 ? say(everyFew[frequency], { count: interval }) : t(frequencies[frequency]),
        // Once a month, the amount is the one beside it.
        monthly = frequency === "monthly" && interval === 1;
      return (
        <ListRow
          key={`${form}-${row.id}`}
          icon={icon}
          color={row.type === "income" ? colors.income : undefined}
          title={asTyped(row.name)}
          subtitle={
            monthly || amount === undefined
              ? often
              : `${money(amount, row.currency || "BHD")} · ${often}`
          }
          value={money(row.value)}
          tone={row.type === "income" ? "income" : undefined}
          says="Edit"
          chevron
          onPress={() => open(form, row.id)}
        />
      );
    });
  return (
    <Body>
      <Hero
        label={f.remaining < 0 ? "Short each month by" : "Left each month after commitments"}
        value={money(Math.abs(f.remaining))}
        facts={[
          { label: "Income", value: money(f.income) },
          { label: "Commitments", value: money(f.expenses) },
          ...(f.income
            ? [
                {
                  label: "Income committed",
                  value: say("{percent}%", { percent: fixed(f.percent, 1) }),
                },
              ]
            : []),
        ]}
      />
      <Columns>
        <Section title="Income">
          {income.length ? (
            list(income)
          ) : (
            <ListRow
              icon="salary"
              title="Add your salary"
              subtitle="Then you see how much of it is already committed."
              chevron
              onPress={() => open("recurring", null, planSalary)}
            />
          )}
        </Section>
        {commitments.length ? (
          <Section title="Commitments">{list(commitments.slice(0, shown))}</Section>
        ) : null}
      </Columns>
      <Muted>
        Amounts are what each one comes to in a month. Transfers between your accounts count as
        commitments. Payments you already recorded are not part of this.
      </Muted>
    </Body>
  );
}
/** Income by the salary month it was given, the latest month first. */
function salaryMonths(state: Workspace) {
  const months = new Map<string, Transaction[]>(),
    without: Transaction[] = [];
  for (const t of state.transactions)
    if (t.type === "income") {
      if (!t.salaryMonth) without.push(t);
      else months.set(t.salaryMonth, [...(months.get(t.salaryMonth) ?? []), t]);
    }
  const newest = (a: Transaction, b: Transaction) => b.date.localeCompare(a.date);
  return {
    without: without.sort(newest),
    months: [...months]
      .map(([month, rows]) => ({
        month,
        rows: rows.sort(newest),
        sum: total(rows.map((t) => toFils(recordValue(state, t)))),
      }))
      .sort((a, b) => b.month.localeCompare(a.month)),
  };
}
export function Salary({
  workspace: w,
  open,
  month,
}: Pick<ScreenProps, "workspace" | "open" | "month">) {
  const { colors } = useAppearance(),
    { state } = w,
    today = bahrainDate(),
    [selected, setSelected] = useState(month);
  const { months, without } = useMemo(() => salaryMonths(state), [state]),
    chosen = months.find((one) => one.month === selected),
    history = months.filter((one) => one.month !== selected),
    shown = useGrowing(without.length, 12),
    schedules = state.recurring
      .filter((r) => r.type === "income" && r.isSalary)
      .sort(
        (a, b) => Number(a.paused ?? false) - Number(b.paused ?? false) ||
          a.nextDue.localeCompare(b.nextDue),
      ),
    next = schedules.find((r) => !r.paused);
  const accountName = (id: string) =>
      asTyped(state.accounts.find((account) => account.id === id)?.name ?? ""),
    record = (r: Recurring) => open("record", r.id, { draft: { salaryMonth: selected } }),
    assign = (t: Transaction) =>
      open("salaryLink", t.id, { draft: { salaryMonth: t.salaryMonth || t.date.slice(0, 7) } });
  const received = (t: Transaction, says: string, onPress: () => void, menu: MenuItem[]) => (
    <ListRow
      key={t.id}
      icon="in"
      color={colors.income}
      title={asTyped(t.name)}
      name={t.name}
      subtitle={`${fullDate(t.date)} · ${accountName(t.accountId)}`}
      value={`+${money(t.amount, t.currency || "BHD")}`}
      tone="income"
      says={says}
      onPress={onPress}
      menu={menu}
    />
  );
  return (
    <Body>
      <MonthPicker month={selected} setMonth={setSelected} />
      <Hero
        label={say("Received for {month}", { month: monthName(selected) })}
        value={money(chosen?.sum ?? 0)}
        facts={
          next
            ? [
                { label: "Next salary", value: money(next.amount, next.currency || "BHD") },
                { label: "Due on", value: fullDate(next.nextDue) },
              ]
            : []
        }
      />
      <Columns>
        <Body>
          <Section
            title="Received"
            action={
              <Button
                quiet
                icon="add"
                label="Record other income"
                onPress={() =>
                  open("transaction", null, {
                    draft: { type: "income", category: "Income", salaryMonth: selected },
                  })
                }
              >
                Add
              </Button>
            }
          >
            {chosen ? (
              chosen.rows.map((t) =>
                received(t, "Edit", () => open("editTransaction", t.id), [
                  {
                    id: "edit",
                    label: "Edit",
                    icon: "edit",
                    onPress: () => open("editTransaction", t.id),
                  },
                  {
                    id: "month",
                    label: "Change salary month",
                    icon: "calendar",
                    onPress: () => assign(t),
                  },
                ]),
              )
            ) : (
              <ListRow
                icon="salary"
                title="Nothing received for this month yet"
                subtitle={
                  schedules.length
                    ? "Record your salary below when it arrives."
                    : "Plan your salary, and record it here each time it arrives."
                }
              />
            )}
          </Section>
          <Section title="Schedules">
            {schedules.length ? (
              schedules.map((r) => {
                const late = !r.paused && r.nextDue < today,
                  edit = () => open("recurring", r.id);
                return (
                  <ListRow
                    key={r.id}
                    icon="salary"
                    color={r.paused ? colors.muted : undefined}
                    title={asTyped(r.name)}
                    name={r.name}
                    subtitle={
                      <Muted style={late && { color: colors.attention, fontWeight: "600" }}>
                        {r.paused
                          ? "Paused"
                          : say(late ? "Was due {date}" : "Next due: {date}", {
                              date: fullDate(r.nextDue),
                            })}
                      </Muted>
                    }
                    value={money(r.amount, r.currency || "BHD")}
                    note={frequencies[r.frequency]}
                    tone={r.paused ? "muted" : undefined}
                    says={r.paused ? "Edit schedule" : "Record salary"}
                    onPress={r.paused ? edit : () => record(r)}
                    menu={[
                      ...(r.paused
                        ? []
                        : [
                            {
                              id: "record",
                              label: "Record salary",
                              icon: "check" as const,
                              onPress: () => record(r),
                            },
                          ]),
                      { id: "edit", label: "Edit schedule", icon: "edit", onPress: edit },
                      {
                        id: "pause",
                        label: r.paused ? "Resume" : "Pause",
                        icon: r.paused ? "resume" : "pause",
                        onPress: () => void w.toggle("pause", r.id),
                      },
                      {
                        id: "delete",
                        label: "Delete schedule",
                        icon: "delete",
                        danger: true,
                        onPress: () => open("deleteSchedule", r.id),
                      },
                    ]}
                  />
                );
              })
            ) : (
              <ListRow
                icon="calendar"
                title="Plan salary"
                subtitle="Its amount and day are then ready each time you record it."
                chevron
                onPress={() => open("recurring", null, planSalary)}
              />
            )}
          </Section>
        </Body>
        {history.length || without.length ? (
          <Body>
            {history.length ? (
              <Section title="History">
                {history.map((one) => (
                  <ListRow
                    key={one.month}
                    title={monthName(one.month)}
                    value={money(one.sum)}
                    chevron
                    onPress={() => setSelected(one.month)}
                  />
                ))}
              </Section>
            ) : null}
            {without.length ? (
              <Section
                title="Other income"
                footer="Press one to count it as the salary of a month. Balances stay the same."
              >
                {without
                  .slice(0, shown)
                  .map((t) =>
                    received(t, "Assign month", () => assign(t), [
                      {
                        id: "assign",
                        label: "Assign month",
                        icon: "calendar",
                        onPress: () => assign(t),
                      },
                      {
                        id: "edit",
                        label: "Edit",
                        icon: "edit",
                        onPress: () => open("editTransaction", t.id),
                      },
                    ]),
                  )}
              </Section>
            ) : null}
          </Body>
        ) : null}
      </Columns>
    </Body>
  );
}
