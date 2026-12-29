import { Easing } from "react-native-reanimated";
/** Answers at once and comes to rest softly, for everything that is not carried by a spring. */
export const easeOut = Easing.bezier(0.23, 1, 0.32, 1);
/** Starts at the speed `thrown` works out from a flick. */
export const coast = Easing.out(Easing.quad);
/** How long something thrown this fast takes for the way that is left, in milliseconds. */
export function thrown(way: number, speed: number, longest: number): number {
  "worklet";
  return Math.min(longest, Math.max(120, (2000 * Math.abs(way)) / Math.max(1, Math.abs(speed))));
}
