import type { Satisfies } from "../../platform/contracts.ts";
import type { SkipLinkModule } from "./contracts.ts";
import type * as Self from "./SkipLink.native.tsx";
/** Phones have no Tab key to skip anything with. */
export default function SkipLink() {
  return null;
}
// Compile-time check that this module matches the skip link contract.
export type SkipLinkCheck = Satisfies<SkipLinkModule, typeof Self>;
