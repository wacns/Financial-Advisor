import { createContext, useContext, useEffect, useState } from "react";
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
/** How many rows of a long list to draw: a screenful or two, and more as the end comes near. */
export function useGrowing(total: number, step = 40): number {
  const listen = useContext(NearEnd),
    [shown, setShown] = useState(step);
  useEffect(
    () => (shown < total ? listen(() => setShown((count) => count + step)) : undefined),
    [listen, shown, total, step],
  );
  return Math.min(shown, total);
}
