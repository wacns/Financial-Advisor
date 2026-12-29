import React, { useEffect, useState } from "react";
import { Platform, StyleSheet, useWindowDimensions, View } from "react-native";
import { useAppearance } from "./appearance.tsx";
import { Heading, IconTile, Label, Muted, NavLink, Section } from "./ui.tsx";
import Field from "./Field";
import Glass from "./kit/Glass";
import Icon from "./kit/Icon";
import Press from "./kit/Press";
import type { IconName } from "./kit/iconNames.ts";
import { groups, pageNames, tabs } from "./pages.ts";
import type { PageId } from "./pages.ts";
import { radius, space, type } from "./theme.ts";
const web = Platform.OS === "web";
/** How tall the tab bar is, above the phone's own edge. */
export const tabBar = 56;
type Going = {
  page: PageId;
  /** The address of a page, for the web, where the items are real links. */
  href: (page: PageId) => string;
  go: (page: PageId) => void;
};
function Tab({
  icon,
  label,
  active,
  href,
  expanded,
  onPress,
}: {
  icon: IconName;
  label: string;
  active: boolean;
  href?: string;
  expanded?: boolean;
  onPress: () => void;
}) {
  const { colors, t } = useAppearance(),
    // On the narrowest phones "Transactions" needs smaller letters to be there in full.
    tight = useWindowDimensions().width < 350,
    link = href !== undefined;
  return (
    <Press
      testID={`tab-${icon}`}
      accessibilityRole={link ? "link" : "button"}
      accessibilityLabel={t(label)}
      accessibilityState={link ? { selected: active } : { expanded }}
      {...(web
        ? link
          ? { href, "aria-current": active ? "page" : undefined }
          : { "aria-expanded": expanded }
        : {})}
      feel="select"
      give={0.94}
      onPress={(event) => {
        event.preventDefault?.();
        onPress();
      }}
      style={styles.tab}
    >
      <View
        // Android forgets the round corners of a background that changes.
        key={active ? "on" : "off"}
        style={[
          styles.pill,
          // iPhones mark the chosen tab with color and weight alone.
          { backgroundColor: active && Platform.OS !== "ios" ? colors.tintSoft : "transparent" },
        ]}
      >
        <Icon name={icon} size={23} color={active ? colors.tint : colors.muted} strong={active} />
      </View>
      <Label
        numberOfLines={1}
        maxFontSizeMultiplier={1.1}
        style={[
          type.tab,
          styles.tabText,
          active && styles.chosen,
          tight && styles.tight,
          { color: active ? colors.tint : colors.muted },
        ]}
      >
        {label}
      </Label>
    </Press>
  );
}
/** The pages used most, always at the bottom of a phone, and the way to all the others. */
export function TabBar({
  page,
  href,
  go,
  more,
  openMore,
  inset,
}: Going & { more: boolean; openMore: () => void; inset: number }) {
  // On a phone a long page can take a moment to draw. The tab answers at once, and the page follows
  // in the next frame.
  const [pressed, setPressed] = useState<PageId | null>(null),
    shown = pressed ?? page,
    elsewhere = !tabs.includes(shown);
  useEffect(() => setPressed(null), [page]);
  const press = (id: PageId) => {
    if (web || id === page) return go(id);
    setPressed(id);
    requestAnimationFrame(() => go(id));
  };
  return (
    <View role="navigation" testID="mobile-tabs" style={[styles.bar, { paddingBottom: inset }]}>
      <Glass edge="top" />
      {tabs.map((id) => (
        <Tab
          key={id}
          icon={id}
          label={pageNames[id]}
          active={shown === id}
          href={href(id)}
          onPress={() => press(id)}
        />
      ))}
      <Tab icon="more" label="More" active={elsewhere} expanded={more} onPress={openMore} />
    </View>
  );
}
/** Finds pages by any part of their name, in the language on screen. */
const matching = (pages: PageId[], words: string, t: (text: string) => string) =>
  pages.filter((id) => t(pageNames[id]).toLowerCase().includes(words.trim().toLowerCase()));
