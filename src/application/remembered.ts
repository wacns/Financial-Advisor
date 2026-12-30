import { useSyncExternalStore } from "react";
const forgets = new Set<() => void>();
/**
 * What someone chose on a page, such as its filters, still there when they come back to it. Kept
 * for as long as the app is open and never stored. Make one per page, outside its component.
 */
export function remembered<T extends object>(usual: T) {
  const listeners = new Set<() => void>();
  let held = usual;
  const put = (next: T) => {
      held = next;
      for (const tell of listeners) tell();
    },
    change = (some: Partial<T>) => put({ ...held, ...some }),
    listen = (tell: () => void) => {
      listeners.add(tell);
      return () => void listeners.delete(tell);
    },
    now = () => held;
  forgets.add(() => put(usual));
  /** `change` also works from another page, which can so open this one on what someone asked for. */
  return Object.assign(
    (): [T, typeof change] => [useSyncExternalStore(listen, now, now), change],
    { change },
  );
}
/** For when someone else's workspace opens. */
export function forgetChoices() {
  for (const forget of forgets) forget();
}
