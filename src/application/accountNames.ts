import type { Account } from "../domain/types.ts";
import { asTyped } from "../sentences.ts";
type Named = Pick<Account, "id" | "name" | "last4" | "currency">;
/**
 * The name of each account in a list, with what tells it apart when two have the same one, and with
 * its currency where that matters.
 */
export function accountNames(
  accounts: readonly Named[],
  withCurrency = false,
): (account: Named) => string {
  const plain = (account: Named) => account.name.trim().toLowerCase();
  return (account) => {
    const same = accounts.filter((other) => plain(other) === plain(account)),
      only = (key: "last4" | "currency") =>
        Boolean(account[key]) && same.every((one) => one.id === account.id || one[key] !== account[key]);
    return [
      asTyped(account.name),
      same.length < 2
        ? ""
        : only("last4")
          ? `•••• ${account.last4}`
          : only("currency")
            ? withCurrency
              ? ""
              : account.currency
            : // Nothing on record tells them apart, so they are counted.
              String(same.findIndex(({ id }) => id === account.id) + 1),
      withCurrency ? account.currency || "BHD" : "",
    ]
      .filter(Boolean)
      .join(" · ");
  };
}
