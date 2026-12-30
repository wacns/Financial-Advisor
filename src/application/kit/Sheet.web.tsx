import React, { useEffect, useRef, useState } from "react";
import { Modal, Pressable, ScrollView, View, useWindowDimensions } from "react-native";
import type { Satisfies } from "../../platform/contracts.ts";
import { useAppearance } from "../appearance.tsx";
import { radius, space } from "../theme.ts";
import type { SheetModule, SheetProps } from "./contracts.ts";
import { useCover } from "./cover.ts";
import { returnFocus, useEarlyEscape, useOnePress } from "./dialogs.web.ts";
import { useStill } from "./motion";
import { reading } from "./reading.ts";
import type * as Self from "./Sheet.web.tsx";
/** A sheet from the bottom of a narrow window, and a dialog in the middle of a wide one. */
export default function Sheet({
  open,
  onRequestClose,
  onClosed,
  label,
  locked = false,
  full = false,
  bar,
  children,
  testID,
}: SheetProps) {
  const { colors, language, t } = useAppearance(),
    { width } = useWindowDimensions(),
    still = useStill(),
    wide = width >= 640,
    [scrolled, setScrolled] = useState(false);
  const leave = () => {
    if (!locked) onRequestClose();
  };
  const arrived = useEarlyEscape(open, leave);
  const leaveBeside = useOnePress(open, leave);
  useCover(open);
  // While it leaves, a second press of Enter would do the same thing again.
  const panel = useRef<React.ComponentRef<typeof View>>(null);
  useEffect(() => {
    const box: unknown = panel.current;
    if (box instanceof HTMLElement) box.inert = !open;
  }, [open]);
  return (
    <Modal
      visible={open}
      transparent
      animationType={still ? "none" : "fade"}
      onRequestClose={leave}
      onShow={arrived}
      onDismiss={() => {
        onClosed();
        returnFocus();
      }}
      {...{ "aria-label": t(label) }}
    >
      <View
        style={{
          flex: 1,
          justifyContent: wide ? "center" : "flex-end",
          alignItems: "center",
          padding: wide ? space.l : 0,
          paddingTop: space.l,
        }}
      >
        <Pressable
          // A pointer's way out. The keyboard has Escape and the Cancel button.
          {...{ tabIndex: -1, "aria-hidden": true }}
          onPress={leaveBeside}
          style={{
            position: "absolute",
            top: 0,
            right: 0,
            bottom: 0,
            left: 0,
            backgroundColor: colors.shade,
          }}
        />
        <View
          ref={panel}
          testID={testID}
          {...{ dataSet: { sheet: wide ? "dialog" : open ? "bottom" : "bottom-leaving" } }}
          {...reading(language).props}
          style={{
            width: "100%",
            maxWidth: 560,
            ...reading(language).style,
            maxHeight: wide ? "92%" : "100%",
            height: full ? (wide ? "92%" : "100%") : undefined,
            borderRadius: radius.sheet,
            borderBottomLeftRadius: wide ? radius.sheet : 0,
            borderBottomRightRadius: wide ? radius.sheet : 0,
            backgroundColor: colors.sheet,
            // Room above the buttons of the bar, where a phone has the handle.
            paddingTop: space.xs,
            overflow: "hidden",
          }}
        >
          {bar}
          {/* The bar has an edge only while something is passing under it. */}
          <View
            {...{ dataSet: { edge: scrolled ? "on" : "off" } }}
            style={{ height: 1, marginTop: -1, backgroundColor: colors.line }}
          />
          <ScrollView
            onScroll={(event) => setScrolled(event.nativeEvent.contentOffset.y > 4)}
            scrollEventThrottle={50}
            contentContainerStyle={{ padding: space.l, paddingTop: space.s, paddingBottom: space.xl, gap: space.l }}
            keyboardShouldPersistTaps="handled"
          >
            {children}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
// Compile-time check that this module matches the sheet contract.
export type SheetCheck = Satisfies<SheetModule, typeof Self>;
