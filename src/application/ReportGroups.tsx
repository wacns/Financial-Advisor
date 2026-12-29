import React, { useState } from "react";
import { Button, Muted, Progress } from "./ui.tsx";
import Detail from "./Detail.tsx";
import ListRow from "./ListRow.tsx";
import type { IconName } from "./kit/iconNames.ts";
import { TransactionList } from "./TransactionList.tsx";
import { formatMoney as money } from "../locale.ts";
import { say } from "../sentences.ts";
import type { OpenForm } from "./screenTypes.ts";
import type { Transaction, Workspace } from "../domain/types.ts";
/** One line of a report, such as a category, and the transactions it is made of. */
export type ReportGroup = {
  id: string;
  title: string;
  amount: number;
  /** Of everything in the report, in percent. */
  share: number;
  transactions: Transaction[];
};
export function GroupRow({
  group,
  icon,
  onPress,
}: {
  group: ReportGroup;
  icon?: IconName;
  onPress: () => void;
}) {
  return (
    <ListRow
      icon={icon}
      title={group.title}
      value={money(group.amount)}
      note={
        group.share < 1 ? "Under 1%" : say("{percent}%", { percent: Math.round(group.share) })
      }
      after={<Progress tone="good" label={group.title} value={group.share} />}
      chevron
      onPress={onPress}
    />
  );
}
const page = 30;
/** The transactions behind one line of a report. */
export function GroupSheet({
  state,
  group,
  kind = "expense",
  open,
  sheet,
}: {
  state: Workspace;
  group: ReportGroup;
  kind?: "expense" | "income";
  open: OpenForm;
  sheet: { open: boolean; onClose: () => void; onClosed: () => void };
}) {
  const [shown, setShown] = useState(page),
    percent = Math.round(group.share);
  return (
    <Detail
      {...sheet}
      title={group.title}
      value={money(group.amount)}
      subtitle={
        <Muted>
          {percent < 1
            ? "Under 1%"
            : say(kind === "income" ? "{percent}% of income" : "{percent}% of spending", {
                percent,
              })}
        </Muted>
      }
      progress={<Progress tone="good" label={group.title} value={group.share} />}
    >
      <TransactionList
        title="Transactions"
        state={state}
        transactions={group.transactions.slice(0, shown)}
        open={open}
      />
      {group.transactions.length > shown ? (
        <Button secondary onPress={() => setShown(shown + page)}>
          Show more
        </Button>
      ) : null}
    </Detail>
  );
}
