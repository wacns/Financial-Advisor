import React, { useMemo, useState } from "react";
import { useAppearance } from "./appearance.tsx";
import { Body, Button, Chip, Columns, Empty, Hero, Muted, Section } from "./ui.tsx";
import Detail, { useDetail } from "./Detail.tsx";
import { ChipRow, PressChip } from "./FilterChip.tsx";
import DueLine from "./DueLine.tsx";
import ListRow from "./ListRow.tsx";
import { TransactionList } from "./TransactionList.tsx";
import { useGrowing } from "./kit/growing.ts";
import type { MenuItem } from "./kit/contracts.ts";
import type { IconName } from "./kit/iconNames.ts";
import { costOf, fullDate, incomeOf, total } from "./plans.ts";
import { addDays } from "../domain/cycles.ts";
import { bahrainDate, formatMoney as money } from "../locale.ts";
import { dueStatus, frequencies, nextOccurrence, scheduledAmount } from "../planning.ts";
import { asTyped, categoryName, say } from "../sentences.ts";
import type { ScreenProps } from "./screenTypes.ts";
import type { Recurring, Workspace } from "../domain/types.ts";
import { planIcon } from "./planKinds.ts";
import { billStarters } from "./starterForms.ts";
import Starters from "./Starters.tsx";
type BillsProps = Pick<ScreenProps, "workspace" | "open">;
const iconOf = (r: Recurring): IconName => planIcon(r.loanInstallment ? "debt" : "recurring", r.type);
const recordLabel = (r: Recurring) =>
  r.type === "income" ? "Record income" : "Record payment";
const amountOf = (state: Workspace, r: Recurring) =>
  (r.type === "income" ? "+" : "") +
  // The last payment of a loan can be less than the others.
  money(scheduledAmount(state, r) || r.amount, r.currency || "BHD");
/**
 * What is due up to 30 days from now, each time it comes up. A date that was missed counts once, as
 * the schedule moves on only when it is recorded.
 */
