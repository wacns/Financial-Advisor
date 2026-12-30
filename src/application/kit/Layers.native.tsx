import React, { createContext, useContext, useEffect, useId, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { View } from "react-native";
import KeyboardBar from "./KeyboardBar";
type Host = {
  put(id: string, node: ReactNode, passing: boolean): void;
  remove(id: string): void;
};
const Layers = createContext<Host>({ put() {}, remove() {} });
const Covered = createContext(false);
/** Whether something lies above this layer that has to be answered first. */
export const useCovered = () => useContext(Covered);
/**
 * Keeps screen readers out of a layer that is covered. Marking the one on top as modal would do that
 * too, but on iPhones it also hides the keys above the keyboard and a message with its Undo.
 */
export const unread = (covered: boolean) =>
  ({
    accessibilityElementsHidden: covered,
    importantForAccessibility: covered ? "no-hide-descendants" : "auto",
  }) as const;
/** The place above the page where sheets are drawn, wherever in the app they were opened. */
export function LayerHost({ children }: { children?: ReactNode }) {
  const [layers, setLayers] = useState<{ id: string; node: ReactNode; passing: boolean }[]>(
    [],
  );
  const host = useMemo<Host>(
    () => ({
      put: (id, node, passing) =>
        setLayers((all) =>
          all.some((layer) => layer.id === id)
            ? all.map((layer) => (layer.id === id ? { id, node, passing } : layer))
            : [...all, { id, node, passing }],
        ),
      remove: (id) => setLayers((all) => all.filter((layer) => layer.id !== id)),
    }),
    [],
  );
  const top = layers.findLastIndex((layer) => !layer.passing);
  return (
    <Layers value={host}>
      <View
        {...unread(top >= 0)}
        style={{ flex: 1 }}
      >
        {children}
      </View>
      {layers.map((layer, index) => (
        <Covered key={layer.id} value={index < top}>
          {layer.node}
        </Covered>
      ))}
      <KeyboardBar />
    </Layers>
  );
}
/** Something above the page. What only passes by, such as a message, leaves the page in use. */
export function Layer({ children, passing = false }: { children: ReactNode; passing?: boolean }) {
  const id = useId(),
    host = useContext(Layers);
  useEffect(() => host.put(id, children, passing), [host, id, children, passing]);
  useEffect(() => () => host.remove(id), [host, id]);
  return null;
}
