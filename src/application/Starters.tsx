import React from "react";
import { StyleSheet, View } from "react-native";
import { PressChip } from "./FilterChip.tsx";
import type { OpenForm } from "./screenTypes.ts";
import type { Starter } from "./starterForms.ts";
import { space } from "./theme.ts";
/** Quicker ways into the form of an empty page. */
export default function Starters({
  kind,
  starters,
  open,
}: {
  kind: string;
  starters: Starter[];
  open: OpenForm;
}) {
  return (
    <View style={styles.starters}>
      {starters.map(({ label, icon, draft }) => (
        <PressChip key={label} icon={icon} onPress={() => open(kind, null, { draft })}>
          {label}
        </PressChip>
      ))}
    </View>
  );
}
const styles = StyleSheet.create({
  starters: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    columnGap: space.xs,
    marginTop: space.xs,
  },
});
