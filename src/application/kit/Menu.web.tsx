import React, { useImperativeHandle, useRef, useState } from "react";
import { Modal, View, useWindowDimensions } from "react-native";
import type { Satisfies } from "../../platform/contracts.ts";
import { useAppearance } from "../appearance.tsx";
import { space } from "../theme.ts";
import type { MenuModule, MenuProps } from "./contracts.ts";
import Icon from "./Icon";
import Press from "./Press";
import { returnFocus, useEarlyEscape, useOnePress } from "./dialogs.web.ts";
import { useStill } from "./motion";
import type * as Self from "./Menu.web.tsx";
const rowHeight = 44,
  menuWidth = 240;
type Place = { left: number; top?: number; bottom?: number; maxHeight: number };
/** A button that opens a small menu beside it, on whichever side has more room. */
export default function Menu({ label, items, children, disabled, style, testID, handle }: MenuProps) {
  const { colors, language, t } = useAppearance(),
    { width, height } = useWindowDimensions(),
    still = useStill();
  const button = useRef<React.ComponentRef<typeof View>>(null),
    [place, setPlace] = useState<Place | null>(null),
    picked = useRef<(() => void) | null>(null),
    [leaving, setLeaving] = useState(false),
    close = () => setPlace(null),
    arrived = useEarlyEscape(Boolean(place), close),
    closeBeside = useOnePress(Boolean(place), close);
  const open = () =>
    button.current?.measureInWindow((x, y, w, h) => {
      setLeaving(false);
      const below = height - y - h,
        room = Math.max(below, y) - space.l;
      setPlace({
        left: Math.max(
          space.xs,
          Math.min(width - menuWidth - space.xs, language === "ar" ? x : x + w - menuWidth),
        ),
        maxHeight: room,
        ...(below >= Math.min(room, items.length * rowHeight + 16) || below >= y
          ? { top: y + h + 4 }
          : { bottom: height - y + 4 }),
      });
    });
  useImperativeHandle(handle, () => ({ open }));
  /** Up and down move through the menu, as in any menu of the system. */
  const step = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const by = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
    if (!by) return;
    event.preventDefault();
    const all = [...event.currentTarget.querySelectorAll("button")],
      now = all.findIndex((one) => one === document.activeElement);
    all[(now + by + all.length) % all.length]?.focus();
  };
  return (
    <>
      <View ref={button} style={style}>
        <Press
          accessibilityRole="button"
          accessibilityLabel={t(label)}
          accessibilityState={{ expanded: Boolean(place), disabled }}
          {...{ "aria-haspopup": "menu", "aria-expanded": Boolean(place) }}
          disabled={disabled}
          onPress={open}
          give={1}
          testID={testID}
        >
          {children}
        </Press>
      </View>
      <Modal
        visible={Boolean(place)}
        transparent
        animationType={still || leaving ? "none" : "fade"}
        onRequestClose={close}
        onShow={arrived}
        onDismiss={() => {
          // Only now, as an open menu would not let a form have the focus.
          const run = picked.current;
          picked.current = null;
          run?.();
          returnFocus();
        }}
      >
        <div aria-hidden onClick={closeBeside} style={{ position: "fixed", inset: 0 }} />
        <div
          role="menu"
          aria-label={t(label)}
          dir={language === "ar" ? "rtl" : "ltr"}
          data-menu=""
          onKeyDown={step}
          style={{
            position: "fixed",
            width: menuWidth,
            ...place,
            overflowY: "auto",
            boxSizing: "border-box",
            padding: "4px 0",
            borderRadius: 14,
            border: `1px solid ${colors.line}`,
            background: colors.sheet,
            boxShadow: "0 8px 24px rgba(16, 36, 30, 0.18)",
          }}
        >
          {items.map((item) => {
            const ink = item.danger ? colors.danger : colors.ink;
            return (
              <button
                key={item.id}
                type="button"
                role={item.chosen === undefined ? "menuitem" : "menuitemradio"}
                aria-checked={item.chosen}
                onClick={() => {
                  picked.current = item.onPress;
                  setLeaving(true);
                  close();
                }}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  width: "100%",
                  minHeight: rowHeight,
                  padding: "8px 16px",
                  border: 0,
                  textAlign: "start",
                  fontSize: 15,
                  color: ink,
                  cursor: "pointer",
                }}
              >
                <span style={{ flex: 1 }}>{t(item.label)}</span>
                {item.chosen ? (
                  <Icon name="check" size={18} color={colors.tint} />
                ) : item.icon ? (
                  <Icon name={item.icon} size={18} color={item.danger ? ink : colors.muted} />
                ) : null}
              </button>
            );
          })}
        </div>
      </Modal>
    </>
  );
}
// Compile-time check that this module matches the menu contract.
export type MenuCheck = Satisfies<MenuModule, typeof Self>;
