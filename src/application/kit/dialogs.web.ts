import { useEffect, useRef } from "react";
const dialog = '[aria-modal="true"]';
/** What had the focus last in the page itself, for when the sheet or menu over it has closed. */
let last: HTMLElement | null = null;
document.addEventListener("focusin", ({ target }) => {
  if (target instanceof HTMLElement && !target.closest(dialog)) last = target;
});
/** Puts the focus back where it was, unless something else has it by now. */
export function returnFocus() {
  setTimeout(() => {
    if (document.activeElement !== document.body || document.querySelector(dialog)) return;
    const place = last?.isConnected ? last : document.getElementById("main");
    place?.focus({ preventScroll: true });
  }, 30);
}
let left = 0;
/**
 * The second press of a double click on Save lands on whatever was behind the dialog, such as the
 * Close button of the details it was opened from. That press was not meant for it.
 */
document.addEventListener(
  "click",
  (event) => {
    if (event.detail < 2 || event.timeStamp - left > 600) return;
    event.stopPropagation();
    event.preventDefault();
  },
  true,
);
export const useOnePress = (open: boolean) =>
  useEffect(() => {
    if (!open) return;
    return () => {
      left = performance.now();
    };
  }, [open]);
/** The dialogs that are open, the one on top last. */
const stack: object[] = [];
/**
 * Escape closes a dialog only once it has faded in. This closes it before that too, and keeps the
 * key from the dialog below. The dialog says that it has arrived with the function this returns.
 */
export function useEarlyEscape(open: boolean, leave: () => void): () => void {
  const arrived = useRef(false),
    latest = useRef(leave);
  latest.current = leave;
  useEffect(() => {
    if (!open) return;
    arrived.current = false;
    stack.push(latest);
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || arrived.current || stack.at(-1) !== latest) return;
      event.stopImmediatePropagation();
      latest.current();
    };
    document.addEventListener("keyup", escape, true);
    return () => {
      document.removeEventListener("keyup", escape, true);
      stack.splice(stack.indexOf(latest), 1);
    };
  }, [open]);
  return () => {
    arrived.current = true;
  };
}
