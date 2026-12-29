import React, { useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from "react-native-reanimated";
import type { SharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import type { Satisfies } from "../../platform/contracts.ts";
import { Label } from "../Label.tsx";
import type { RollingModule, RollingProps } from "./contracts.ts";
import { covered } from "./cover.ts";
import { useStill } from "./motion";
import { useRoll } from "./digits.ts";
import type { Place, Roll } from "./digits.ts";
import { time } from "./timing.ts";
import type * as Self from "./Rolling.native.tsx";
function Digit({
  place: { from, to },
  up,
  along,
  height,
  style,
}: { place: Place; up: boolean; along: SharedValue<number>; height: number } & Pick<RollingProps, "style">) {
  const side = up ? 1 : -1,
    coming = useAnimatedStyle(() => ({
      transform: [{ translateY: (1 - along.get()) * height * side }],
    })),
    going = useAnimatedStyle(() => ({ transform: [{ translateY: -along.get() * height * side }] }));
  if (from === undefined) return <Label style={style}>{to}</Label>;
  return (
    <View style={styles.place}>
      <Animated.View style={coming}>
        <Label style={style}>{to}</Label>
      </Animated.View>
      <Animated.View style={[styles.going, going]}>
        <Label style={style}>{from}</Label>
      </Animated.View>
    </View>
  );
}
function Row({ roll, height, style, onEnd }: { roll: Roll; height: number; onEnd: (id: number) => void } & Pick<RollingProps, "style">) {
  const along = useSharedValue(0),
    end = useRef(onEnd),
    // Saving a form changes the page while the form is still over it.
    [wait] = useState(() => (covered() ? time.move : 0));
  end.current = onEnd;
  const { id } = roll;
  useEffect(() => {
    const finish = () => end.current(id);
    along.set(
      withDelay(
        wait,
        withTiming(1, { duration: time.settle, easing: Easing.out(Easing.cubic) }, (finished) => {
          "worklet";
          if (finished) scheduleOnRN(finish);
        }),
      ),
    );
  }, [along, id, wait]);
  return (
    <View style={styles.row}>
      {roll.places.map((place) => (
        <Digit key={place.key} {...{ place, along, height, style }} up={roll.up} />
      ))}
    </View>
  );
}
/** An amount whose digits roll to a new value, and which is ordinary text the rest of the time. */
export default function Rolling({ children, style, testID }: RollingProps) {
  const { roll, done } = useRoll(children, useStill());
  if (!roll)
    return (
      <Label testID={testID} style={style}>
        {children}
      </Label>
    );
  return (
    <View accessible accessibilityLabel={children} testID={testID}>
      <Row
        key={roll.id}
        roll={roll}
        height={StyleSheet.flatten(style)?.lineHeight ?? 40}
        style={style}
        onEnd={done}
      />
    </View>
  );
}
const styles = StyleSheet.create({
  row: { flexDirection: "row", direction: "ltr" },
  place: { overflow: "hidden" },
  going: { position: "absolute", top: 0, left: 0 },
});
// Compile-time check that this module matches the rolling contract.
export type RollingCheck = Satisfies<RollingModule, typeof Self>;
