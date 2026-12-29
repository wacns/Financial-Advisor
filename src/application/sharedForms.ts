import type { FieldOption, FormField, FormSpec } from "./enhancementForms.ts";
import type {
  SharedAccountSummary,
  SharedInvite,
  SharedMember,
  SharedTransaction,
} from "./sharedAccounts.ts";
import { currencyCodes } from "../domain/model.ts";
import { must } from "../guards.ts";
import { bahrainDate } from "../locale.ts";
import { categoryName, say, unmarked } from "../sentences.ts";
/** The record a shared-account form edits: a transaction, member or invitation. */
export type SharedRow = Partial<SharedTransaction> &
  Partial<SharedMember> &
  Partial<SharedInvite>;
const field = (
  label: string,
  name: string,
  value: unknown = "",
  type = "text",
  options?: readonly FieldOption[],
): FormField => ({
  label,
  name,
  value,
  type,
  options,
});
/** The form for one change to a shared account. Its kind is the name of the action it sends. */
export function sharedForm(
  kind: string,
  accountId: string,
  account: SharedAccountSummary | undefined,
  row: SharedRow = {},
): FormSpec {
  // Forms that edit the account itself only open while an account is shown.
  const shown = () => must(account, "shared account");
  let fields: FormField[] = [],
    values: Record<string, unknown> = { account_id: accountId },
    title = "",
    note = "",
    submitLabel = "Save";
  if (kind === "create") {
    title = "New shared account";
    fields = [
      field("Shared account name", "name"),
      field("Opening balance", "opening", "0", "number"),
      field(
        "Shared account currency",
        "currency",
        "BHD",
        "select",
        currencyCodes,
      ),
      field("Your display name", "display_name"),
    ];
    values.id = crypto.randomUUID();
    note =
      "This creates a separate shared ledger. Your personal accounts and transactions are not shared or copied.";
  } else if (kind === "accept") {
    title = "Join a shared account";
    fields = [
      field("One-use invitation code", "token"),
      field("Your display name", "display_name"),
    ];
    note =
      "Only accept a code from someone you trust. Your personal workspace remains private.";
  } else if (kind === "invite") {
    title = "Invite a member";
    fields = [
      field("Member access", "role", "viewer", "select", [
        { value: "viewer", label: "Viewer — read only" },
        { value: "editor", label: "Editor — record and edit transactions" },
      ]),
    ];
    note =
      "The code expires after seven days and can be used once. Share it yourself; no email or message is sent automatically.";
  } else if (kind === "save_transaction") {
    title = row.id ? "Edit shared transaction" : "Record shared transaction";
    fields = [
      field("Shared description", "name", row.name || ""),
      field("Shared direction", "type", row.type || "expense", "select", [
        "expense",
        "income",
      ]),
      field(
        say("Shared amount ({currency})", { currency: shown().currency }),
        "amount",
        row.amount ?? "",
        "number",
      ),
      field(
        "Shared transaction date",
        "date",
        row.date || bahrainDate(),
        "date",
      ),
      field(
        "Shared category",
        "category",
        unmarked(categoryName(row.category || "Other")),
      ),
      field("Shared payee / payer (optional)", "payee", row.payee || ""),
      field(
        "Shared tags (separated by commas)",
        "labels",
        (row.labels || []).join(", "),
      ),
      field("Shared note (optional)", "note", row.note || ""),
    ];
    values = {
      ...values,
      id: row.id || crypto.randomUUID(),
      ...(row.id ? { expected_revision: row.revision } : {}),
    };
    note =
      "Only this shared account is updated. Other members with access will see this transaction.";
  } else if (kind === "rename") {
    title = "Rename shared account";
    fields = [field("Shared account name", "name", shown().name)];
  } else if (kind === "set_role") {
    title = say("Change access: {name}", { name: String(row.display_name) });
    fields = [
      field("Member access", "role", row.role, "select", [
        "viewer",
        "editor",
      ]),
    ];
    values.user_id = row.user_id;
  } else {
    title =
      kind === "archive"
        ? shown().archived
          ? "Reopen shared account"
          : "Archive shared account"
        : kind === "leave"
          ? "Leave shared account"
          : kind === "remove_member"
            ? say("Remove {name}", { name: String(row.display_name) })
            : kind === "revoke_invite"
              ? "Revoke invitation"
              : "Delete shared transaction";
    values = {
      ...values,
      ...(kind === "archive"
        ? { archived: !shown().archived }
        : kind === "remove_member"
          ? { user_id: row.user_id }
          : kind === "delete_transaction"
            ? { id: row.id, expected_revision: row.revision }
            : kind === "revoke_invite"
              ? { id: row.id }
              : {}),
    };
    note =
      kind === "delete_transaction"
        ? "This removes the expense or income and recalculates the shared balance. Other members will see the change."
        : "Review this change before confirming. Personal accounts are unaffected.";
    submitLabel = "Confirm";
  }
  return {
    kind,
    title,
    fields,
    submitLabel,
    note,
    reportingCurrency: account?.currency || "BHD",
    values: {
      ...Object.fromEntries(fields.map((f) => [f.name, String(f.value ?? "")])),
      ...values,
    },
  };
}
