import { useCallback, useState } from "react";
const forgets = new Set<() => void>();
/**
 * What someone chose on a page, such as its filters, still there when they come back to it. Kept
 * for as long as the app is open and never stored. Make one per page, outside its component.
 */
export function remembered<T extends object>(usual: T) {
  let held = usual;
  forgets.add(() => {
    held = usual;
  });
  return function useRemembered(): [T, (change: Partial<T>) => void] {
    const [shown, setShown] = useState(held),
      change = useCallback((some: Partial<T>) => {
        held = { ...held, ...some };
        setShown(held);
      }, []);
    return [shown, change];
  };
}
/** For when someone else's workspace opens. */
export function forgetChoices() {
  for (const forget of forgets) forget();
}
