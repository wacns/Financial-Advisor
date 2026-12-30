// Props shared by the web and native Field components; both variants check themselves against them.
import type { ComponentType } from "react";
import type { TextInputProps } from "react-native";
import type { FieldOption } from "./enhancementForms.ts";

export type FieldProps = {
  label: string;
  name?: string;
  /** The form's current value; forms hold whatever they were opened with. */
  value?: unknown;
  /** Receives the new text, or the chosen option's value for selects. */
  onChange: (value: string) => void;
  /** text, search, select, textarea, number, date, month, email or password. */
  type?: string;
  options?: readonly FieldOption[];
  disabled?: boolean;
  autoComplete?: TextInputProps["autoComplete"];
  /** Ready for typing as soon as it is shown. */
  autoFocus?: boolean;
  /** Without the label above it, which then stands in the empty field. For a search. */
  bare?: boolean;
  /** What is wrong with it. The field shows this below, and takes the focus. */
  error?: string;
  /** How many characters of a text are kept. */
  max?: number;
  /** A number that may be below zero, which needs a keyboard with a minus sign. */
  signed?: boolean;
  /** Pressing Enter, or the keyboard's own button for it. */
  onSubmit?: () => void;
};
export interface FieldModule {
  default: ComponentType<FieldProps>;
}
