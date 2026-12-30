import React from "react";
import { View } from "react-native";
import { useAppearance } from "./appearance.tsx";
import { Body, Button, Chip, Columns, Empty, Hero, Muted, Progress, Section } from "./ui.tsx";
import type { Fact } from "./ui.tsx";
import Detail, { useDetail } from "./Detail.tsx";
import DueLine from "./DueLine.tsx";
import ListRow from "./ListRow.tsx";
import { useMore } from "./useMore.tsx";
import { useGrowing } from "./kit/growing.ts";
import { fullDate, total } from "./plans.ts";
import { recordValue } from "../domain/model.ts";
import { bahrainDate, formatMoney as money, toFils } from "../locale.ts";
import { dueStatus } from "../planning.ts";
import { asTyped, say } from "../sentences.ts";
import type { OpenForm, ScreenProps } from "./screenTypes.ts";
import type { Debt, Transaction, Workspace } from "../domain/types.ts";
const isLent = (d: Debt) => d.direction === "lent",
  isRepaid = (d: Debt) => d.balance <= 0,
  repaid = (d: Debt) => (1 - d.balance / d.originalBalance) * 100;
const latestFirst = (a: Transaction, b: Transaction) => b.date.localeCompare(a.date);
/** Amounts of several debts together, in the reporting currency. */
const together = (state: Workspace, debts: Debt[], amount: (d: Debt) => number) =>
  total(
    debts.map((d) =>
      toFils(recordValue(state, { amount: amount(d), currency: d.currency || "BHD" })),
    ),
  );
