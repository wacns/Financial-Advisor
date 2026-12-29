import type { Satisfies } from "../../platform/contracts.ts";
import type { SwipeModule, SwipeProps } from "./contracts.ts";
import type * as Self from "./SwipeRow.web.tsx";
/** Swiping belongs to phones. In a browser the same actions are in the row's menu. */
export default function SwipeRow({ children }: SwipeProps) {
  return children;
}
// Compile-time check that this module matches the swipe contract.
export type SwipeCheck = Satisfies<SwipeModule, typeof Self>;
