import React, { useRef } from "react";
import type { ReactNode } from "react";
import { Platform, StyleSheet, View, useWindowDimensions } from "react-native";
import { useAppearance } from "./appearance.tsx";
import { IconTile, Label, Muted } from "./ui.tsx";
import HoldMenu from "./kit/HoldMenu";
import Icon from "./kit/Icon";
import Menu from "./kit/Menu";
import Press from "./kit/Press";
import SwipeRow from "./kit/SwipeRow";
import type { MenuItem, SwipeAction } from "./kit/contracts.ts";
import type { IconName } from "./kit/iconNames.ts";
import { space, touch, type } from "./theme.ts";
/**
 * One line of a list: what it is, what it is worth, and what can be done with it. Pressing the row
 * does the usual thing. The rest is in its menu, which also opens by holding the row on a phone.
 */
export default function ListRow({
  icon,
  color,
  lead,
  title,
  subtitle,
  spoken,
  value,
  valueTestID,
  tone,
  note,
  after,
  onPress,
  says,
  menu = [],
  name,
  leading,
  trailing,
  chevron = false,
  selected,
  testID,
}: {
  icon?: IconName;
  /** The icon's color, for accounts and tags that have one. */
  color?: string;
  /** In place of the icon. */
  lead?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  /** What the subtitle says, when it is more than plain text. */
  spoken?: string;
  value?: string;
  valueTestID?: string;
  tone?: "income" | "danger" | "muted";
  /** Under the value. */
  note?: ReactNode;
  /** Below the texts, such as a progress bar. */
  after?: ReactNode;
  onPress?: () => void;
  /** What pressing it does, spoken before the texts of the row: "Edit Coffee". */
  says?: string;
  menu?: MenuItem[];
  /** What the row is about, for the name of its menu. */
  name?: string;
  leading?: SwipeAction;
  trailing?: SwipeAction;
  /** Pressing it opens another page or sheet. */
  chevron?: boolean;
  selected?: boolean;
  testID?: string;
}) {
  const { colors, t } = useAppearance(),
    { fontScale, width } = useWindowDimensions(),
    more = useRef<{ open(): void }>(null);
  // Large text and a very narrow window need the whole width, so the amount goes under the name.
  const tall = fontScale >= 1.5 || width < 360;
  const amount =
    value === undefined ? null : (
      <Label
        testID={valueTestID}
        style={[
          type.rowAmount,
          {
            color:
              tone === "income"
                ? colors.income
                : tone === "danger"
                  ? colors.danger
                  : tone === "muted"
                    ? colors.muted
                    : colors.ink,
          },
        ]}
      >
        {value}
      </Label>
    );
  // A short name keeps the amount beside it. A long one takes two lines before it gives way.
  const room = [
    styles.name,
    { flexBasis: typeof title === "string" ? Math.min(90, title.length * 9 * fontScale) : 90 },
  ];
  const name1 =
      typeof title === "string" ? (
        <Label numberOfLines={2} style={type.headline}>
          {title}
        </Label>
      ) : (
        title
      ),
    // A line of its own, so it can use the room under the amount as well.
    below = typeof subtitle === "string" ? <Muted numberOfLines={3}>{subtitle}</Muted> : subtitle;
  const beside = typeof note === "string" ? <Muted>{note}</Muted> : note;
  const texts = (
    <>
      {lead ?? (icon ? <IconTile icon={icon} color={color} /> : null)}
      <View style={styles.texts}>
        <View style={styles.names}>
          <View style={tall ? null : styles.line}>
            <View style={tall ? null : room}>{name1}</View>
            {tall ? null : amount}
          </View>
          {tall ? (
            <View style={[styles.line, { columnGap: space.xxs }]}>
              {amount}
              {beside}
            </View>
          ) : null}
          {below || (beside && !tall) ? (
            <View style={tall ? null : styles.line}>
              <View style={tall ? null : styles.name}>{below}</View>
              {tall ? null : beside}
            </View>
          ) : null}
        </View>
        {after}
      </View>
      {chevron ? (
        <View style={styles.chevron}>
          <Icon name="forward" flip size={18} color={colors.muted} />
        </View>
      ) : null}
    </>
  );
  const label = [says, title, value, spoken ?? subtitle, note]
    .filter((part) => typeof part === "string")
    .map((part) => t(part))
    .join(", ")
    .replaceAll("\n", ", ");
  const row = (
    <View testID={testID} style={[styles.row, selected && { backgroundColor: colors.tintSoft }]}>
      {onPress ? (
        <Press
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityHint={menu.length ? t("Hold for more actions") : undefined}
          accessibilityState={{ selected }}
          give={1}
          onPress={onPress}
          onLongPress={
            menu.length && Platform.OS === "android" ? () => more.current?.open() : undefined
          }
          style={({ hovered, pressed }) => [
            styles.press,
            menu.length ? styles.beforeMenu : null,
            (hovered || pressed) && { backgroundColor: colors.soft },
          ]}
        >
          {texts}
        </Press>
      ) : (
        <View style={[styles.press, menu.length ? styles.beforeMenu : null]}>{texts}</View>
      )}
      {menu.length ? (
        <Menu
          handle={more}
          label={`${t("More for")} ${name ?? (typeof title === "string" ? title : "")}`}
          items={menu}
        >
          <View style={styles.more}>
            <Icon name="more" size={20} color={colors.muted} />
          </View>
        </Menu>
      ) : null}
    </View>
  );
  return (
    <SwipeRow leading={leading} trailing={trailing}>
      <HoldMenu items={menu}>{row}</HoldMenu>
    </SwipeRow>
  );
}
const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center" },
  press: {
    flex: 1,
    minWidth: 0,
    minHeight: 60,
    flexDirection: "row",
    alignItems: "center",
    gap: space.s,
    paddingVertical: 10,
    paddingHorizontal: space.l,
  },
  beforeMenu: { paddingEnd: space.xxs },
  texts: { flex: 1, minWidth: 0, gap: space.xs },
  names: { gap: 1 },
  // An amount that leaves too little room for the name goes under it.
  line: { flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", columnGap: space.s },
  name: { flexGrow: 1, flexShrink: 1, flexBasis: 90, minWidth: 0 },
  // The arrow is narrower than its box, so the box reaches a little into the room around it.
  chevron: { marginHorizontal: -6 },
  // It reaches a little under the empty end of the row, which leaves the texts their room.
  more: { width: touch, height: touch, marginStart: -6, alignItems: "center", justifyContent: "center" },
});
