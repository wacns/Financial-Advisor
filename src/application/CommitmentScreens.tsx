import React, { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { Linking, useWindowDimensions } from "react-native";
import { useAppearance } from "./appearance.tsx";
import { Body, Button, Chip, Columns, Empty, Hero, Muted, Progress, Section } from "./ui.tsx";
import ConfirmSheet from "./ConfirmSheet.tsx";
import Detail, { DetailHeading, useDetail } from "./Detail.tsx";
import Field from "./Field";
import ListRow from "./ListRow.tsx";
import PageMenu from "./PageMenu.tsx";
import Problem from "./Problem.tsx";
import { useSheet } from "./TitledSheet.tsx";
import { useMore } from "./useMore.tsx";
import { useGrowing } from "./kit/growing.ts";
import type { MenuItem } from "./kit/contracts.ts";
import { fullDate, total } from "./plans.ts";
import {
  commitmentDue,
  commitmentStats,
  installmentAmount,
} from "../domain/commitments.ts";
import { everyFew } from "../domain/schedules.ts";
import type { CommitmentStats } from "../domain/commitments.ts";
import { addDays } from "../domain/cycles.ts";
import { convert } from "../domain/model.ts";
import { errorMessage } from "../guards.ts";
import { bahrainDate, formatMoney as money, toFils } from "../locale.ts";
import { asTyped, categoryName, say } from "../sentences.ts";
import type { ScreenProps } from "./screenTypes.ts";
import type {
  CommitmentBase,
  CommitmentPayment,
  Installment,
  Subscription,
  Workspace,
} from "../domain/types.ts";
type PlanProps = Pick<ScreenProps, "workspace" | "open">;
type Translate = ReturnType<typeof useAppearance>["t"];
/** A handful of plans is quicker to read than to search. */
const searchable = 8;
const everyOne = {
  daily: "Every day",
  weekly: "Every week",
  monthly: "Every month",
  yearly: "Every year",
} as const;
/** How often it is paid, such as "Every month" or "Every 3 months". */
const repeats = (t: Translate, { frequency, interval }: CommitmentBase) =>
  interval === 1
    ? t(everyOne[frequency])
    : say(everyFew[frequency], { count: interval });
/** How far away a payment of the coming days is. */
function dueSoon(t: Translate, due: string, today: string) {
  if (due === today) return t("Due today");
  if (due === addDays(today, 1)) return t("Due tomorrow");
  let days = 2;
  while (addDays(today, days) < due) days++;
  return say("Due in {count} days", { count: days });
}
const matching = (words: string, plan: CommitmentBase) =>
  `${plan.name} ${plan.provider ?? ""}`.toLowerCase().includes(words.trim().toLowerCase());
const accountName = (state: Workspace, id: string) =>
  asTyped(state.accounts.find((account) => account.id === id)?.name ?? "");
const payeeName = (state: Workspace, id?: string) =>
  asTyped(state.payees.find((payee) => payee.id === id)?.name ?? "");
/** An amount of a plan in fils of the reporting currency. */
const inBase = (state: Workspace, amount: number | null, plan: CommitmentBase) =>
  toFils(convert(state, amount ?? 0, plan.currency));
/** Changes a plan at once. What goes wrong is shown where the person is looking. */
function usePlanChange(w: ScreenProps["workspace"], inSheet: boolean) {
  const [problem, setProblem] = useState<string>();
  return {
    problem,
    clear: () => setProblem(undefined),
    change: async (kind: string, id: string, done: string) => {
      setProblem(undefined);
      try {
        await w.save(kind, {}, id);
        w.setMessage(done);
      } catch (error) {
        if (inSheet) setProblem(errorMessage(error));
        else w.tellProblem(error);
      }
    },
  };
}
/** What was paid so far, the latest first, with a way to take each payment back. */
function History({
  workspace: w,
  open,
  plan,
  kind,
  onLeave,
}: PlanProps & {
  plan: Subscription | Installment;
  kind: "subscription" | "installment";
  /** Closes the details. */
  onLeave: () => void;
}) {
  const { shown, more } = useMore(plan.payments.length, 4),
    asked = useSheet(),
    [taking, setTaking] = useState<CommitmentPayment>();
  if (!plan.payments.length) return null;
  const latest = [...plan.payments].sort((a, b) => b.index - a.index).slice(0, shown);
  const undo = (payment: CommitmentPayment): MenuItem => ({
    id: "undo",
    label: "Undo payment",
    icon: "undo",
    danger: true,
    onPress: () => {
      if (payment.transactionId) {
        // Deleting its expense takes the payment back too. The notice that can restore both shows
        // on the page, which the details would cover.
        onLeave();
        return open("deleteTransaction", payment.transactionId);
      }
      setTaking(payment);
      asked.show();
    },
  });
  return (
    <>
      <Section title={<DetailHeading>Payment history</DetailHeading>} action={more}>
        {latest.map((payment) => (
          <ListRow
            key={payment.index}
            testID="plan-payment"
            title={fullDate(payment.date)}
            subtitle={
              payment.method === "manual" ? "Marked as paid only" : "Expense recorded"
            }
            value={money(payment.amount, plan.currency)}
            name={fullDate(payment.date)}
            menu={[undo(payment)]}
          />
        ))}
      </Section>
      <ConfirmSheet
        sheet={asked}
        title="Undo this payment?"
        icon="undo"
        yes="Undo payment"
        no="Keep payment"
        onYes={async () => {
          if (!taking) return;
          await w.save(
            kind === "subscription" ? "undoSubscriptionPayment" : "undoInstallmentPayment",
            { index: taking.index },
            plan.id,
          );
          w.setMessage("Payment undone.");
        }}
      >
        It was only marked as paid, so no account balance changes. Its due date becomes the next
        payment again.
      </ConfirmSheet>
    </>
  );
}
/** The details both kinds of plan have. */
const planFacts = (
  state: Workspace,
  plan: Subscription | Installment,
): [label: string, value: ReactNode][] => [
  ["Provider", asTyped(plan.provider ?? "")],
  ["Account", accountName(state, plan.accountId)],
  ["Category", categoryName(plan.category)],
  ["Payee", payeeName(state, plan.payeeId)],
  ["Note", asTyped(plan.note ?? "")],
];
type SubscriptionRow = {
  plan: Subscription;
  stats: CommitmentStats;
  group: "soon" | "active" | "paused" | "cancelled";
};
const subscriptionGroups = [
  { group: "soon", title: "Due soon" },
  { group: "active", title: "Active" },
  { group: "paused", title: "Paused" },
  { group: "cancelled", title: "Archived" },
] as const;
/** Sorted as shown: what needs attention first, and each group by its next date. */
function subscriptionRows(state: Workspace, today: string): SubscriptionRow[] {
  const near = addDays(today, 7),
    order = subscriptionGroups.map(({ group }) => group);
  return state.subscriptions
    .map((plan): SubscriptionRow => {
      const stats = commitmentStats(state, plan, "subscription", today),
        ends = plan.trialEnds ?? "",
        soon = stats.due <= near || (ends >= today && ends <= near);
      return {
        plan,
        stats,
        group: plan.status === "active" ? (soon ? "soon" : "active") : plan.status,
      };
    })
    .sort(
      (a, b) =>
        order.indexOf(a.group) - order.indexOf(b.group) ||
        a.stats.due.localeCompare(b.stats.due) ||
        a.plan.name.localeCompare(b.plan.name),
    );
}
export function Subscriptions({ workspace: w, open }: PlanProps) {
  const { colors, t } = useAppearance(),
    { state } = w,
    today = bahrainDate();
  const all = useMemo(() => subscriptionRows(state, today), [state, today]);
  const [words, setWords] = useState(""),
    rows = all.filter(({ plan }) => matching(words, plan)),
    shown = rows.slice(0, useGrowing(rows.length)),
    detail = useDetail(state.subscriptions),
    { problem, clear, change } = usePlanChange(w, detail.open),
    asked = useSheet(),
    [leaving, setLeaving] = useState<Subscription>();
  if (!all.length)
    return (
      <Section>
        <Empty
          icon="subscriptions"
          title="No subscriptions yet"
          action={{ label: "New subscription", onPress: () => open("subscription") }}
        >
          Add what you pay for regularly, such as films or storage, to see what it costs and when
          it is due.
        </Empty>
      </Section>
    );
  const active = all.filter(({ plan }) => plan.status === "active"),
    monthly = total(active.map(({ plan, stats }) => inBase(state, stats.monthly, plan)));
  const show = (id: string) => {
      clear();
      detail.show(id);
    },
    pause = (plan: Subscription) =>
      change("pauseSubscription", plan.id, "Subscription paused."),
    resume = (plan: Subscription) =>
      change("resumeSubscription", plan.id, "Subscription resumed.");
  const actions = (plan: Subscription): MenuItem[] => [
    {
      id: "edit",
      label: "Edit subscription",
      icon: "edit",
      onPress: () => open("subscription", plan.id),
    },
    ...(plan.website ? [website(plan.website, w)] : []),
    ...(plan.status === "active"
      ? [
          {
            id: "pause",
            label: "Pause",
            icon: "pause" as const,
            onPress: () => void pause(plan),
          },
        ]
      : []),
    ...(plan.status === "cancelled"
      ? []
      : [
          {
            id: "cancel",
            label: "Cancel subscription",
            icon: "archive" as const,
            danger: true,
            onPress: () => {
              setLeaving(plan);
              asked.show();
            },
          },
        ]),
    // A plan with payments keeps its history, so it can only be cancelled.
    ...(plan.payments.length
      ? []
      : [
          {
            id: "delete",
            label: "Delete subscription",
            icon: "delete" as const,
            danger: true,
            onPress: () => open("deleteSubscription", plan.id),
          },
        ]),
  ];
  const when = ({ plan, stats, group }: SubscriptionRow) => {
    if (group === "paused" || group === "cancelled") return "";
    if (stats.overdue) return `${t("Overdue")} · ${fullDate(stats.due)}`;
    if (stats.due <= addDays(today, 7)) return dueSoon(t, stats.due, today);
    if (group === "soon" && plan.trialEnds)
      return say("Trial ends: {date}", { date: fullDate(plan.trialEnds) });
    return fullDate(stats.due);
  };
  const line = ({ plan, stats, group }: SubscriptionRow) => (
    <ListRow
      key={plan.id}
      testID="subscription-card"
      icon="subscriptions"
      color={group === "paused" || group === "cancelled" ? colors.muted : undefined}
      title={asTyped(plan.name)}
      subtitle={
        <Muted
          numberOfLines={2}
          style={stats.overdue && { color: colors.danger, fontWeight: "600" }}
        >
          {[when({ plan, stats, group }), stats.overdue ? "" : repeats(t, plan)]
            .filter(Boolean)
            .join(" · ")}
        </Muted>
      }
      value={money(plan.amount, plan.currency)}
      tone={plan.status === "active" ? undefined : "muted"}
      says="Details"
      chevron
      onPress={() => show(plan.id)}
      name={asTyped(plan.name)}
      menu={[
        plan.status === "active"
          ? {
              id: "pay",
              label: "Record payment",
              icon: "pay",
              onPress: () => open("subscriptionPayment", plan.id),
            }
          : { id: "resume", label: "Resume", icon: "resume", onPress: () => void resume(plan) },
        ...actions(plan),
      ]}
    />
  );
  const plan = detail.record,
    stats = plan && commitmentStats(state, plan, "subscription", today);
  return (
    <Body>
      <PageMenu items={[inCalendar(w)]} />
      <Hero
        label="Per month on average"
        value={money(monthly)}
        testID="subscriptions-monthly"
        note={
          active.length === 1
            ? "1 active subscription"
            : say("{count} active subscriptions", { count: active.length })
        }
      />
      {all.length > searchable ? (
        <Field
          bare
          type="search"
          label="Search subscriptions"
          value={words}
          onChange={setWords}
        />
      ) : null}
      <Groups
        groups={subscriptionGroups.map(({ group, title }) => ({
          title,
          rows: shown.filter((row) => row.group === group).map(line),
        }))}
      />
      {rows.length ? null : <NoMatch clear={() => setWords("")} />}
      {plan && stats ? (
        <Detail
          open={detail.open}
          onClose={detail.close}
          onClosed={detail.closed}
          title={asTyped(plan.name)}
          icon="subscriptions"
          color={plan.status === "active" ? undefined : colors.muted}
          value={money(plan.amount, plan.currency)}
          subtitle={repeats(t, plan)}
          chips={
            plan.status === "paused" ? (
              <Chip>Paused</Chip>
            ) : plan.status === "cancelled" ? (
              <Chip>Cancelled</Chip>
            ) : stats.overdue ? (
              <Chip tone="danger">Overdue</Chip>
            ) : null
          }
          main={
            <>
              {plan.status === "active" ? (
                <Button
                  icon="pay"
                  disabled={w.saving}
                  onPress={() => open("subscriptionPayment", plan.id)}
                >
                  Record payment
                </Button>
              ) : (
                <Button icon="resume" disabled={w.saving} onPress={() => void resume(plan)}>
                  Resume
                </Button>
              )}
              <Problem>{problem}</Problem>
            </>
          }
          facts={[
            ["Next payment", plan.status === "active" ? fullDate(stats.due) : ""],
            ["Trial ends", plan.trialEnds ? fullDate(plan.trialEnds) : ""],
            [
              "Per month on average",
              plan.frequency === "monthly" && plan.interval === 1
                ? ""
                : money(stats.monthly, plan.currency),
            ],
            ["Paid so far", stats.paid ? money(stats.paid, plan.currency) : ""],
            ...planFacts(state, plan),
          ]}
          actions={actions(plan)}
        >
          <History
            key={plan.id}
            workspace={w}
            open={open}
            plan={plan}
            kind="subscription"
            onLeave={detail.close}
          />
        </Detail>
      ) : null}
      <ConfirmSheet
        sheet={asked}
        title={say("Cancel {name}?", { name: asTyped(leaving?.name ?? "") })}
        icon="archive"
        yes="Cancel subscription"
        no="Keep subscription"
        onYes={async () => {
          if (!leaving) return;
          await w.save("cancelSubscription", {}, leaving.id);
          w.setMessage("Subscription cancelled. You can resume it at any time.");
        }}
      >
        This stops tracking it here and keeps its payment history. To stop being charged, cancel it
        with the provider as well.
      </ConfirmSheet>
    </Body>
  );
}
/** The first group beside the others in a wide window, and above them in a narrow one. */
function Groups({ groups }: { groups: { title: string; rows: ReactNode[] }[] }) {
  const [first, ...rest] = groups
    .filter(({ rows }) => rows.length)
    .map(({ title, rows }) => (
      <Section key={title} title={title}>
        {rows}
      </Section>
    ));
  return rest.length ? (
    <Columns>
      {first}
      <Body>{rest}</Body>
    </Columns>
  ) : (
    first
  );
}
/** The calendar shows the payments of every plan by day. */
const inCalendar = (w: ScreenProps["workspace"]): MenuItem => ({
  id: "calendar",
  label: "Show in calendar",
  icon: "calendar",
  onPress: () => w.navigate("calendar"),
});
const website = (url: string, w: ScreenProps["workspace"]): MenuItem => ({
  id: "website",
  label: "Open website",
  icon: "open-outside",
  onPress: () =>
    void Linking.openURL(url).catch(() => w.tellProblem(Error("The website could not be opened."))),
});
const NoMatch = ({ clear }: { clear: () => void }) => (
  <Section>
    <Empty icon="search" title="No matches" action={{ label: "Clear search", icon: "clear", onPress: clear }}>
      Check the spelling, or search for the provider.
    </Empty>
  </Section>
);
type InstallmentRow = {
  plan: Installment;
  stats: CommitmentStats;
  group: "active" | "paused" | "finished" | "cancelled";
};
// Only imported plans can be paused or cancelled, as the app has no such action for them.
const installmentGroups = [
  { group: "active", title: "Active" },
  { group: "paused", title: "Paused" },
  { group: "finished", title: "Finished" },
  { group: "cancelled", title: "Archived" },
] as const;
function installmentRows(state: Workspace, today: string): InstallmentRow[] {
  const order = installmentGroups.map(({ group }) => group);
  return state.installments
    .map((plan): InstallmentRow => {
      const stats = commitmentStats(state, plan, "installment", today);
      return { plan, stats, group: stats.complete ? "finished" : plan.status };
    })
    .sort(
      (a, b) =>
        order.indexOf(a.group) - order.indexOf(b.group) ||
        a.stats.due.localeCompare(b.stats.due) ||
        a.plan.name.localeCompare(b.plan.name),
    );
}
export function Installments({ workspace: w, open }: PlanProps) {
  const { colors, t } = useAppearance(),
    { state } = w,
    today = bahrainDate();
  const all = useMemo(() => installmentRows(state, today), [state, today]);
  const [words, setWords] = useState(""),
    rows = all.filter(({ plan }) => matching(words, plan)),
    shown = rows.slice(0, useGrowing(rows.length)),
    detail = useDetail(state.installments);
  // Where the amount stands under the name, its note would end up away from it.
  const { width, fontScale } = useWindowDimensions(),
    roomy = width >= 360 && fontScale < 1.5;
  if (!all.length)
    return (
      <Section>
        <Empty
          icon="installments"
          title="No installments yet"
          action={{ label: "New installment", onPress: () => open("installment") }}
        >
          Add something you pay for in parts to see what is left and when the next part is due.
        </Empty>
      </Section>
    );
  const active = all.filter(({ group }) => group === "active");
  const actions = (plan: Installment): MenuItem[] => [
    {
      id: "edit",
      label: "Edit installment",
      icon: "edit",
      onPress: () => open("installment", plan.id),
    },
    // A plan with payments keeps its history.
    ...(plan.payments.length
      ? []
      : [
          {
            id: "delete",
            label: "Delete installment",
            icon: "delete" as const,
            danger: true,
            onPress: () => open("deleteInstallment", plan.id),
          },
        ]),
  ];
  const paidParts = (plan: Installment) =>
    say("{number} of {count} paid", { number: plan.payments.length, count: plan.count });
  const line = ({ plan, stats, group }: InstallmentRow) => (
    <ListRow
      key={plan.id}
      testID="installment-card"
      icon="installments"
      color={group === "active" ? undefined : colors.muted}
      title={asTyped(plan.name)}
      subtitle={
        <Muted
          numberOfLines={2}
          style={stats.overdue && { color: colors.danger, fontWeight: "600" }}
        >
          {group === "finished"
            ? t("All installments paid")
            : [
                stats.overdue ? t("Overdue") : group === "active" && fullDate(stats.due),
                paidParts(plan),
              ]
                .filter(Boolean)
                .join(" · ")}
        </Muted>
      }
      value={
        group === "finished"
          ? money(plan.total, plan.currency)
          : roomy
            ? money(stats.remaining ?? 0, plan.currency)
            : say("{amount} left", { amount: money(stats.remaining ?? 0, plan.currency) })
      }
      tone={group === "active" ? undefined : "muted"}
      note={group === "finished" || !roomy ? undefined : "left"}
      after={
        group === "active" ? (
          <Progress
            tone="good"
            label={asTyped(plan.name)}
            value={(plan.payments.length / plan.count) * 100}
          />
        ) : null
      }
      says="Details"
      chevron
      onPress={() => detail.show(plan.id)}
      name={asTyped(plan.name)}
      menu={[
        ...(group === "active"
          ? [
              {
                id: "pay",
                label: "Record payment",
                icon: "pay" as const,
                onPress: () => open("installmentPayment", plan.id),
              },
            ]
          : []),
        ...actions(plan),
      ]}
    />
  );
  const plan = detail.record,
    stats = plan && commitmentStats(state, plan, "installment", today);
  return (
    <Body>
      <PageMenu items={[inCalendar(w)]} />
      <Hero
        label="Left to pay"
        value={money(total(active.map(({ plan, stats }) => inBase(state, stats.remaining, plan))))}
        testID="installments-left"
        note={
          active.length === 1
            ? "1 active plan"
            : say("{count} active plans", { count: active.length })
        }
        facts={
          active.length
            ? [
                {
                  label: "Per month on average",
                  value: money(
                    total(active.map(({ plan, stats }) => inBase(state, stats.monthly, plan))),
                  ),
                },
                {
                  label: "Paid so far",
                  value: money(
                    total(active.map(({ plan, stats }) => inBase(state, stats.paid, plan))),
                  ),
                },
              ]
            : []
        }
      />
      {all.length > searchable ? (
        <Field
          bare
          type="search"
          label="Search installments"
          value={words}
          onChange={setWords}
        />
      ) : null}
      <Groups
        groups={installmentGroups.map(({ group, title }) => ({
          title,
          rows: shown.filter((row) => row.group === group).map(line),
        }))}
      />
      {rows.length ? null : <NoMatch clear={() => setWords("")} />}
      {plan && stats ? (
        <Detail
          open={detail.open}
          onClose={detail.close}
          onClosed={detail.closed}
          title={asTyped(plan.name)}
          icon="installments"
          color={stats.complete ? colors.muted : undefined}
          value={money(stats.complete ? plan.total : (stats.remaining ?? 0), plan.currency)}
          subtitle={
            stats.complete
              ? t("All installments paid")
              : say("left of {amount}", { amount: money(plan.total, plan.currency) })
          }
          chips={
            plan.status === "paused" ? (
              <Chip>Paused</Chip>
            ) : plan.status === "cancelled" ? (
              <Chip>Cancelled</Chip>
            ) : stats.overdue ? (
              <Chip tone="danger">Overdue</Chip>
            ) : null
          }
          progress={
            stats.complete ? null : (
              <>
                <Progress
                  tone="good"
                  label={asTyped(plan.name)}
                  value={(plan.payments.length / plan.count) * 100}
                />
                <Muted>{paidParts(plan)}</Muted>
              </>
            )
          }
          main={
            stats.complete || plan.status !== "active" ? null : (
              <Button
                icon="pay"
                disabled={w.saving}
                onPress={() => open("installmentPayment", plan.id)}
              >
                Record payment
              </Button>
            )
          }
          facts={[
            ["Repeats", stats.complete ? "" : repeats(t, plan)],
            ["Paid so far", stats.paid && !stats.complete ? money(stats.paid, plan.currency) : ""],
            ...planFacts(state, plan),
          ]}
          actions={actions(plan)}
        >
          {stats.complete ? null : <Upcoming key={`${plan.id}-next`} plan={plan} />}
          <History
            key={plan.id}
            workspace={w}
            open={open}
            plan={plan}
            kind="installment"
            onLeave={detail.close}
          />
        </Detail>
      ) : null}
    </Body>
  );
}
/** The next parts to pay, each with its date. */
function Upcoming({ plan }: { plan: Installment }) {
  const paid = new Set(plan.payments.map(({ index }) => index)),
    left = Array.from({ length: plan.count }, (_, index) => index).filter(
      (index) => !paid.has(index),
    ),
    { shown, more } = useMore(left.length, 3);
  return (
    <Section title={<DetailHeading>Upcoming payments</DetailHeading>} action={more}>
      {left.slice(0, shown).map((index) => (
        <ListRow
          key={index}
          title={fullDate(commitmentDue(plan, index))}
          subtitle={say("Payment {number}", { number: index + 1 })}
          value={money(installmentAmount(plan, index), plan.currency)}
        />
      ))}
    </Section>
  );
}
