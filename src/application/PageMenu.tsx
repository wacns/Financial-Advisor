import { createContext, useContext, useLayoutEffect, useRef } from "react";
import type { MenuItem } from "./kit/contracts.ts";
import type { IconName } from "./kit/iconNames.ts";
export type MainAction = { label: string; icon?: IconName; onPress: () => void };
type Slots = {
  setItems: (items: MenuItem[]) => void;
  setMain: (action: MainAction | null) => void;
};
export const PageMenuSlot = createContext<Slots>({ setItems: () => {}, setMain: () => {} });
/** Puts a page's less common actions in the menu at the top of the page. Draws nothing itself. */
export default function PageMenu({ items }: { items: MenuItem[] }) {
  const { setItems } = useContext(PageMenuSlot),
    latest = useRef(items);
  latest.current = items;
  // The menu changes with its words. What an item does is looked up when it is chosen.
  const words = items.map((item) => `${item.id}:${item.label}:${item.chosen ?? ""}`).join("|");
  useLayoutEffect(() => {
    setItems(
      latest.current.map((item) => ({
        ...item,
        onPress: () => latest.current.find((one) => one.id === item.id)?.onPress(),
      })),
    );
    return () => setItems([]);
  }, [setItems, words]);
  return null;
}
/**
 * The button at the top of a page whose main action is not simply opening a form.
 * The others are in `pageActions`. Draws nothing itself.
 */
export function PageAction({ label, icon, onPress }: MainAction) {
  const { setMain } = useContext(PageMenuSlot),
    latest = useRef(onPress);
  latest.current = onPress;
  useLayoutEffect(() => {
    setMain({ label, icon, onPress: () => latest.current() });
    return () => setMain(null);
  }, [setMain, label, icon]);
  return null;
}
