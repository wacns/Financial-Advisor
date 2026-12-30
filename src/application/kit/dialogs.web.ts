import { useEffect, useRef } from "react";
const dialog = '[aria-modal="true"]';
/** What had the focus last in the page itself, for when the sheet or menu over it has closed. */
let last: HTMLElement | null = null;
document.addEventListener("focusin", ({ target }) => {
  if (target instanceof HTMLElement && !target.closest(`${dialog}, [data-toast]`)) last = target;
});
/** Puts the focus back where it was, unless something else has it by now or it is to be moved anyway. */
export function returnFocus(anyway = false) {
  setTimeout(() => {
    if (document.querySelector(dialog)) return;
    if (document.activeElement !== document.body && !anyway) return;
    const place = last?.isConnected ? last : document.getElementById("main");
    place?.focus({ preventScroll: true });
  }, 30);
}
/** The last press, and when the first of the presses in that place was. */
let pressed = { x: -100, y: -100, at: -Infinity, since: -Infinity },
  /** When a sheet or menu last came up or closed. */
  changed = -Infinity,
  /** Whether someone only wanted to be rid of the last one. */
  dropped = false,
  /** Whether what is pressed right now is Escape, or beside a dialog. */
  leaving = false;
/**
 * The second half of a double press on Save, or on what opens a menu, lands on whatever is there by
 * then: a row behind the dialog, or the first thing in the menu. It was not meant for that. Someone
 * who still presses there after a moment does mean it.
 */
document.addEventListener(
  "click",
  (event) => {
    leaving = false;
    // Enter and the space bar press what has the focus, wherever that is.
    if (!event.detail) return;
    const { clientX: x, clientY: y, timeStamp: at, detail } = event,
      wait = at - pressed.at,
      again = wait < 700 && Math.hypot(x - pressed.x, y - pressed.y) < 24;
    pressed = { x, y, at, since: again ? pressed.since : at };
    if (!again || changed < pressed.since || at - changed > (dropped ? 500 : 1000)) return;
    // A mouse says itself what belongs to a double click. A finger does not.
    const finger = event instanceof PointerEvent && event.pointerType !== "mouse";
    // Whoever pressed beside a menu may well mean what is there now.
    if (detail < 2 && (!finger || wait > 500 || dropped)) return;
    event.stopPropagation();
    event.preventDefault();
  },
  true,
);
document.addEventListener(
  "keydown",
  (event) => {
    leaving = event.key === "Escape";
  },
  true,
);
/**
 * Keeps presses that repeat from doing more than the first one did. Returns what a press beside the
 * dialog does: it closes it, unless the dialog has only just come up under the finger.
 */
export function useOnePress(open: boolean, leave: () => void): () => void {
  const since = useRef(0);
  useEffect(() => {
    if (!open) return;
    since.current = changed = performance.now();
    dropped = false;
    return () => {
      changed = performance.now();
      dropped = leaving;
      leaving = false;
    };
  }, [open]);
  return () => {
    if (performance.now() - since.current < 500) return;
    leaving = true;
    leave();
  };
}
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
