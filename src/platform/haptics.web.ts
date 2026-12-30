import type { Haptics } from "../application/kit/contracts.ts";
import type { Satisfies } from "./contracts.ts";
import type * as Self from "./haptics.web.ts";
export function selected(): void {}
export function tapped(): void {}
export function succeeded(): void {}
export function failed(): void {}
// Compile-time check that this module matches the haptics contract.
export type HapticsCheck = Satisfies<Haptics, typeof Self>;
