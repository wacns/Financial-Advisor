import React from "react";
import { useAppearance } from "./appearance.tsx";
import { Muted } from "./ui.tsx";
/**
 * When something is due, under its name in a list: red once it is late, and copper when it is money
 * that should have come in. A row does not read this line aloud, so give it to `says` as well.
 */
export default function DueLine({
  late,
  income = false,
  children,
}: {
  late: boolean;
  income?: boolean;
  children: string;
}) {
  const { colors } = useAppearance();
  return (
    <Muted
      style={late && { color: income ? colors.attention : colors.danger, fontWeight: "600" }}
    >
      {children}
    </Muted>
  );
}
