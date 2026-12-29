import React from "react";
import { View } from "react-native";
import { useAppearance } from "./appearance.tsx";
import ListRow from "./ListRow.tsx";
import { categoryIcon } from "./accountIcon.ts";
import { Empty, Section, fromTo } from "./ui.tsx";
import Icon from "./kit/Icon";
import type { MenuItem } from "./kit/contracts.ts";
import type { IconName } from "./kit/iconNames.ts";
import { formatDate, formatMoney as money } from "../locale.ts";
import { asTyped, categoryName, say } from "../sentences.ts";
import { copyTransaction } from "../domain/ledger.ts";
import type { OpenForm } from "./screenTypes.ts";
import type { Transaction, Workspace } from "../domain/types.ts";
const icons: Record<Transaction["type"], IconName> = {
  income: "in",
  expense: "out",
  transfer: "transfer",
  adjustment: "adjust",
};
/** One entry of the ledger. Pressing it edits it, and its menu holds the rest. */
const TransactionRow = React.memo(function TransactionRow({
  state,
  transaction: t,
  dated,
  brief,
  inAccount,
  inCategory,
  open,
  onPin,
}: {
  state: Workspace;
  transaction: Transaction;
  inAccount?: string;
  inCategory?: string;
  /** Says the date as well, where no day stands above the row. */
  dated: boolean;
  /** Leaves out the account, for a first look. */
  brief?: boolean;
  open?: OpenForm;
  onPin?: (id: string) => void;
}) {
  const { colors, language, t: translate } = useAppearance();
  const account = (id?: string) => state.accounts.find((a) => a.id === id),
    accountName = (id?: string) => {
      const name = account(id)?.name;
      return name ? asTyped(name) : translate("Account");
    };
  const payee = t.payeeId ? state.payees?.find((p) => p.id === t.payeeId)?.name : undefined;
  const about = [
      dated ? formatDate(t.date) : "",
      t.type === "transfer"
        ? fromTo(language, accountName(t.accountId), accountName(t.toAccountId))
        : [
            t.category === inCategory ? "" : translate(categoryName(t.category)),
            brief || t.accountId === inAccount ? "" : accountName(t.accountId),
          ]
            .filter(Boolean)
            .join(" · "),
    ],
    extra = [
      payee ? asTyped(payee) : "",
      ...(t.labels ?? []).map(asTyped),
      t.location ? asTyped(t.location) : "",
      (t.rewardPoints ?? 0) > 0
        ? translate(say("{count} reward points", { count: t.rewardPoints ?? 0 }))
        : "",
    ].filter(Boolean);
  const menu: MenuItem[] = open
    ? [
        { id: "edit", label: "Edit", icon: "edit", onPress: () => open("editTransaction", t.id) },
        ...(onPin
          ? [
              {
                id: "pin",
                label: t.pinned ? "Unpin" : "Pin",
                icon: t.pinned ? ("unpin" as const) : ("pin" as const),
                onPress: () => onPin(t.id),
              },
            ]
          : []),
        {
          id: "copy",
          label: "Copy",
          icon: "copy",
          onPress: () =>
            open(t.type === "transfer" ? "transfer" : "transaction", null, {
              draft: copyTransaction(t),
            }),
        },
        {
          id: "template",
          label: "Save as template",
          icon: "template",
          onPress: () => open("template", null, { transactionId: t.id }),
        },
        {
          id: "delete",
          label: "Delete",
          icon: "delete",
          danger: true,
          onPress: () => open("deleteTransaction", t.id),
        },
      ]
    : [];
  return (
    <ListRow
      testID="transaction-row"
      icon={
        (t.type === "expense" && categoryIcon(t.category, state.settings.categoryStyles)) ||
        icons[t.type]
      }
      color={t.type === "income" ? colors.income : undefined}
      title={asTyped(t.name)}
      name={t.name}
      subtitle={[about.filter(Boolean).join(" · "), extra.join(" · ")].filter(Boolean).join("\n")}
      value={
        (t.type === "income" ? "+" : t.type === "expense" ? "−" : "") +
        money(t.amount, t.currency || account(t.accountId)?.currency || "BHD")
      }
      valueTestID={t.type === "income" ? "positive" : "transaction-amount"}
      tone={t.type === "income" ? "income" : undefined}
      note={t.pinned ? <Icon name="pin" size={14} color={colors.accent} /> : undefined}
      says={open ? "Edit" : undefined}
      onPress={open ? () => open("editTransaction", t.id) : undefined}
      menu={menu}
      leading={
        onPin
          ? {
              label: t.pinned ? "Unpin" : "Pin",
              icon: t.pinned ? "unpin" : "pin",
              onSwipe: () => onPin(t.id),
            }
          : undefined
      }
      trailing={
        open
          ? {
              label: "Delete",
              icon: "delete",
              danger: true,
              leaves: true,
              onSwipe: () => open("deleteTransaction", t.id),
            }
          : undefined
      }
    />
  );
});
export function TransactionList({
  state,
  transactions,
  open,
  onPin,
  title,
  action,
  dated = true,
  brief,
  inAccount,
  inCategory,
  empty = "No transactions match this view.",
}: {
  state: Workspace;
  transactions: Transaction[];
  /** Without it the list is read-only. */
  open?: OpenForm;
  onPin?: (id: string) => void;
  title?: React.ReactNode;
  action?: React.ReactNode;
  dated?: boolean;
  brief?: boolean;
  /** The account or category the list is about, which its rows then leave out. */
  inAccount?: string;
  inCategory?: string;
  empty?: string;
}) {
  return (
    <View testID="transaction-list">
      <Section title={title} action={action}>
        {transactions.length ? (
          transactions.map((t) => (
            <TransactionRow
              key={t.id}
              state={state}
              transaction={t}
              dated={dated}
              brief={brief}
              inAccount={inAccount}
              inCategory={inCategory}
              open={open}
              onPin={onPin}
            />
          ))
        ) : (
          <Empty>{empty}</Empty>
        )}
      </Section>
    </View>
  );
}
