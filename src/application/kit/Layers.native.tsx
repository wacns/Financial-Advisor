import React, { createContext, useContext, useEffect, useId, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { View } from "react-native";
import KeyboardBar from "./KeyboardBar";
type Host = {
  put(id: string, node: ReactNode, passing: boolean): void;
  remove(id: string): void;
};
const Layers = createContext<Host>({ put() {}, remove() {} });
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
  const behind = layers.some((layer) => !layer.passing);
  return (
    <Layers value={host}>
      <View
        // Screen readers stay in the sheet while one is open.
        accessibilityElementsHidden={behind}
        importantForAccessibility={behind ? "no-hide-descendants" : "auto"}
        style={{ flex: 1 }}
      >
        {children}
      </View>
      {layers.map((layer) => (
        <React.Fragment key={layer.id}>{layer.node}</React.Fragment>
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
