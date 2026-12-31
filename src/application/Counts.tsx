import React from "react";
import { DetailRow } from "./Detail.tsx";
import { Label } from "./ui.tsx";
import { useAppearance } from "./appearance.tsx";
import { say } from "../sentences.ts";
import type { CollectionKey } from "../domain/types.ts";
import { type } from "./theme.ts";
/** Every kind of record a workspace has. The compiler asks for a name when one is added. */
export const kindNames: Record<CollectionKey, string> = {
  accounts: "Accounts",
  transactions: "Transactions",
  budgets: "Budgets",
  goals: "Goals",
  recurring: "Schedules",
  debts: "Debts & loans",
  projects: "Projects",
  warranties: "Warranties",
  cycleBudgets: "Cycle budgets",
  templates: "Templates",
  payees: "Payees & payers",
  tags: "Tags",
  subscriptions: "Subscriptions",
  installments: "Installments",
};
/** How many there are now of something, and how many after a change that takes some away. */
export function CountRow({
  name,
  now,
  after,
  lost = after < now,
}: {
  name: string;
  now: number;
  after: number;
  /** Whether any of those there are now go, as others can take their place. */
  lost?: boolean;
}) {
  const { colors } = useAppearance();
  return (
    <DetailRow
      label={name}
      value={
        <Label style={[type.rowAmount, lost && { color: colors.danger }]}>
          {say("{now} → {after}", { now, after })}
        </Label>
      }
    />
  );
}
