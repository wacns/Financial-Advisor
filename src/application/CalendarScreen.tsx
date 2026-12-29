import React, { useMemo, useState } from "react";
import { Platform, StyleSheet, View, useWindowDimensions } from "react-native";
import { useAppearance } from "./appearance.tsx";
import type { Colors } from "./appearance.tsx";
import { Body, Button, Card, Columns, Hero, Label, Muted, Section } from "./ui.tsx";
import type { Fact } from "./ui.tsx";
import DueLine from "./DueLine.tsx";
import ListRow from "./ListRow.tsx";
import Press from "./kit/Press";
import type { IconName } from "./kit/iconNames.ts";
import { paymentForm } from "./planKinds.ts";
import { costOf, fullDate, incomeOf, total } from "./plans.ts";
import { bahrainDate, formatDate, formatMoney as money } from "../locale.ts";
import { dueStatus } from "../planning.ts";
import { calendarEntries, shiftMonth } from "../reports.ts";
import { asTyped, say } from "../sentences.ts";
import { radius, space, touch, type } from "./theme.ts";
import type { CalendarEntry } from "../reports.ts";
import type { OpenForm, ScreenProps } from "./screenTypes.ts";
import type { Workspace } from "../domain/types.ts";
type CalendarProps = Pick<ScreenProps, "workspace" | "month" | "setMonth" | "open">;
const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
/** What the dots under a day stand for, in the order they are drawn. */
const marks = ["late", "due", "income", "recorded"] as const;
type Mark = (typeof marks)[number];
const markNames: Record<Mark, string> = {
  late: "Overdue",
  due: "To pay",
  income: "Income",
  recorded: "Recorded",
};
const markColor = (mark: Mark, colors: Colors) =>
  ({
    late: colors.danger,
    due: colors.accent,
    income: colors.income,
    recorded: colors.muted,
  })[mark];
function markOf(entry: CalendarEntry, today: string): Mark {
  if (entry.status === "recorded") return "recorded";
  if (entry.type === "income") return "income";
  return entry.status === "due" && entry.date < today ? "late" : "due";
}
/** A recorded loan installment is a transfer that only its schedule tells from any other. */
const costOfEntry = (state: Workspace, entry: CalendarEntry) =>
  costOf(
    state,
    entry.kind === "transaction" && entry.type === "transfer"
      ? {
          ...entry,
          loanInstallment: state.recurring.some(
            (r) => r.id === entry.recurringId && r.loanInstallment,
          ),
        }
      : entry,
  );
