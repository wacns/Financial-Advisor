import React from "react";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import type { Satisfies } from "../platform/contracts.ts";
import type { FormScrollModule, FormScrollProps } from "./formScrollTypes.ts";
import type * as Self from "./FormScroll.native.tsx";
/** A whole screen that is a form. The field in use stays above the keyboard. */
export default function FormScroll(props: FormScrollProps) {
  return <KeyboardAwareScrollView bottomOffset={64} keyboardShouldPersistTaps="handled" {...props} />;
}
// Compile-time check that this module matches its contract.
export type FormScrollCheck = Satisfies<FormScrollModule, typeof Self>;
