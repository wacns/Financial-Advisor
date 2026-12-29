import type { Account, CategoryStyle } from "../domain/types.ts";
import type { IconName } from "./kit/iconNames.ts";
// Accounts are saved with one of these characters, which older versions of the app drew as is.
const saved: Record<string, IconName> = {
  "▰": "card",
  "◆": "accounts",
  "◈": "growth",
  "●": "salary",
  "♧": "savings",
  "⌂": "overview",
  "✦": "star",
};
/** What each saved character looks like, given what the automatic one comes to. */
export const savedIcons = (automatic: IconName): Record<string, IconName> => ({
  ...saved,
  "▣": automatic,
});
/** The icon someone chose for an account, or the one that suits its type. */
export function accountIcon(account: Pick<Account, "icon" | "type">): IconName {
  const chosen = account.icon ? saved[account.icon] : undefined;
  if (chosen) return chosen;
  switch (account.type) {
    case "Credit card":
      return "card";
    case "Savings":
    case "Fixed deposit":
      return "savings";
    case "Investment":
      return "growth";
    case "Loan":
      return "debts";
    case "Cash":
      return "wallet";
    default:
      return "accounts";
  }
}
const ofCategory: Record<string, IconName> = {
  Shopping: "shopping",
  "Food & drink": "food",
  Transport: "transport",
  Home: "overview",
  Health: "health",
  Entertainment: "fun",
  Utilities: "utilities",
  "Debts & loans": "debts",
  Income: "salary",
};
/**
 * The icon someone chose for a category, or the one that suits its name. A subcategory has that of
 * its parent.
 */
export function categoryIcon(path: string, styles: CategoryStyle[] = []): IconName | undefined {
  const parent = path.split(" / ")[0] ?? path;
  for (const name of [path, parent]) {
    const chosen = styles.find((style) => style.path === name)?.icon;
    if (chosen && saved[chosen]) return saved[chosen];
  }
  return ofCategory[parent];
}
