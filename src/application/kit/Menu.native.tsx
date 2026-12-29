import React from "react";
import { Platform, View } from "react-native";
import { MenuView } from "@react-native-menu/menu";
import type { MenuAction } from "@react-native-menu/menu";
import * as haptics from "../../platform/haptics";
import type { Satisfies } from "../../platform/contracts.ts";
import { useAppearance } from "../appearance.tsx";
import type { Colors, Translate } from "../appearance.tsx";
import { darkColors } from "../theme.ts";
import AndroidMenu from "./AndroidMenu.native.tsx";
import type { MenuItem, MenuModule, MenuProps } from "./contracts.ts";
import { glyphs } from "./iconGlyphs.native.ts";
import type * as Self from "./Menu.native.tsx";
/** The items in the shape an iPhone's menu takes. */
export function nativeItems(items: MenuItem[], colors: Colors, t: Translate): MenuAction[] {
  return items.map((item) => ({
    id: item.id,
    title: t(item.label),
    titleColor: item.danger ? colors.danger : colors.ink,
    attributes: { destructive: item.danger },
    ...(item.chosen === undefined ? {} : { state: item.chosen ? "on" : "off" }),
    ...(item.icon ? { image: glyphs[item.icon][0] } : {}),
  }));
}
/** A button that opens the iPhone's own menu. */
function PhoneMenu({ label, items, children, disabled, style, testID }: MenuProps) {
  const { colors, t } = useAppearance();
  if (disabled)
    return (
      <View
        accessible
        accessibilityRole="button"
        accessibilityLabel={t(label)}
        accessibilityState={{ disabled: true }}
        style={style}
      >
        {children}
      </View>
    );
  return (
    <MenuView
      accessibilityRole="button"
      accessibilityLabel={t(label)}
      testID={testID}
      style={style}
      themeVariant={colors === darkColors ? "dark" : "light"}
      onPressAction={({ nativeEvent }) => {
        haptics.selected();
        items.find((item) => item.id === nativeEvent.event)?.onPress();
      }}
      actions={nativeItems(items, colors, t)}
    >
      {children}
    </MenuView>
  );
}
const Menu = Platform.OS === "ios" ? PhoneMenu : AndroidMenu;
export default Menu;
// Compile-time check that this module matches the menu contract.
export type MenuCheck = Satisfies<MenuModule, typeof Self>;
