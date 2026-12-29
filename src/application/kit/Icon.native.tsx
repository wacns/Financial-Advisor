import React from "react";
import { Platform, Text } from "react-native";
import { SymbolView } from "expo-symbols";
import type { Satisfies } from "../../platform/contracts.ts";
import { useAppearance } from "../appearance.tsx";
import type { IconModule, IconProps } from "./contracts.ts";
import { iconFont } from "./iconFont";
import { glyphs } from "./iconGlyphs.native.ts";
import type * as Self from "./Icon.native.tsx";
/** An icon beside words that say the same, so screen readers pass over it. */
export default function Icon({ name, size = 22, color, strong = false, flip = false }: IconProps) {
  const { colors, language } = useAppearance(),
    [ios, android] = glyphs[name],
    tint = color ?? colors.ink,
    mirror = flip && language === "ar" ? [{ scaleX: -1 }] : undefined;
  if (Platform.OS === "ios")
    return (
      <SymbolView
        name={ios}
        size={size}
        tintColor={tint}
        weight={strong ? "semibold" : "regular"}
        resizeMode="scaleAspectFit"
        accessibilityElementsHidden
        style={{ width: size, height: size, transform: mirror }}
      />
    );
  return (
    <Text
      allowFontScaling={false}
      importantForAccessibility="no"
      style={{
        fontFamily: iconFont,
        fontSize: size,
        lineHeight: size,
        width: size,
        height: size,
        color: tint,
        textAlign: "center",
        includeFontPadding: false,
        transform: mirror,
      }}
    >
      {android}
    </Text>
  );
}
// Compile-time check that this module matches the icon contract.
export type IconCheck = Satisfies<IconModule, typeof Self>;
