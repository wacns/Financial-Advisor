import React from "react";
import { Pressable } from "react-native";
import type { Satisfies } from "../../platform/contracts.ts";
import type { PressModule, PressProps } from "./contracts.ts";
import type * as Self from "./Press.web.tsx";
/** A pressable that gives way under a finger. The movement itself is in web.css. */
export default function Press({ children, style, give = 0.97, feel, ...props }: PressProps) {
  return (
    <Pressable
      {...props}
      {...{ dataSet: { press: give < 1 ? "gives" : "still" } }}
      style={({ pressed, hovered }) => [
        typeof style === "function" ? style({ pressed, hovered: Boolean(hovered) }) : style,
        pressed && (give < 1 ? { transform: [{ scale: give }] } : { opacity: 0.7 }),
      ]}
    >
      {children}
    </Pressable>
  );
}
// Compile-time check that this module matches the press contract.
export type PressCheck = Satisfies<PressModule, typeof Self>;
