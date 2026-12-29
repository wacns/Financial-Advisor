import { createContext, startTransition, useContext, useEffect, useState } from "react";
import { Platform } from "react-native";
type Listen = (listener: () => void) => () => void;
/** Tells a list that the end of the page is near. The page around it provides this. */
export const NearEnd = createContext<Listen>(() => () => {});
/** Who wants to hear that the end is near. */
export function nearEndListeners() {
  const all = new Set<() => void>();
  return {
    listen: ((listener) => {
      all.add(listener);
      return () => all.delete(listener);
    }) satisfies Listen,
    tell: () => all.forEach((listener) => listener()),
  };
}
/** As many rows as fit on a phone's screen. */
const screenful = 12;
/**
 * How many rows of a long list to draw: a screenful, so that a phone shows the page at once, then
 * more behind it, and the rest as the end comes near.
 */
export function useGrowing(total: number, step = 40): number {
  const listen = useContext(NearEnd),
    [shown, setShown] = useState(Platform.OS === "web" ? step : screenful);
  useEffect(() => startTransition(() => setShown((count) => Math.max(count, step))), [step]);
  useEffect(
    () => (shown < total ? listen(() => setShown((count) => count + step)) : undefined),
    [listen, shown, total, step],
  );
  return Math.min(shown, total);
}
