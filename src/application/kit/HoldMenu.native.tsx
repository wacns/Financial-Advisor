import React from "react";
import { Platform } from "react-native";
import { MenuView } from "@react-native-menu/menu";
import * as haptics from "../../platform/haptics";
import type { Satisfies } from "../../platform/contracts.ts";
import { useAppearance } from "../appearance.tsx";
import { darkColors } from "../theme.ts";
import type { HoldMenuModule, HoldMenuProps } from "./contracts.ts";
import { nativeItems } from "./Menu.native.tsx";
import type * as Self from "./HoldMenu.native.tsx";
/**
 * On an iPhone, holding a row lifts it and opens its menu. Android's rows open the menu of the
 * button at their end instead, as this wrapper would keep taps from reaching them there.
 */
export default function HoldMenu({ items, children }: HoldMenuProps) {
  const { colors, t } = useAppearance();
  if (Platform.OS !== "ios" || !items.length) return children;
  return (
    <MenuView
      shouldOpenOnLongPress
      themeVariant={colors === darkColors ? "dark" : "light"}
      actions={nativeItems(items, colors, t)}
      onPressAction={({ nativeEvent }) => {
        haptics.selected();
        items.find((item) => item.id === nativeEvent.event)?.onPress();
      }}
    >
      {children}
    </MenuView>
  );
}
// Compile-time check that this module matches the menu contract.
export type HoldMenuCheck = Satisfies<HoldMenuModule, typeof Self>;
