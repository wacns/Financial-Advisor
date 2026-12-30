import type { Satisfies } from "../../platform/contracts.ts";
import type { HoldMenuModule, HoldMenuProps } from "./contracts.ts";
import type * as Self from "./HoldMenu.web.tsx";
/** In a browser the button at the end of the row is the way to its menu. */
export default function HoldMenu({ children }: HoldMenuProps) {
  return children;
}
// Compile-time check that this module matches the menu contract.
export type HoldMenuCheck = Satisfies<HoldMenuModule, typeof Self>;
