import React, { useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import type { Satisfies } from "../../platform/contracts.ts";
import { Label } from "../Label.tsx";
import type { RollingModule, RollingProps } from "./contracts.ts";
import { covered } from "./cover.ts";
import { useStill } from "./motion";
import { useRoll } from "./digits.ts";
import type { Roll } from "./digits.ts";
import { time } from "./timing.ts";
import type * as Self from "./Rolling.web.tsx";
/** The digits on their way. The movement itself is in web.css. */
function Row({ roll, style, onEnd }: { roll: Roll; onEnd: (id: number) => void } & Pick<RollingProps, "style">) {
  const end = useRef(onEnd),
    // Saving a form changes the page while the form is still over it.
    [wait] = useState(() => (covered() ? time.move : 0));
  end.current = onEnd;
  const { id } = roll,
    way = roll.up ? "up" : "down";
  useEffect(() => {
    const timer = setTimeout(() => end.current(id), wait + time.settle);
    return () => clearTimeout(timer);
  }, [id, wait]);
  return (
    <View style={styles.row}>
      {roll.places.map(({ key, from, to }) =>
        from === undefined ? (
          <Label key={key} style={style}>
            {to}
          </Label>
        ) : (
          <View key={key} style={styles.place}>
            <View {...{ dataSet: { roll: `in-${way}` } }} style={{ animationDelay: `${wait}ms` }}>
              <Label style={style}>{to}</Label>
            </View>
            <View {...{ dataSet: { roll: `out-${way}` }, "aria-hidden": true }} style={[styles.going, { animationDelay: `${wait}ms` }]}>
              <Label style={style}>{from}</Label>
            </View>
          </View>
        ),
      )}
    </View>
  );
}
/** An amount whose digits roll to a new value, and which is ordinary text the rest of the time. */
export default function Rolling({ children, style, testID }: RollingProps) {
  const { roll, done } = useRoll(children, useStill());
  return roll ? (
    <View testID={testID}>
      <Row key={roll.id} roll={roll} style={style} onEnd={done} />
    </View>
  ) : (
    <Label testID={testID} style={style}>
      {children}
    </Label>
  );
}
const styles = StyleSheet.create({
  row: { flexDirection: "row", direction: "ltr" },
  place: { overflow: "hidden" },
  going: { position: "absolute", top: 0, left: 0 },
});
// Compile-time check that this module matches the rolling contract.
export type RollingCheck = Satisfies<RollingModule, typeof Self>;
