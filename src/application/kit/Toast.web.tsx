import React, { useEffect, useRef } from "react";
import { View } from "react-native";
import type { Satisfies } from "../../platform/contracts.ts";
import type { ToastModule, ToastProps } from "./contracts.ts";
import { returnFocus } from "./dialogs.web.ts";
import { ToastBody, toastTime } from "./ToastBody.tsx";
import type * as Self from "./Toast.web.tsx";
/** A message that floats over the page and leaves by itself, unless someone is on it. */
export default function Toast({ text, tone, action, onDismiss, bottom }: ToastProps) {
  const held = useRef(false),
    box = useRef<React.ComponentRef<typeof View>>(null),
    choice = Boolean(action);
  useEffect(() => {
    if (tone === "problem") return;
    let left = toastTime(text, choice);
    const timer = setInterval(() => {
      if (held.current) return;
      left -= 250;
      if (left <= 0) onDismiss();
    }, 250);
    return () => clearInterval(timer);
  }, [text, tone, choice, onDismiss]);
  // The message stands at the end of the page, too many presses of Tab away. So the first one leads to
  // its button, and the next one back to where the person was.
  useEffect(() => {
    if (!choice) return;
    let offered = false;
    const tab = (event: KeyboardEvent) => {
      const place: unknown = box.current;
      if (event.key !== "Tab" || !(place instanceof HTMLElement)) return;
      const within = place.contains(document.activeElement);
      if (within ? place.querySelectorAll("button").length > 1 : offered || event.shiftKey) return;
      if (!within && document.querySelector('[aria-modal="true"]')) return;
      event.preventDefault();
      if (within) returnFocus(true);
      else place.querySelector("button")?.focus();
      offered = true;
    };
    document.addEventListener("keydown", tab, true);
    return () => {
      document.removeEventListener("keydown", tab, true);
      // Its button is gone, and the focus with it.
      returnFocus();
    };
  }, [text, choice]);
  const hold = (value: boolean) => () => {
    held.current = value;
  };
  return (
    <View
      style={{
        position: "fixed",
        // react-native-web gives its dialogs 9999.
        zIndex: 10000,
        bottom,
        left: 16,
        right: 16,
        alignItems: "center",
        // Only the message itself takes the pointer, not the empty room beside it.
        pointerEvents: "none",
      }}
    >
      <View
        ref={box}
        accessibilityLiveRegion="polite"
        {...{
          role: "status",
          dataSet: { toast: "" },
          onMouseEnter: hold(true),
          onMouseLeave: hold(false),
          onFocus: hold(true),
          onBlur: hold(false),
        }}
        style={{ maxWidth: "100%", pointerEvents: "auto" }}
      >
        <ToastBody text={text} tone={tone} action={action} onDismiss={onDismiss} />
      </View>
    </View>
  );
}
// Compile-time check that this module matches the toast contract.
export type ToastCheck = Satisfies<ToastModule, typeof Self>;
