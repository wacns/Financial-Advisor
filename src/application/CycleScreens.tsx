import React, { useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import { useAppearance } from "./appearance.tsx";
import {
  Body,
  Button,
  Columns,
  Empty,
  Hero,
  IconTile,
  Label,
  Muted,
  Progress,
  Section,
  fromTo,
} from "./ui.tsx";
import type { Fact } from "./ui.tsx";
import Detail, { useDetail } from "./Detail.tsx";
import { ChipRow, ChoiceChip } from "./FilterChip.tsx";
import ListRow from "./ListRow.tsx";
import { monthName } from "./MonthPicker.tsx";
import PageMenu from "./PageMenu.tsx";
import { TransactionList } from "./TransactionList.tsx";
import Icon from "./kit/Icon";
import Press from "./kit/Press";
import { useGrowing } from "./kit/growing.ts";
import {
  accumulatedSavings,
  budgetHistory,
  budgetParts,
  budgetStats,
  cycleBudgetIn,
  cycleKey,
} from "../domain/cycles.ts";
import { categories } from "../finance.ts";
import { bahrainDate, formatDate, formatMoney as money, toFils } from "../locale.ts";
import { asTyped, categoryName, listed, say } from "../sentences.ts";
import type { ScreenProps } from "./screenTypes.ts";
import type { CycleBudget, CycleBudgetEntry, Transaction, Workspace } from "../domain/types.ts";
import { space, type } from "./theme.ts";
type Open = ScreenProps["open"];
type SheetState = { open: boolean; onClose: () => void; onClosed: () => void };
const dayMonth = (date: string) => formatDate(date, { day: "numeric", month: "short" }),
  fullDate = (date: string) =>
    formatDate(date, { day: "numeric", month: "short", year: "numeric" });
/** Such as "BHD 40.000 left" or "Over by BHD 5.000". */
const difference = (remaining: number, currency: string) => ({
  value: say(remaining < 0 ? "Over by {amount}" : "{amount} left", {
    amount: money(Math.abs(remaining), currency),
  }),
  tone: remaining < 0 ? ("danger" as const) : undefined,
});
/** How much of a limit is used. Spending where nothing was planned is over at once. */
const used = (spent: number, limit: number) =>
  limit > 0 ? (spent / limit) * 100 : spent > 0 ? 101 : 0;
/** The cycle someone is in now. Without one, the last that ended, or else the next to start. */
function presentBudget(budgets: readonly CycleBudget[], today: string) {
  const inOrder = [...budgets].sort((a, b) => a.from.localeCompare(b.from));
  return inOrder.findLast((b) => b.from <= today) ?? inOrder[0];
}
/** A part of a cycle budget: someone's money, some categories, or all that is in neither. */
type Part = {
  id: string;
  name: string;
  limit: number;
  spent: number;
  remaining: number;
  rows: Transaction[];
  entry?: CycleBudgetEntry;
  /** Cash and card, each with its own limit when the part is divided between them. */
  paid?: ReturnType<typeof budgetParts>;
};
/** Divided between cash and card, for a category someone added: the name of a person. */
const isPersonal = ({ entry }: Part) =>
  entry?.cardLimit !== undefined &&
  entry.include.some((path) => !categories.includes(path.split(" / ")[0] ?? ""));
const inFils = (amounts: readonly number[]) =>
  amounts.reduce((sum, amount) => sum + toFils(amount), 0);
/** The parts of a budget, which add up to all of it. */
function partsOf(state: Workspace, b: CycleBudget): Part[] {
  const whole = budgetStats(state, b),
    parts = b.children.map((entry): Part => {
      const { rows, spent, remaining } = budgetStats(state, b, entry);
      return {
        id: entry.id,
        name: asTyped(entry.name),
        limit: entry.limit,
        spent,
        remaining,
        rows,
        entry,
        paid: budgetParts(state, b, entry),
      };
    });
  if (!parts.length) return parts;
  const known = new Set(parts.flatMap((part) => part.rows.map((row) => row.id))),
    limit = toFils(b.limit) - inFils(parts.map((part) => part.limit)),
    spent = toFils(whole.spent) - inFils(parts.map((part) => part.spent));
  if (limit || spent)
    parts.push({
      id: "rest",
      name: "Everything else",
      limit: limit / 1000,
      spent: spent / 1000,
      remaining: (limit - spent) / 1000,
      rows: whole.rows.filter((row) => !known.has(row.id)),
    });
  return parts;
}
export function AdvancedBudgets({ workspace: w, open }: Pick<ScreenProps, "workspace" | "open">) {
  const { state } = w,
    budgets = state.cycleBudgets,
    [selected, setSelected] = useState("");
  // A budget that was just made is the one to look at.
  const known = useRef(budgets);
  useEffect(() => {
    const added = budgets.find((b) => !known.current.some((one) => one.id === b.id));
    known.current = budgets;
    if (added) setSelected(added.id);
  }, [budgets]);
  const today = bahrainDate(),
    present = presentBudget(budgets, today),
    budget = budgets.find((b) => b.id === selected) ?? present;
  if (!budget || !present)
    return (
      <Section>
        <Empty
          icon="advanced-budgets"
          title="No cycle budget yet"
          action={{ label: "New cycle budget", onPress: () => open("cycleBudget") }}
        >
          Set one limit from salary to salary, give each person their own money, and see what you
          can spend a day.
        </Empty>
      </Section>
    );
  return (
    <CycleDetails
      key={budget.id}
      state={state}
      budget={budget}
      today={today}
      open={open}
      chooser={
        budgets.length > 1 ? (
          <ChipRow>
            <ChoiceChip
              label="Cycle"
              value={budget.id}
              all={present.id}
              onChange={setSelected}
              options={[...budgets]
                .sort((a, b) => b.key.localeCompare(a.key))
                .map((b) => ({ value: b.id, label: monthName(b.key) }))}
            />
          </ChipRow>
        ) : null
      }
    />
  );
}
/** A sheet that is about the page and not about one record. */
const weekly = [{ id: "weeks" }];
function CycleDetails({
  state,
  budget: b,
  today,
  open,
  chooser,
}: {
  state: Workspace;
  budget: CycleBudget;
  today: string;
  open: Open;
  chooser: React.ReactNode;
}) {
  const { language } = useAppearance();
  const stats = useMemo(() => budgetStats(state, b, b, today), [state, b, today]),
    parts = useMemo(() => partsOf(state, b), [state, b]),
    detail = useDetail(parts),
    weeks = useDetail(weekly);
  const running = b.from <= today && today < b.until,
    week = running
      ? stats.weeks.find(({ from, until }) => from <= today && today < until)
      : undefined,
    planned = stats.weeks.some(({ limit }) => limit > 0),
    people = parts.filter(isPersonal),
    others = parts.filter((part) => !isPersonal(part));
  const facts: Fact[] = [
    ...(running && stats.remaining > 0
      ? [{ label: "Per day", value: money(stats.daily, b.currency) }]
      : []),
    { label: "Spent", value: money(stats.spent, b.currency) },
    ...(running && stats.spent > 0
      ? [{ label: "At this pace", value: money(stats.forecast, b.currency) }]
      : []),
  ];
  const add = (kind: string) => () => open(kind, null, { parentId: b.id });
  return (
    <Body>
      <PageMenu
        items={[
          {
            id: "edit",
            label: "Edit cycle budget",
            icon: "edit",
            onPress: () => open("cycleBudget", b.id),
          },
          {
            id: "copy",
            label: "Copy to another cycle",
            icon: "copy",
            onPress: () => open("copyCycle", b.id),
          },
          {
            id: "delete",
            label: "Delete cycle budget",
            icon: "delete",
            danger: true,
            onPress: () => open("deleteCycle", b.id),
          },
        ]}
      />
      <Hero
        testID="cycle-left"
        label={say(stats.remaining < 0 ? "{name} is over by" : "Left in {name}", { name: b.name })}
        value={money(Math.abs(stats.remaining), b.currency)}
        note={`${say("of {amount}", { amount: money(b.limit, b.currency) })} · ${fromTo(
          language,
          dayMonth(b.from),
          fullDate(b.to),
        )}`}
        facts={facts}
      />
      {chooser}
      {cycleBudgetIn(state, cycleKey(state, today)) || b.from > today ? null : (
        <Section>
          <ListRow
            icon="copy"
            title="This cycle has no budget yet"
            subtitle="Start it with a copy of this one."
            chevron
            onPress={() => open("copyCycle", b.id)}
          />
        </Section>
      )}
      <Columns>
        <Body>
          <Section
            title="Personal money"
            action={
              people.length ? (
                <Button quiet icon="add" label="Add personal money" onPress={add("personalBudget")}>
                  Add
                </Button>
              ) : null
            }
          >
            {people.length ? (
              people.map((part) => (
                <DividedRow
                  key={part.id}
                  part={part}
                  icon="person"
                  currency={b.currency}
                  onPress={() => detail.show(part.id)}
                />
              ))
            ) : (
              <ListRow
                icon="person"
                title="Add personal money"
                subtitle="Give someone an amount in cash and on the card, and see what is left of each."
                chevron
                onPress={add("personalBudget")}
              />
            )}
          </Section>
          <Section>
            {week ? (
              <ListRow
                icon="calendar"
                title="This week"
                subtitle={
                  planned
                    ? say("{spent} of {limit}", {
                        spent: money(week.spent, b.currency),
                        limit: money(week.limit, b.currency),
                      })
                    : undefined
                }
                {...(planned
                  ? difference(week.limit - week.spent, b.currency)
                  : { value: money(week.spent, b.currency), note: "spent" })}
                after={
                  planned ? (
                    <Progress label="This week" value={used(week.spent, week.limit)} />
                  ) : null
                }
                chevron
                onPress={() => weeks.show("weeks")}
              />
            ) : (
              <ListRow
                icon="calendar"
                title="Week by week"
                subtitle="What each of the four weeks took"
                chevron
                onPress={() => weeks.show("weeks")}
              />
            )}
          </Section>
        </Body>
        <Body>
          <Section
            title="Categories"
            action={
              others.length ? (
                <Button quiet icon="add" label="New sub-budget" onPress={add("subBudget")}>
                  Add
                </Button>
              ) : null
            }
          >
            {others.length ? (
              others.map((part) =>
                part.entry?.cardLimit === undefined ? (
                  <ListRow
                    key={part.id}
                    testID="sub-budget"
                    icon={part.entry ? "categories" : "budgets"}
                    title={part.name}
                    subtitle={say("{spent} of {limit}", {
                      spent: money(part.spent, b.currency),
                      limit: money(part.limit, b.currency),
                    })}
                    {...difference(part.remaining, b.currency)}
                    after={<Progress label={part.name} value={used(part.spent, part.limit)} />}
                    chevron
                    onPress={() => detail.show(part.id)}
                  />
                ) : (
                  <DividedRow
                    key={part.id}
                    part={part}
                    icon="categories"
                    currency={b.currency}
                    onPress={() => detail.show(part.id)}
                  />
                ),
              )
            ) : (
              <ListRow
                icon="categories"
                title="New sub-budget"
                subtitle="Keep part of this budget for a category, such as food or fuel."
                chevron
                onPress={add("subBudget")}
              />
            )}
          </Section>
          <PastCycles state={state} budget={b} today={today} />
        </Body>
      </Columns>
      {detail.record ? (
        <PartSheet
          part={detail.record}
          state={state}
          budget={b}
          running={running}
          open={open}
          sheet={{ open: detail.open, onClose: detail.close, onClosed: detail.closed }}
        />
      ) : null}
      {weeks.record ? (
        <Detail
          open={weeks.open}
          onClose={weeks.close}
          onClosed={weeks.closed}
          title="Week by week"
          icon="calendar"
          subtitle={fromTo(language, dayMonth(b.from), fullDate(b.to))}
        >
          <Section footer="The last week also has the days that are left of the cycle.">
            {stats.weeks.map((one, index) => (
              <ListRow
                key={one.from}
                title={say("Week {number}", { number: index + 1 })}
                subtitle={dayMonth(one.from)}
                {...(planned
                  ? difference(one.limit - one.spent, b.currency)
                  : { value: money(one.spent, b.currency), note: "spent" })}
                after={
                  planned ? (
                    <Progress
                      label={say("Week {number}", { number: index + 1 })}
                      value={used(one.spent, one.limit)}
                    />
                  ) : null
                }
              />
            ))}
          </Section>
        </Detail>
      ) : null}
    </Body>
  );
}
/** What is left of someone's cash and of their part of the credit card, side by side. */
function DividedRow({
  part,
  icon,
  currency,
  onPress,
}: {
  part: Part;
  icon: "person" | "categories";
  currency: string;
  onPress: () => void;
}) {
  const { colors } = useAppearance(),
    { fontScale } = useWindowDimensions(),
    { value, tone } = difference(part.remaining, currency),
    amount = (number: number | null) => money(Math.abs(number ?? 0), currency),
    red = { color: colors.danger };
  // A part without a limit is left out until something is spent from it.
  const halves = [
    {
      id: "cash",
      label: "Cash left",
      late: "Cash over by",
      ...(part.paid?.cash ?? { limit: null, spent: 0, remaining: null }),
      says: (left: number, values: { amount: string; limit: string }) =>
        left < 0
          ? say("Cash: over by {amount} (limit {limit})", values)
          : say("Cash: {amount} left of {limit}", values),
    },
    {
      id: "card",
      label: "Card left",
      late: "Card over by",
      ...(part.paid?.card ?? { limit: null, spent: 0, remaining: null }),
      says: (left: number, values: { amount: string; limit: string }) =>
        left < 0
          ? say("Credit card: over by {amount} (limit {limit})", values)
          : say("Credit card: {amount} left of {limit}", values),
    },
  ].filter((half) => half.limit || half.spent);
  return (
    <Press
      testID="sub-budget"
      accessibilityRole="button"
      accessibilityLabel={[
        part.name,
        value,
        ...halves.map((half) =>
          half.says(half.remaining ?? 0, {
            amount: amount(half.remaining),
            limit: amount(half.limit),
          }),
        ),
      ].join(", ")}
      give={1}
      onPress={onPress}
      style={({ hovered, pressed }) => [
        styles.press,
        (hovered || pressed) && { backgroundColor: colors.soft },
      ]}
    >
      <IconTile icon={icon} />
      <View style={styles.texts}>
        <View style={styles.line}>
          <Label numberOfLines={2} style={[type.headline, styles.name]}>
            {part.name}
          </Label>
          <Label style={[type.rowAmount, tone && red]}>{value}</Label>
        </View>
        <View style={styles.halves}>
          {halves.map((half) => {
            const over = (half.remaining ?? 0) < 0;
            return (
              <View key={half.id} style={[styles.half, { minWidth: Math.round(92 * fontScale) }]}>
                <Muted style={[type.caption, over && red]}>{over ? half.late : half.label}</Muted>
                <Label style={[styles.halfAmount, over && red]}>{amount(half.remaining)}</Label>
                <Progress
                  label={over ? half.late : half.label}
                  value={used(half.spent, half.limit ?? 0)}
                />
              </View>
            );
          })}
        </View>
      </View>
      <View style={styles.chevron}>
        <Icon name="forward" flip size={18} color={colors.muted} />
      </View>
    </Press>
  );
}
/** One part of the budget: what is left of it, how it was paid, and what was bought. */
function PartSheet({
  part,
  state,
  budget: b,
  running,
  open,
  sheet,
}: {
  part: Part;
  state: Workspace;
  budget: CycleBudget;
  running: boolean;
  open: Open;
  sheet: SheetState;
}) {
  const [all, setAll] = useState(false),
    { entry, paid } = part,
    category = entry?.categoryMode === "selected" ? entry.include[0] : undefined,
    rows = [...part.rows].sort((x, y) => y.date.localeCompare(x.date)),
    amount = (value: number) => money(value, b.currency);
  /** What is left of cash or of the card, or only what was spent when the part is not divided. */
  const half = ({ limit, spent, remaining }: { limit: number | null; spent: number; remaining: number | null }) =>
    limit === null || remaining === null
      ? paid?.card.spent
        ? say("{amount} spent", { amount: amount(spent) })
        : ""
      : say(remaining < 0 ? "{amount} over {limit}" : "{amount} left of {limit}", {
          amount: amount(Math.abs(remaining)),
          limit: amount(limit),
        });
  return (
    <Detail
      {...sheet}
      title={part.name}
      icon={isPersonal(part) ? "person" : entry ? "categories" : "budgets"}
      value={amount(Math.abs(part.remaining))}
      subtitle={part.remaining < 0 ? "Over this budget" : "Left in this budget"}
      progress={<Progress label={part.name} value={used(part.spent, part.limit)} />}
      main={
        running && category ? (
          <Button
            icon="add"
            label={say("Add spending for {name}", { name: entry?.name ?? "" })}
            onPress={() => open("transaction", null, { draft: { category } })}
          >
            Add spending
          </Button>
        ) : null
      }
      facts={[
        ["Cash", paid && half(paid.cash)],
        ["Credit card", paid && half(paid.card)],
        ["Spent", amount(part.spent)],
        ["Limit", amount(part.limit)],
        ["Categories", entry && (listed(entry.include.map(categoryName)) || "All")],
        ["Left out", entry && listed(entry.exclude.map(categoryName))],
      ]}
      actions={
        entry
          ? [
              {
                id: "edit",
                label: "Edit",
                icon: "edit",
                onPress: () => open("subBudget", entry.id, { parentId: b.id }),
              },
              {
                id: "delete",
                label: "Delete",
                icon: "delete",
                danger: true,
                onPress: () => open("deleteSubBudget", entry.id, { parentId: b.id }),
              },
            ]
          : []
      }
    >
      {rows.length ? (
        <TransactionList
          title="Transactions"
          action={
            rows.length > 5 && !all ? (
              <Button quiet label="View all transactions" onPress={() => setAll(true)}>
                View all
              </Button>
            ) : null
          }
          state={state}
          transactions={all ? rows : rows.slice(0, 5)}
        />
      ) : null}
    </Detail>
  );
}
/** What the cycles before this one took, and what their budgets had left. */
function PastCycles({
  state,
  budget: b,
  today,
}: {
  state: Workspace;
  budget: CycleBudget;
  today: string;
}) {
  const { rows, saved, finished } = useMemo(() => {
    const done = state.cycleBudgets.filter((one) => one.until <= today && one.id !== b.id),
      budgeted = done.map((one) => {
        const { spent, remaining } = budgetStats(state, one, one, today);
        return { key: one.key, spent, remaining, currency: one.currency };
      }),
      before = budgetHistory(state, b, today)
        .filter(({ key, spent }) => spent > 0 && !done.some((one) => one.key === key))
        .map(({ key, spent }) => ({ key, spent, remaining: null, currency: b.currency })),
      savings = accumulatedSavings(state, today);
    return {
      rows: [...budgeted, ...before].sort((x, y) => y.key.localeCompare(x.key)),
      saved: inFils(savings.map(({ amount }) => amount)) / 1000,
      finished: savings.length,
    };
  }, [state, b, today]);
  const shown = useGrowing(rows.length, 12);
  if (!rows.length && !finished) return null;
  return (
    <Section title="Past cycles">
      {finished ? (
        <ListRow
          title={saved < 0 ? "Over in all of them" : "Saved in all of them"}
          subtitle="What was left, minus what went over. No money is moved."
          value={money(Math.abs(saved))}
          tone={saved < 0 ? "danger" : "income"}
        />
      ) : null}
      {rows.slice(0, shown).map((row) => (
        <ListRow
          key={row.key}
          title={monthName(row.key)}
          subtitle={
            row.remaining === null
              ? "No budget"
              : say(row.remaining < 0 ? "Over by {amount}" : "{amount} left", {
                  amount: money(Math.abs(row.remaining), row.currency),
                })
          }
          value={money(row.spent, row.currency)}
          note="spent"
        />
      ))}
    </Section>
  );
}
const styles = StyleSheet.create({
  // The same measures as a ListRow, which these rows stand beside.
  press: {
    minHeight: 60,
    flexDirection: "row",
    alignItems: "center",
    gap: space.s,
    paddingVertical: 10,
    paddingHorizontal: space.l,
  },
  texts: { flex: 1, minWidth: 0, gap: space.xs },
  chevron: { marginHorizontal: -6 },
  // A long name takes the whole line, and the amount goes under it.
  line: { flexDirection: "row", flexWrap: "wrap", columnGap: space.s },
  name: { flexGrow: 1, flexShrink: 1, maxWidth: "100%" },
  halves: { flexDirection: "row", flexWrap: "wrap", columnGap: space.l, rowGap: space.xs },
  half: { flexGrow: 1, flexBasis: 0, gap: 2 },
  halfAmount: { ...type.rowAmount, fontSize: 15, lineHeight: 20, marginBottom: 2 },
});
