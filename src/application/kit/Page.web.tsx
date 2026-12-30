import React, { useImperativeHandle, useRef, useState } from "react";
import { ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import type { NativeScrollEvent, NativeSyntheticEvent } from "react-native";
import type { Satisfies } from "../../platform/contracts.ts";
import { Heading, Label, pageEdge, sidebarFrom } from "../ui.tsx";
import { bar, space, type } from "../theme.ts";
import type { PageModule, PageProps } from "./contracts.ts";
import Glass from "./Glass";
import { NearEnd, nearEndListeners } from "./growing.ts";
import { useStill } from "./motion";
import type * as Self from "./Page.web.tsx";
/** This close to the end of the page, a long list draws its next rows. */
const near = 1400;
/**
 * One page. In a narrow window its large title scrolls away with the content and returns, small, in
 * the bar above. A wide window has room to keep the title and the actions on one line.
 */
export default function Page({
  title,
  actions,
  lead,
  accessory,
  children,
  bottom,
  handle,
}: PageProps) {
  const { width } = useWindowDimensions(),
    wide = width >= sidebarFrom,
    edge = pageEdge(width),
    still = useStill();
  const list = useRef<React.ComponentRef<typeof ScrollView>>(null),
    told = useRef(0),
    [ends] = useState(nearEndListeners),
    [away, setAway] = useState(false);
  useImperativeHandle(handle, () => ({
    toTop: () => list.current?.scrollTo({ y: 0, animated: !still }),
  }));
  const onScroll = ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = nativeEvent;
    setAway(contentOffset.y > 30);
    if (
      told.current !== contentSize.height &&
      contentSize.height - contentOffset.y - layoutMeasurement.height < near
    ) {
      told.current = contentSize.height;
      ends.tell();
    }
  };
  const under = {
    dataSet: { page: "" },
    style: { flexBasis: 0, scrollPaddingTop: wide ? 0 : bar, scrollPaddingBottom: bottom },
  };
  return (
    <View role="main" id="main" {...{ tabIndex: -1 }} style={styles.page}>
      <ScrollView
        ref={list}
        onScroll={onScroll}
        scrollEventThrottle={16}
        keyboardShouldPersistTaps="handled"
        {...under}
        contentContainerStyle={{
          paddingTop: wide ? space.section : bar,
          paddingHorizontal: edge,
          paddingBottom: bottom + (wide ? space.page : space.xxl),
        }}
      >
        <View style={styles.content}>
          <View style={wide ? styles.wideHead : styles.head}>
            <View style={wide ? styles.wideTitle : null}>
              <Heading level={1}>{title}</Heading>
            </View>
            {wide ? (
              <View style={styles.wideActions}>
                {accessory}
                {actions}
              </View>
            ) : (
              accessory
            )}
          </View>
          <NearEnd value={ends.listen}>{children}</NearEnd>
        </View>
      </ScrollView>
      {wide ? null : (
        <View style={styles.bar}>
          <View {...{ dataSet: { fade: away ? "in" : "out" } }} style={styles.fill}>
            <Glass edge="bottom" />
          </View>
          <View style={[styles.row, { paddingHorizontal: edge - 6 }]}>
            <View style={[styles.side, styles.lead]}>{lead}</View>
            <View
              {...{ dataSet: { fade: away ? "in" : "out" }, "aria-hidden": true }}
              style={styles.small}
            >
              <Label numberOfLines={1} style={type.headline}>
                {title}
              </Label>
            </View>
            <View style={[styles.side, styles.end]}>{actions}</View>
          </View>
        </View>
      )}
    </View>
  );
}
const styles = StyleSheet.create({
  page: { flex: 1, minWidth: 0 },
  fill: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, pointerEvents: "none" },
  content: { width: "100%", maxWidth: 1160, alignSelf: "center", gap: space.xxl },
  head: { gap: space.xs, paddingTop: space.xxs },
  wideHead: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.l,
  },
  wideTitle: { flexGrow: 1 },
  wideActions: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: space.s },
  bar: { position: "absolute", top: 0, right: 0, left: 0, height: bar, pointerEvents: "box-none" },
  row: {
    height: bar,
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    pointerEvents: "box-none",
  },
  side: { flexDirection: "row", alignItems: "center", flexGrow: 1, flexBasis: 0, minWidth: 0 },
  // The row reaches a little past the page, so that round buttons line up with the cards.
  lead: { paddingStart: 6 },
  end: { justifyContent: "flex-end" },
  small: { flexShrink: 1, alignItems: "center", pointerEvents: "none" },
});
// Compile-time check that this module matches the page contract.
export type PageCheck = Satisfies<PageModule, typeof Self>;
