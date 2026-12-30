import { AppState } from "react-native";
import type { Leave, Satisfies } from "./contracts.ts";
import type * as Self from "./leave.native.ts";
// A phone app cannot ask before it is closed; it can only save when it leaves the foreground.
export function subscribeLeave(
  onLeave: () => void,
  _hasUnsaved: () => boolean,
): () => void {
  const subscription = AppState.addEventListener("change", (state) => {
    if (state !== "active") onLeave();
  });
  return () => subscription.remove();
}
// Compile-time check that this module matches the leave contract.
export type LeaveCheck = Satisfies<Leave, typeof Self>;
