import React from "react";
import { ScrollView } from "react-native";
import type { Satisfies } from "../platform/contracts.ts";
import type { FormScrollModule, FormScrollProps } from "./formScrollTypes.ts";
import type * as Self from "./FormScroll.web.tsx";
/** A whole screen that is a form. Browsers keep the field in use in view by themselves. */
export default function FormScroll(props: FormScrollProps) {
  return <ScrollView {...props} />;
}
// Compile-time check that this module matches its contract.
export type FormScrollCheck = Satisfies<FormScrollModule, typeof Self>;
