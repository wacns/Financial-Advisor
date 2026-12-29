import type { TransactionType } from "../domain/types.ts";
import type { IconName } from "./kit/iconNames.ts";
/** The form that records the next payment of a plan, by the list the plan is in. */
export const paymentForm = {
  recurring: "record",
  debt: "repayment",
  subscription: "subscriptionPayment",
  installment: "installmentPayment",
} as const;
const ofType = {
  expense: "bills",
  income: "salary",
  transfer: "transfer",
  adjustment: "adjust",
} as const satisfies Record<TransactionType, IconName>;
const ofKind = {
  debt: "debts",
  subscription: "subscriptions",
  installment: "installments",
} as const satisfies Record<string, IconName>;
/** The icon of a planned payment, the same one on every page. */
export const planIcon = (
  kind: keyof typeof paymentForm,
  type: TransactionType = "expense",
): IconName => (kind === "recurring" ? ofType[type] : ofKind[kind]);
