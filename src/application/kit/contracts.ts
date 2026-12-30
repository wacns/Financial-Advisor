// The shapes of the shared interface parts. The .web and .native variants of a part both check
// themselves against the same contract, so the two cannot drift apart.
import type { ComponentType, ReactNode, Ref } from "react";
import type { PressableProps, StyleProp, TextStyle, ViewStyle } from "react-native";
import type { IconName } from "./iconNames.ts";

/** What a press means, which decides how it feels. */
export type Feel = "none" | "select" | "tap";

export type PressProps = Omit<PressableProps, "style" | "children"> & {
  children?: ReactNode;
  style?:
    | StyleProp<ViewStyle>
    | ((state: { pressed: boolean; hovered: boolean }) => StyleProp<ViewStyle>);
  /** How far it gives way under a finger. 1 keeps wide rows still. */
  give?: number;
  /** The haptic when the press is completed. Phones only. */
  feel?: Feel;
};
export interface PressModule {
  default: ComponentType<PressProps>;
}

export interface Haptics {
  /** A choice changed: a tab, a day, a filter. */
  selected(): void;
  /** Something was picked up or let go: a swipe that catches, a sheet that settles. */
  tapped(): void;
  succeeded(): void;
  failed(): void;
}

export type SheetProps = {
  /** Turning this off moves the sheet away; `onClosed` follows once it has left. */
  open: boolean;
  /** Someone wants out: the back button, a swipe, a tap outside or Escape. */
  onRequestClose: () => void;
  onClosed: () => void;
  /** Read out when the sheet opens. */
  label: string;
  /** Keeps the sheet in place while something is being saved. */
  locked?: boolean;
  /** As tall as it can be from the start, for a list that a search makes shorter. */
  full?: boolean;
  /** Stays above the content, and above the keyboard. */
  bar?: ReactNode;
  children?: ReactNode;
  testID?: string;
};
export interface SheetModule {
  default: ComponentType<SheetProps>;
}

export interface SkipLinkModule {
  default: ComponentType;
}

export type ToastProps = {
  text: string;
  /** A problem stays until someone closes it. Anything else leaves by itself. */
  tone?: "good" | "problem";
  /** What the button beside the text does, such as taking the change back. */
  action?: { label: string; onPress: () => void };
  /** A new function starts the time over, so give each message its own. */
  onDismiss: () => void;
  /** Room to leave for what is fixed to the bottom of the screen. */
  bottom: number;
};
export interface ToastModule {
  default: ComponentType<ToastProps>;
}

export type RollingProps = { children: string; style: StyleProp<TextStyle>; testID?: string };
export interface RollingModule {
  default: ComponentType<RollingProps>;
}

export type ShimmerProps = { style?: StyleProp<ViewStyle> };
export interface ShimmerModule {
  default: ComponentType<ShimmerProps>;
  /** Holds the places that shimmer. They come into view after a moment, so a quick start shows none. */
  Places: ComponentType<{ children: ReactNode; style?: StyleProp<ViewStyle> }>;
}

export type IconProps = {
  name: IconName;
  size?: number;
  color?: string;
  /** Heavier, beside heavier words. */
  strong?: boolean;
  /** Points the other way in Arabic, for arrows that follow the reading direction. */
  flip?: boolean;
};
export interface IconModule {
  default: ComponentType<IconProps>;
}

export type GlassProps = {
  /** Where the hairline goes: the side that faces the page. */
  edge: "top" | "bottom";
  /** Shows only the hairline and the surface, once something has scrolled under it. */
  style?: StyleProp<ViewStyle>;
};
export interface GlassModule {
  default: ComponentType<GlassProps>;
}

export type PageHandle = { toTop(): void };
export type PageProps = {
  title: string;
  /** In the bar above the page, at the end: what can be done here. */
  actions?: ReactNode;
  /** In the bar above the page, at the start. */
  lead?: ReactNode;
  /** Under the title, such as the month. */
  accessory?: ReactNode;
  children?: ReactNode;
  /** Room for what is fixed to the bottom of the screen. */
  bottom: number;
  handle?: Ref<PageHandle>;
};
export interface PageModule {
  default: ComponentType<PageProps>;
}

export type MenuItem = {
  id: string;
  label: string;
  icon?: IconName;
  danger?: boolean;
  /** For a list of choices: the one in use. */
  chosen?: boolean;
  onPress: () => void;
};
export type MenuProps = {
  /** What screen readers call the button, which shows its children. */
  label: string;
  items: MenuItem[];
  children: ReactNode;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  /** Opens it from elsewhere, such as holding the row it belongs to. iPhones do that themselves. */
  handle?: Ref<{ open(): void }>;
};
export interface MenuModule {
  default: ComponentType<MenuProps>;
}

export type SwitchMarkProps = { on: boolean };
export interface SwitchMarkModule {
  default: ComponentType<SwitchMarkProps>;
}

export type ThumbProps = {
  /** Which of how many places it is in. */
  at: number;
  of: number;
  style?: StyleProp<ViewStyle>;
};
export interface ThumbModule {
  default: ComponentType<ThumbProps>;
}

export type DateFieldProps = {
  label: string;
  /** YYYY-MM-DD, or empty. */
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  /** Can be emptied again. */
  optional?: boolean;
};

export type HoldMenuProps = { items: MenuItem[]; children: ReactNode };
export interface HoldMenuModule {
  default: ComponentType<HoldMenuProps>;
}

/** What letting go of a row that was pulled aside does. */
export type SwipeAction = {
  label: string;
  icon: IconName;
  danger?: boolean;
  /** The record goes at once, so its row leaves with the finger instead of sliding back. */
  leaves?: boolean;
  onSwipe: () => void;
};
export type SwipeProps = {
  /** Pulled away from the side a line starts on, and toward it. */
  leading?: SwipeAction;
  trailing?: SwipeAction;
  children: ReactNode;
};
export interface SwipeModule {
  default: ComponentType<SwipeProps>;
}
