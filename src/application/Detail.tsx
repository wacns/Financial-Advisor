import React, { useRef, useState } from "react";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { useAppearance } from "./appearance.tsx";
import { Amount, Heading, IconButton, IconTile, Label, Muted, Section } from "./ui.tsx";
import Icon from "./kit/Icon";
import Press from "./kit/Press";
import Sheet from "./kit/Sheet";
import { useSettled } from "./kit/settled.ts";
import type { MenuItem } from "./kit/contracts.ts";
import type { IconName } from "./kit/iconNames.ts";
import SheetBar from "./SheetBar.tsx";
import { space, type } from "./theme.ts";
/** Which record of a list is open in its sheet. A record that is deleted closes it. */
export function useDetail<T extends { id: string }>(records: readonly T[]) {
  const [id, setId] = useState<string | null>(null),
    [open, setOpen] = useState(false),
    last = useRef<T | null>(null);
  const found = records.find((record) => record.id === id) ?? null;
  // The sheet still shows the record while it slides away.
  if (found || id === null) last.current = found;
  return {
    record: last.current,
    open: open && found !== null,
    show: (next: string) => {
      setId(next);
      setOpen(true);
    },
    close: () => setOpen(false),
    closed: () => setId(null),
  };
}
/** One label and its value in a detail sheet. */
export function DetailRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <View style={styles.row}>
      <Muted style={styles.name}>{label}</Muted>
      {typeof value === "string" ? <Label style={styles.value}>{value}</Label> : value}
    </View>
  );
}
/**
 * Everything about one record, over the list it is in: its number first, then the main thing to do
 * with it, its details, and the rest of the actions. Rows of a list stay short because of it.
 */
export default function Detail({
  open,
  onClose,
  onClosed,
  title,
  icon,
  color,
  subtitle,
  value,
  chips,
  progress,
  main,
  facts = [],
  actions = [],
  footer,
  children,
  testID,
}: {
  open: boolean;
  onClose: () => void;
  onClosed: () => void;
  title: string;
  icon?: IconName;
  color?: string;
  subtitle?: ReactNode;
  value?: string;
  chips?: ReactNode;
  progress?: ReactNode;
  /** The button for what is done most with it. */
  main?: ReactNode;
  /** Label and value. Empty values are left out, and so is what a condition turned off. */
  facts?: [label: string, value: ReactNode][];
  actions?: MenuItem[];
  /** Under the actions, such as why one of them is missing. */
  footer?: string;
  children?: ReactNode;
  testID?: string;
}) {
  const { colors, t } = useAppearance(),
    // Someone who keeps pressing Delete opens the next record with it. That one stays.
    settled = useSettled(open, 800),
    known = facts.filter(
      ([, shown]) => shown !== undefined && shown !== null && shown !== false && shown !== "",
    );
  return (
    <Sheet
      open={open}
      onRequestClose={onClose}
      onClosed={onClosed}
      label={title}
      testID={testID ?? "detail"}
      bar={<SheetBar title={title} onClose={onClose} />}
    >
      <View style={styles.head}>
        {icon ? <IconTile icon={icon} color={color} /> : null}
        <View style={styles.texts}>
          {value === undefined ? null : <Amount size={30}>{value}</Amount>}
          {typeof subtitle === "string" ? <Muted>{subtitle}</Muted> : subtitle}
        </View>
      </View>
      {chips ? <View style={styles.chips}>{chips}</View> : null}
      {progress}
      {main}
      {known.length ? (
        <Section>
          {known.map(([label, shown]) => (
            <DetailRow key={label} label={label} value={shown} />
          ))}
        </Section>
      ) : null}
      {children}
      {actions.length ? (
        <Section footer={footer}>
          {actions.map((action) => {
            const ink = action.danger ? colors.danger : colors.tint;
            return (
              <Press
                key={action.id}
                accessibilityRole="button"
                accessibilityLabel={t(action.label)}
                give={1}
                disabled={action.danger && !settled}
                onPress={action.onPress}
                style={({ hovered, pressed }) => [
                  styles.action,
                  (hovered || pressed) && { backgroundColor: colors.soft },
                ]}
              >
                {action.icon ? <Icon name={action.icon} size={20} color={ink} /> : null}
                <Label style={{ color: ink, fontWeight: "500", flex: 1 }}>{action.label}</Label>
              </Press>
            );
          })}
        </Section>
      ) : null}
    </Sheet>
  );
}
/** Such as "Repayments", above a list inside the sheet. */
export const DetailHeading = ({ children }: { children: string }) => (
  <Heading level={3}>{children}</Heading>
);
const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", gap: space.s },
  texts: { flex: 1, minWidth: 0, gap: 2 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.xs },
  row: {
    minHeight: 46,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    columnGap: space.l,
    paddingVertical: 10,
    paddingHorizontal: space.l,
  },
  name: { flexShrink: 0 },
  value: { ...type.rowAmount, fontWeight: "500", flexShrink: 1, minWidth: 0 },
  action: {
    minHeight: 50,
    flexDirection: "row",
    alignItems: "center",
    gap: space.s,
    paddingVertical: 10,
    paddingHorizontal: space.l,
  },
});