export function Calendar({ workspace: w, month, setMonth, open }: CalendarProps) {
  const { state } = w,
    today = bahrainDate(),
    [selected, setSelected] = useState("");
  const entries = useMemo(() => calendarEntries(state, month), [state, month]);
  const byDay = new Map<string, CalendarEntry[]>();
  for (const entry of entries) byDay.set(entry.date, [...(byDay.get(entry.date) ?? []), entry]);
  const date = selected.startsWith(month)
    ? selected
    : today.startsWith(month)
      ? today
      : (entries[0]?.date ?? `${month}-01`);
  const sum = (
      of: (state: Workspace, entry: CalendarEntry) => number,
      has: (entry: CalendarEntry) => boolean,
    ) => total(entries.filter(has).map((entry) => of(state, entry))),
    recorded = (entry: CalendarEntry) => entry.status === "recorded",
    waiting = (entry: CalendarEntry) => entry.status !== "recorded",
    paid = sum(costOfEntry, recorded),
    income = sum(incomeOf, waiting);
  const facts: Fact[] = [];
  if (paid) facts.push({ label: "Already paid", value: money(paid) });
  if (income) facts.push({ label: "Income expected", value: money(income) });
  return (
    <Body>
      <Hero label="Due this month" value={money(sum(costOfEntry, waiting))} facts={facts} />
      <Columns>
        <Month month={month} chosen={date} today={today} byDay={byDay} choose={setSelected} />
        <Day
          date={date}
          today={today}
          // What is still to do comes first.
          entries={[...(byDay.get(date) ?? [])].sort(
            (a, b) => Number(recorded(a)) - Number(recorded(b)),
          )}
          open={open}
          toToday={() => {
            setMonth(today.slice(0, 7));
            setSelected(today);
          }}
        />
      </Columns>
      <Muted>
        Future occurrences are projections. Balances change only when you record a payment.
      </Muted>
    </Body>
  );
}
function Month({
  month,
  chosen,
  today,
  byDay,
  choose,
}: {
  month: string;
  chosen: string;
  today: string;
  byDay: Map<string, CalendarEntry[]>;
  choose: (date: string) => void;
}) {
  const { colors } = useAppearance(),
    narrow = useWindowDimensions().width < 350;
  const first = new Date(`${month}-01T12:00:00Z`),
    days = Math.round(
      (new Date(`${shiftMonth(month, 1)}-01T12:00:00Z`).getTime() - first.getTime()) / 86400000,
    );
  const present = marks.filter((mark) =>
    [...byDay.values()].some((day) => day.some((entry) => markOf(entry, today) === mark)),
  );
  return (
    <Card style={[styles.month, narrow && styles.edgeToEdge]}>
      <View style={styles.week}>
        {weekdays.map((day) => (
          <View key={day} style={styles.weekday}>
            <Muted style={type.caption}>{day}</Muted>
          </View>
        ))}
      </View>
      <View testID="calendar-grid" style={styles.week}>
        {Array.from({ length: first.getUTCDay() }, (_, i) => (
          <View key={`empty-${i}`} style={styles.cell} />
        ))}
        {Array.from({ length: days }, (_, i) => {
          const date = `${month}-${String(i + 1).padStart(2, "0")}`;
          return (
            <DayCell
              key={date}
              date={date}
              chosen={date === chosen}
              today={today}
              entries={byDay.get(date) ?? []}
              choose={choose}
            />
          );
        })}
      </View>
      {present.length ? (
        <View style={styles.legend}>
          {present.map((mark) => (
            <View key={mark} style={styles.key}>
              <View style={[styles.dot, { backgroundColor: markColor(mark, colors) }]} />
              <Muted style={type.caption}>{markNames[mark]}</Muted>
            </View>
          ))}
        </View>
      ) : null}
    </Card>
  );
}
function DayCell({
  date,
  chosen,
  today,
  entries,
  choose,
}: {
  date: string;
  chosen: boolean;
  today: string;
  entries: CalendarEntry[];
  choose: (date: string) => void;
}) {
  const { colors } = useAppearance(),
    now = date === today,
    count = entries.length,
    shown = marks.filter((mark) => entries.some((entry) => markOf(entry, today) === mark));
  const name = count
    ? say(count === 1 ? "{date}, {count} payment" : "{date}, {count} payments", {
        date: fullDate(date),
        count,
      })
    : fullDate(date);
  return (
    <Press
      accessibilityRole="button"
      accessibilityLabel={now ? say("Today, {day}", { day: name }) : name}
      accessibilityState={{ selected: chosen }}
      {...(Platform.OS === "web" ? { "aria-pressed": chosen } : {})}
      testID={`calendar-${date}`}
      feel="select"
      give={1}
      onPress={() => choose(date)}
      style={({ hovered }) => [styles.cell, hovered && !chosen && { backgroundColor: colors.soft }]}
    >
      <View
        style={[
          styles.number,
          chosen && { backgroundColor: colors.action },
          now && !chosen && { borderColor: colors.tint },
        ]}
      >
        <Label
          style={[
            type.rowAmount,
            {
              color: chosen ? colors.onAction : now ? colors.tint : colors.ink,
              fontWeight: chosen || now ? "700" : "500",
            },
          ]}
        >
          {formatDate(date, { day: "numeric" })}
        </Label>
      </View>
      <View style={styles.dots}>
        {shown.map((mark) => (
          <View key={mark} style={[styles.dot, { backgroundColor: markColor(mark, colors) }]} />
        ))}
      </View>
    </Press>
  );
}
/** What an entry is, in one word and one icon. */
function kindOf(entry: CalendarEntry): { name: string; icon: IconName } {
  if (entry.kind === "subscription") return { name: "Subscription", icon: "subscriptions" };
  if (entry.kind === "installment") return { name: "Installment", icon: "installments" };
  if (entry.kind === "debt" || (entry.kind === "transaction" && entry.debtId))
    return { name: "Debt", icon: "debts" };
  if (entry.type === "income") return { name: "Income", icon: "salary" };
  if (entry.type === "transfer") return { name: "Transfer", icon: "transfer" };
  return { name: "Bill", icon: "bills" };
}
function Day({
  date,
  today,
  entries,
  open,
  toToday,
}: {
  date: string;
  today: string;
  entries: CalendarEntry[];
  open: OpenForm;
  toToday: () => void;
}) {
  return (
    <Section
      title={formatDate(date, { weekday: "long", day: "numeric", month: "long" })}
      testID="day-agenda"
      action={
        date === today ? null : (
          <Button quiet onPress={toToday}>
            Today
          </Button>
        )
      }
    >
      {entries.length ? (
        entries.map((entry, index) => (
          <EntryRow key={`${entry.id}-${index}`} entry={entry} open={open} />
        ))
      ) : (
        <View style={styles.none}>
          <Muted>No payments on this day.</Muted>
          {date < today ? null : (
            <Button
              quiet
              icon="add"
              onPress={() => open("recurring", null, { draft: { nextDue: date } })}
            >
              Plan a bill
            </Button>
          )}
        </View>
      )}
    </Section>
  );
}
function EntryRow({ entry, open }: { entry: CalendarEntry; open: OpenForm }) {
  const { colors, t } = useAppearance(),
    { name, icon } = kindOf(entry),
    income = entry.type === "income",
    status =
      entry.status === "recorded"
        ? "Recorded"
        : entry.status === "projected"
          ? "Projected"
          : dueStatus(entry.date),
    line = `${t(status)} · ${t(name)}`,
    action =
      entry.kind === "debt" ? "Record repayment" : income ? "Record income" : "Record payment";
  return (
    <ListRow
      icon={icon}
      color={entry.status === "recorded" ? colors.muted : income ? colors.income : undefined}
      title={asTyped(entry.name)}
      subtitle={
        <DueLine late={status === "Overdue"} income={income}>
          {line}
        </DueLine>
      }
      value={(income ? "+" : "") + money(entry.amount, entry.currency || "BHD")}
      tone={entry.status === "recorded" ? "muted" : income ? "income" : undefined}
      says={`${t(action)}, ${line}`}
      onPress={
        // Later dates wait for the one before them, and what is recorded is in the transactions.
        entry.actionable ? () => open(paymentForm[entry.kind], entry.id) : undefined
      }
    />
  );
}
const styles = StyleSheet.create({
  month: { paddingHorizontal: space.xxs, paddingVertical: space.s, gap: space.xxs },
  // In the narrowest windows the days need the whole width to stay wide enough for a finger.
  edgeToEdge: {
    marginHorizontal: -space.l,
    maxWidth: "none",
    paddingHorizontal: 0,
    borderRadius: 0,
    borderLeftWidth: 0,
    borderRightWidth: 0,
  },
  week: { flexDirection: "row", flexWrap: "wrap" },
  weekday: { width: "14.2857%", alignItems: "center", paddingVertical: space.xxs },
  cell: {
    width: "14.2857%",
    minHeight: touch + 4,
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
    paddingVertical: 3,
    borderRadius: radius.control,
    borderCurve: "continuous",
  },
  number: {
    minWidth: 36,
    minHeight: 36,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: "transparent",
    alignItems: "center",
    justifyContent: "center",
  },
  dots: { flexDirection: "row", gap: 3, minHeight: 6 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  legend: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    columnGap: space.l,
    rowGap: space.xxs,
    paddingTop: space.xs,
    paddingHorizontal: space.s,
  },
  key: { flexDirection: "row", alignItems: "center", gap: 6 },
  none: {
    minHeight: touch + space.l,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    columnGap: space.s,
    paddingVertical: space.xs,
    paddingHorizontal: space.l,
  },
});