export function Debts({ workspace: w, open }: Pick<ScreenProps, "workspace" | "open">) {
  const { colors, t } = useAppearance(),
    { state } = w,
    today = bahrainDate(),
    detail = useDetail(state.debts);
  if (!state.debts.length)
    return (
      <Section>
        <Empty
          icon="debts"
          title="No debts yet"
          action={{ label: "Add debt", onPress: () => open("debt") }}
        >
          Add a debt to track its outstanding principal and repayment history.
        </Empty>
      </Section>
    );
  const debts = [...state.debts].sort(
      (a, b) =>
        Number(isRepaid(a)) - Number(isRepaid(b)) || a.nextDue.localeCompare(b.nextDue),
    ),
    owed = debts.filter((d) => !isLent(d)),
    lent = debts.filter(isLent),
    // Someone who only lends money comes for what they will get back.
    main = owed.length ? owed : lent,
    unpaid = main.filter((d) => !isRepaid(d)),
    base = state.settings.base,
    repayments = state.transactions.filter((t) => t.debtId).sort(latestFirst),
    converted = debts.some((d) => !isRepaid(d) && (d.currency || "BHD") !== base);
  const facts: Fact[] = [];
  if (unpaid.length)
    facts.push({
      label: "Planned each month",
      value: money(together(state, unpaid, (d) => Math.min(d.installment, d.balance))),
    });
  if (owed.length && lent.some((d) => !isRepaid(d)))
    facts.push({ label: "Owed to me", value: money(together(state, lent, (d) => d.balance)) });
  const list = (title: string, rows: Debt[]) =>
    rows.length ? (
      <Section title={title}>
        {rows.map((d) => {
          const when = isRepaid(d)
            ? t("Repaid")
            : `${t(dueStatus(d.nextDue))} · ${fullDate(d.nextDue)}`;
          return (
            <ListRow
              key={d.id}
              testID="debt-card"
              icon="debts"
              color={isLent(d) ? colors.income : undefined}
              title={asTyped(d.name)}
              subtitle={
                <DueLine late={!isRepaid(d) && d.nextDue < today} income={isLent(d)}>
                  {when}
                </DueLine>
              }
              says={when}
              value={money(d.balance, d.currency || "BHD")}
              valueTestID="plan-big-number"
              tone={isRepaid(d) ? "muted" : undefined}
              after={<Progress tone="good" label={asTyped(d.name)} value={repaid(d)} />}
              chevron
              onPress={() => detail.show(d.id)}
            />
          );
        })}
      </Section>
    ) : null;
  const d = detail.record;
  return (
    <Body>
      <Hero
        label={main === owed ? "Total I owe" : "Owed to me"}
        value={money(together(state, main, (row) => row.balance))}
        note={
          converted
            ? say("Converted to {currency} at your saved exchange rates", { currency: base })
            : undefined
        }
        facts={facts}
      />
      <Columns>
        <Body>
          {list("I owe", owed)}
          {list("Owed to me", lent)}
        </Body>
        {repayments.length ? <Repayments state={state} rows={repayments} open={open} /> : null}
      </Columns>
      {d ? (
        <DebtSheet
          state={state}
          debt={d}
          open={open}
          saving={w.saving}
          sheet={{ open: detail.open, onClose: detail.close, onClosed: detail.closed }}
        />
      ) : null}
    </Body>
  );
}
/** One repayment, by what it took off the debt, in the currency of the debt. */
function RepaymentRow({
  state,
  transaction: t,
  debt,
  open,
}: {
  state: Workspace;
  transaction: Transaction;
  /** Left out where the debt is already named above the list. */
  debt?: Debt;
  open: OpenForm;
}) {
  const own = state.debts.find((d) => d.id === t.debtId),
    account = state.accounts.find((a) => a.id === t.accountId),
    currency = own?.currency || "BHD",
    principal = Number(t.principal),
    paidIn = t.currency || account?.currency || "BHD";
  const lines = [
    [debt ? "" : fullDate(t.date), account ? asTyped(account.name) : ""].filter(Boolean).join(" · "),
    // Interest and fees, or another currency, make the payment differ from what it took off.
    paidIn !== currency || toFils(t.amount) !== toFils(principal)
      ? say("Paid: {amount}", { amount: money(t.amount, paidIn) })
      : "",
  ].filter(Boolean);
  const name = debt ? fullDate(t.date) : asTyped(own?.name ?? t.name);
  return (
    <ListRow
      icon={t.type === "income" ? "in" : "out"}
      title={name}
      // Each line finds its own direction in Arabic.
      subtitle={
        <View>
          {lines.map((line) => (
            <Muted key={line}>{line}</Muted>
          ))}
        </View>
      }
      value={money(principal, currency)}
      menu={[
        {
          id: "delete",
          label: "Delete repayment",
          icon: "delete",
          danger: true,
          onPress: () => open("deleteTransaction", t.id),
        },
      ]}
    />
  );
}
function Repayments({
  state,
  rows,
  open,
}: {
  state: Workspace;
  rows: Transaction[];
  open: OpenForm;
}) {
  const shown = useGrowing(rows.length);
  return (
    <Section title="Repayments" testID="planning-history">
      {rows.slice(0, shown).map((t) => (
        <RepaymentRow key={t.id} state={state} transaction={t} open={open} />
      ))}
    </Section>
  );
}
function DebtSheet({
  state,
  debt: d,
  open,
  saving,
  sheet,
}: {
  state: Workspace;
  debt: Debt;
  open: OpenForm;
  saving: boolean;
  sheet: { open: boolean; onClose: () => void; onClosed: () => void };
}) {
  const currency = d.currency || "BHD",
    done = isRepaid(d),
    late = !done && d.nextDue < bahrainDate(),
    history = state.transactions.filter((t) => t.debtId === d.id).sort(latestFirst),
    { shown, more } = useMore(history.length, 5);
  return (
    <Detail
      {...sheet}
      title={asTyped(d.name)}
      icon="debts"
      value={money(d.balance, currency)}
      subtitle={isLent(d) ? "Still owed to me" : "Still to repay"}
      chips={
        done ? (
          <Chip tone="good">Repaid</Chip>
        ) : late ? (
          <Chip tone={isLent(d) ? "attention" : "danger"}>Overdue</Chip>
        ) : null
      }
      progress={<Progress tone="good" label="Repaid so far" value={repaid(d)} />}
      main={
        done ? null : (
          <Button
            icon={isLent(d) ? "in" : "pay"}
            disabled={saving}
            onPress={() => open("repayment", d.id)}
          >
            Record repayment
          </Button>
        )
      }
      facts={[
        ["Next due date", done ? "" : fullDate(d.nextDue)],
        ["Planned monthly payment", done ? "" : money(d.installment, currency)],
        [
          "Repaid so far",
          say("{amount} · {percent}%", {
            amount: money((toFils(d.originalBalance) - toFils(d.balance)) / 1000, currency),
            percent: Math.round(repaid(d)),
          }),
        ],
        ["Original amount", money(d.originalBalance, currency)],
        [isLent(d) ? "Lent to" : "Borrowed from", d.lender ? asTyped(d.lender) : ""],
      ]}
      actions={[
        { id: "edit", label: "Edit debt", icon: "edit", onPress: () => open("editDebt", d.id) },
        {
          id: "delete",
          label: "Delete debt",
          icon: "delete",
          danger: true,
          onPress: () => open("deleteDebt", d.id),
        },
      ]}
    >
      {history.length ? (
        <Section title="Repayments">
          {history.slice(0, shown).map((t) => (
            <RepaymentRow key={t.id} state={state} transaction={t} debt={d} open={open} />
          ))}
          {more}
        </Section>
      ) : null}
    </Detail>
  );
}
