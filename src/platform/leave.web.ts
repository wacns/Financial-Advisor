import type { Leave, Satisfies } from "./contracts.ts";
import type * as Self from "./leave.web.ts";
export function subscribeLeave(
  onLeave: () => void,
  hasUnsaved: () => boolean,
): () => void {
  const hidden = () => {
    if (document.visibilityState === "hidden") onLeave();
  };
  const warn = (event: BeforeUnloadEvent) => {
    onLeave();
    // Electron cancels closing the window without showing a prompt, so desktop never blocks it.
    if (!globalThis.financialAdvisorDesktop && hasUnsaved())
      event.preventDefault();
  };
  document.addEventListener("visibilitychange", hidden);
  window.addEventListener("pagehide", onLeave);
  window.addEventListener("beforeunload", warn);
  return () => {
    document.removeEventListener("visibilitychange", hidden);
    window.removeEventListener("pagehide", onLeave);
    window.removeEventListener("beforeunload", warn);
  };
}
// Compile-time check that this module matches the leave contract.
export type LeaveCheck = Satisfies<Leave, typeof Self>;
