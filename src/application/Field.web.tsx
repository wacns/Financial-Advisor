import React, { useEffect, useId, useRef, useState } from "react";
import { useAppearance } from "./appearance.tsx";
import { must } from "../guards.ts";
import { choicesOf, typedText, typingProblem } from "./fieldOptions.ts";
import { radius } from "./theme.ts";
import type { FieldModule, FieldProps } from "./fieldTypes.ts";
import type { Satisfies } from "../platform/contracts.ts";
import type * as Self from "./Field.web.tsx";
/**
 * Waits until the pointer is let go. A message that appears sooner moves the button someone is
 * pressing out from under the pointer, and the click is lost.
 */
function afterPress(run: () => void) {
  if (!document.querySelector(":active")) return run();
  const over = new AbortController();
  for (const end of ["pointerup", "pointercancel"])
    window.addEventListener(
      end,
      () => {
        over.abort();
        setTimeout(run);
      },
      { signal: over.signal },
    );
}
// React stringifies a controlled value itself; null and undefined leave the control uncontrolled.
const domValue = (value: unknown) => (value == null ? undefined : String(value));
export default function Field({
  label,
  name,
  value,
  onChange,
  type = "text",
  options,
  disabled = false,
  autoComplete,
  autoFocus,
  bare = false,
  error,
  max,
  onSubmit,
}: FieldProps) {
  const id = useId();
  const { colors, t, language } = useAppearance();
  const box = useRef<HTMLLabelElement>(null),
    [left, setLeft] = useState("");
  label = t(label);
  const problem = error || (left && typingProblem(type, String(value ?? ""), max)),
    said = problem ? { "aria-invalid": true, "aria-describedby": `${id}-problem` } : {},
    border = `1px solid ${problem ? colors.danger : colors.field}`;
  // Whoever just pressed Save is taken to what has to change.
  useEffect(() => {
    if (!error) return;
    box.current?.querySelector<HTMLElement>("input, select, textarea")?.focus();
    // With the message below it, which the focus alone leaves out of sight.
    box.current?.scrollIntoView({ block: "nearest" });
  }, [error]);
  return (
    <label
      ref={box}
      htmlFor={id}
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 6,
        fontSize: 14,
        lineHeight: "20px",
        fontWeight: 600,
        color: colors.ink,
        // Wide enough for a choice such as "Selected month" or a whole date.
        minWidth: type === "select" || type === "date" ? 160 : 130,
        flex: 1,
      }}
    >
      {bare ? null : label}
      {type === "select" ? (
        <select
          id={id}
          aria-label={label}
          {...said}
          name={name}
          value={domValue(value)}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
          style={{
            // iPhones zoom the page in on a smaller font when the field is tapped.
            fontSize: 16,
            fontWeight: 400,
            padding: "10px 12px",
            borderRadius: radius.control,
            minHeight: 44,
            background: colors.white,
            color: colors.ink,
            border,
          }}
        >
          {choicesOf(must(options, "select options"), t).map((choice) => (
            <option key={choice.value} value={choice.value}>
              {choice.label}
            </option>
          ))}
        </select>
      ) : type === "textarea" ? (
        <textarea
          id={id}
          aria-label={label}
          {...said}
          name={name}
          value={domValue(value)}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value)}
          rows={8}
          style={{
            fontSize: 16,
            fontWeight: 400,
            padding: 12,
            borderRadius: radius.control,
            width: "100%",
            boxSizing: "border-box",
            background: colors.white,
            color: colors.ink,
            border,
          }}
        />
      ) : (
        <input
          id={id}
          aria-label={label}
          {...said}
          name={name}
          value={domValue(value)}
          dir={
            type === "number" || type === "date" || type === "month"
              ? "ltr"
              : language === "ar"
                ? "rtl"
                : "ltr"
          }
          // The browser's own number field drops the Arabic decimal mark, which turns 12٫5 into
          // 125, and changes the amount when the page is scrolled over it.
          type={type === "number" ? "text" : type}
          inputMode={type === "number" ? "decimal" : undefined}
          placeholder={bare ? label : undefined}
          onChange={(e) => onChange(typedText(type, e.target.value, String(value ?? "")))}
          onBlur={({ target }) => afterPress(() => setLeft(target.value))}
          onKeyDown={(e) => {
            // An input method uses Enter to choose a word.
            if (e.key !== "Enter" || e.nativeEvent.isComposing || !onSubmit) return;
            e.preventDefault();
            onSubmit();
          }}
          disabled={disabled}
          autoComplete={autoComplete}
          autoFocus={autoFocus}
          style={{
            width: "100%",
            minWidth: 0,
            border,
            borderRadius: radius.control,
            fontSize: 16,
            padding: "10px 12px",
            minHeight: 44,
            background: colors.white,
            color: colors.ink,
            fontWeight: 400,
          }}
        />
      )}
      {problem ? (
        <span id={`${id}-problem`} role="alert" style={{ color: colors.danger, fontWeight: 500 }}>
          {t(problem)}
        </span>
      ) : null}
    </label>
  );
}
// Compile-time check that this module matches the Field contract.
export type FieldCheck = Satisfies<FieldModule, typeof Self>;