function comingDays(state: Workspace, today: string) {
  const until = addDays(today, 30);
  const late: Recurring[] = [],
    due: Recurring[] = [];
  for (const r of state.recurring) {
    if (r.paused) continue;
    if (r.nextDue < today) late.push({ ...r, amount: scheduledAmount(state, r) });
    for (
      let date = r.nextDue;
      date < until;
      date = nextOccurrence(date, r.frequency, r.anchorDay, r.anchorMonth)
    )
      if (date >= today) due.push({ ...r, amount: scheduledAmount(state, r, date) });
  }
  const all = [...late, ...due].filter((r) => r.amount > 0);
  return {
    late: total(late.map((r) => costOf(state, r))),
    toPay: total(all.map((r) => costOf(state, r))),
    income: total(all.map((r) => incomeOf(state, r))),
  };
}
const kinds = [
  { type: "expense", label: "Bills" },
  { type: "income", label: "Income" },
  { type: "transfer", label: "Transfers" },
];
export function Bills({ workspace: w, open }: BillsProps) {
  const { colors, t } = useAppearance(),
    { state } = w,
    today = bahrainDate();
  const [kind, setKind] = useState("all"),
    detail = useDetail(state.recurring),
    sums = useMemo(() => comingDays(state, today), [state, today]);
  const rows = state.recurring
      .filter((r) => kind === "all" || r.type === kind)
      .sort(
        (a, b) =>
          Number(a.paused ?? false) - Number(b.paused ?? false) ||
          a.nextDue.localeCompare(b.nextDue),
      ),
    shown = rows.slice(0, useGrowing(rows.length)),
    week = addDays(today, 7);
  if (!state.recurring.length)
    return (
      <Section>
        <Empty
          icon="bills"
          title="No schedules yet"
          action={{ label: "New schedule", onPress: () => open("recurring") }}
          after={<Starters kind="recurring" starters={billStarters()} open={open} />}
        >
          Plan your regular bills and income. Schedules never create transactions automatically.
        </Empty>
      </Section>
    );
  const actions = (r: Recurring): MenuItem[] => [
    { id: "edit", label: "Edit schedule", icon: "edit", onPress: () => open("recurring", r.id) },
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
  ];
  const list = (title: string, has: (r: Recurring) => boolean) => {
    const group = shown.filter(has);
    return group.length ? (
      <Section key={title} title={title}>
        {group.map((r) => {
          const when = [
            r.nextDue === today && !r.paused ? t("Due today") : fullDate(r.nextDue),
            t(frequencies[r.frequency]),
          ].join(" · ");
          return (
            <ListRow
              key={r.id}
              testID="schedule-row"
              icon={iconOf(r)}
              color={r.paused ? colors.muted : r.type === "income" ? colors.income : undefined}
              title={asTyped(r.name)}
              subtitle={
                <DueLine late={!r.paused && r.nextDue < today} income={r.type === "income"}>
                  {when}
                </DueLine>
              }
              value={amountOf(state, r)}
              tone={r.paused ? "muted" : r.type === "income" ? "income" : undefined}
              says={`${t(r.paused ? "Details" : recordLabel(r))}, ${when}`}
              onPress={() => (r.paused ? detail.show(r.id) : open("record", r.id))}
              menu={[
                {
                  id: "details",
                  label: "Details",
                  icon: "info",
                  onPress: () => detail.show(r.id),
                },
                ...actions(r),
              ]}
            />
          );
        })}
      </Section>
    ) : null;
  };
  const active = (r: Recurring) => !r.paused,
    first = [
      list("Overdue", (r) => active(r) && r.nextDue < today),
      list("Next 7 days", (r) => active(r) && r.nextDue >= today && r.nextDue < week),
    ].filter(Boolean),
    rest = [
      list("Later", (r) => active(r) && r.nextDue >= week),
      list("Paused", (r) => !active(r)),
    ].filter(Boolean);
  const present = kinds.filter(({ type }) => state.recurring.some((r) => r.type === type)),
    r = detail.record;
  return (
    <Body>
      <Hero
        label="Due in the next 30 days"
        value={money(sums.toPay)}
        note={
          sums.late ? say("Including {amount} overdue", { amount: money(sums.late) }) : undefined
        }
        facts={sums.income ? [{ label: "Income expected", value: money(sums.income) }] : []}
      />
      {/* A handful of schedules is quicker to read than to filter. */}
      {present.length > 1 && state.recurring.length > 5 ? (
        <ChipRow>
          {present.map(({ type, label }) => (
            <PressChip
              key={type}
              toggles
              active={kind === type}
              onPress={() => setKind(kind === type ? "all" : type)}
            >
              {label}
            </PressChip>
          ))}
        </ChipRow>
      ) : null}
      {first.length && rest.length ? (
        <Columns>
          <Body>{first}</Body>
          <Body>{rest}</Body>
        </Columns>
      ) : (
        [...first, ...rest]
      )}
      <Muted>
        Record payments only after they happen. Pausing a schedule preserves its transaction
        history.
      </Muted>
      {r ? (
        <Detail
          open={detail.open}
          onClose={detail.close}
          onClosed={detail.closed}
          title={asTyped(r.name)}
          icon={iconOf(r)}
          color={r.type === "income" ? colors.income : undefined}
          value={amountOf(state, r)}
          subtitle={t(frequencies[r.frequency])}
          chips={
            r.paused ? (
              <Chip>Paused</Chip>
            ) : r.nextDue < today ? (
              <Chip tone={r.type === "income" ? "attention" : "danger"}>Overdue</Chip>
            ) : null
          }
          main={
            r.paused ? (
              <Button icon="resume" disabled={w.saving} onPress={() => void w.toggle("pause", r.id)}>
                Resume
              </Button>
            ) : (
              <Button
                icon={r.type === "income" ? "in" : "pay"}
                disabled={w.saving}
                onPress={() => open("record", r.id)}
              >
                {recordLabel(r)}
              </Button>
            )
          }
          facts={[
            ["Next due date", fullDate(r.nextDue)],
            ["Category", r.type === "transfer" ? "" : categoryName(r.category)],
            ["Account", accountName(state, r.accountId)],
            ["To account", r.type === "transfer" ? accountName(state, r.toAccountId) : ""],
            ["Interest and fees", r.interest ? money(r.interest, r.currency || "BHD") : ""],
          ]}
          actions={r.paused ? actions(r).filter(({ id }) => id !== "pause") : actions(r)}
        >
          <History state={state} schedule={r} />
        </Detail>
      ) : null}
    </Body>
  );
}
const accountName = (state: Workspace, id?: string) =>
  asTyped(state.accounts.find((a) => a.id === id)?.name ?? "");
/** The latest times it was recorded. */
function History({ state, schedule }: { state: Workspace; schedule: Recurring }) {
  const paid = state.transactions
    .filter((t) => t.recurringId === schedule.id)
    .sort((a, b) => b.date.localeCompare(a.date));
  return paid.length ? (
    <TransactionList
      title="Latest transactions"
      state={state}
      transactions={paid.slice(0, 5)}
    />
  ) : null;
}