/** The page that was most likely meant: "Salary" itself before "Bills & salary". */
const bestMatch = (pages: PageId[], words: string, t: (text: string) => string) =>
  pages.find((id) => t(pageNames[id]).toLowerCase().startsWith(words.trim().toLowerCase())) ??
  pages[0];
/** Every other page, in groups, for the sheet behind More. */
export function MorePages({ page, href, go }: Going) {
  const { colors, t } = useAppearance(),
    [words, setWords] = useState("");
  const found = groups
    .map((group) => ({ ...group, pages: matching(group.pages, words, t) }))
    .filter((group) => group.pages.length);
  return (
    <View accessibilityLabel={t("Workspace navigation")} style={{ gap: space.xl }}>
      <Field
        bare
        label="Search pages"
        type="search"
        value={words}
        onChange={setWords}
        onSubmit={() => {
          const best = words.trim() && bestMatch(found.flatMap((group) => group.pages), words, t);
          if (best) go(best);
        }}
      />
      {found.map((group) => (
        <Section key={group.title} title={<Caption>{group.title}</Caption>}>
          {group.pages.map((id) => (
            <Press
              key={id}
              accessibilityRole="link"
              accessibilityLabel={t(pageNames[id])}
              accessibilityState={{ selected: id === page }}
              {...(web ? { href: href(id), "aria-current": id === page ? "page" : undefined } : {})}
              give={1}
              onPress={(event) => {
                event.preventDefault?.();
                go(id);
              }}
              style={({ hovered, pressed }) => [
                styles.page,
                (hovered || pressed || id === page) && { backgroundColor: colors.soft },
              ]}
            >
              <IconTile icon={id} />
              <Label style={styles.pageName}>{pageNames[id]}</Label>
              <Icon
                name={id === page ? "check" : "forward"}
                flip={id !== page}
                size={18}
                color={id === page ? colors.tint : colors.muted}
              />
            </Press>
          ))}
        </Section>
      ))}
      {found.length ? null : <Muted style={styles.none}>No page has that name.</Muted>}
    </View>
  );
}
function Caption({ children }: { children: string }) {
  const { colors } = useAppearance();
  return (
    <Heading level={3} style={[type.caption, styles.caption, { color: colors.muted }]}>
      {children}
    </Heading>
  );
}
/** All pages at once, beside the page of a wide window. */
export function Sidebar({ page, href, go }: Going) {
  const { t } = useAppearance();
  return (
    <View
      role="navigation"
      accessibilityLabel={t("Workspace navigation")}
      style={{ gap: space.l }}
    >
      {[{ title: "", pages: tabs }, ...groups].map((group) => (
        <View key={group.title} style={{ gap: 2 }}>
          {group.title ? (
            <View style={styles.sidebarTitle}>
              <Caption>{group.title}</Caption>
            </View>
          ) : null}
          {group.pages.map((id) => (
            <NavLink
              key={id}
              icon={id}
              label={pageNames[id]}
              href={href(id)}
              onPress={() => go(id)}
              active={page === id}
            />
          ))}
        </View>
      ))}
    </View>
  );
}
const styles = StyleSheet.create({
  bar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: "row",
    paddingHorizontal: space.xxs,
  },
  tab: { flex: 1, minWidth: 0, height: tabBar, alignItems: "center", justifyContent: "center", gap: 2 },
  tabText: { textAlign: "center", maxWidth: "100%" },
  chosen: { fontWeight: "700" },
  tight: { fontSize: 10 },
  pill: {
    width: 52,
    height: 28,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  caption: { fontWeight: "600" },
  page: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.s,
    minHeight: 52,
    paddingVertical: space.xs,
    paddingHorizontal: space.l,
  },
  pageName: { flex: 1 },
  none: { textAlign: "center", paddingVertical: space.xxl },
  sidebarTitle: { paddingHorizontal: space.s, paddingBottom: space.xxs },
});
