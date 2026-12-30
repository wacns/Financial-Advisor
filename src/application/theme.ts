// Every color, size and distance the interface uses. Screens take them from here, so light, dark,
// phones and the web stay in step. The ratios behind the colors: text has at least 4.5 on every
// surface it is used on, and marks such as outlines at least 3.
import type { TextStyle } from "react-native";
/** Where the device keeps the theme used last, so a dark app does not start with a light flash. */
export const THEME_STORAGE_KEY = "financial-advisor-theme-v1";

export const lightColors = {
  /** Text. */
  ink: "#193b35",
  muted: "#52615b",
  /** Links and quiet buttons. */
  tint: "#1f6650",
  tintSoft: "#e2ece6",
  /** Copper asks for a look. `accent` is for marks, `attention` for text. */
  accent: "#b87345",
  attention: "#8a4f26",
  attentionSoft: "#f8ece1",
  danger: "#a5433a",
  dangerSoft: "#f9e9e6",
  onDanger: "#ffffff",
  income: "#2f6e53",
  incomeSoft: "#e2efe6",
  /** Surfaces: the page, a card, a sheet, and what fills a control or a track. */
  cream: "#f5f6f2",
  white: "#ffffff",
  sheet: "#ffffff",
  soft: "#e9eee7",
  softPressed: "#e0e8de",
  line: "#d3dbd2",
  /** The outline of a text box or list, which has to stand out more than a card's edge. */
  field: "#74857c",
  /** The main button. */
  action: "#193b35",
  onAction: "#ffffff",
  /** The one card with the page's most important number. */
  primary: "#193b35",
  onPrimary: "#ffffff",
  onPrimaryMuted: "#cfddd4",
  onPrimaryAccent: "#f0c29c",
  toast: "#193b35",
  onToast: "#ffffff",
  onToastAction: "#f0c29c",
  shade: "rgba(13, 31, 25, 0.4)",
  /** The light that passes over a place where something will be. */
  glint: "#ffffff",
  thumb: "#ffffff",
};
export type Colors = typeof lightColors;
export const darkColors: Colors = {
  ink: "#e5eee8",
  muted: "#b0c3b9",
  tint: "#9ed0b6",
  tintSoft: "#274a3c",
  accent: "#e2aa7f",
  attention: "#e2aa7f",
  attentionSoft: "#43321f",
  danger: "#ffb4a9",
  dangerSoft: "#4b2a26",
  onDanger: "#4a1510",
  income: "#86c7a2",
  incomeSoft: "#1f4636",
  cream: "#10241e",
  white: "#193229",
  sheet: "#1d382e",
  soft: "#294237",
  softPressed: "#304a3e",
  line: "#365247",
  field: "#7c9c8e",
  action: "#9ed0b6",
  onAction: "#10241e",
  primary: "#2a5a47",
  onPrimary: "#ffffff",
  onPrimaryMuted: "#d6e4db",
  onPrimaryAccent: "#f0c29c",
  toast: "#2f5748",
  onToast: "#ffffff",
  onToastAction: "#f3cba9",
  shade: "rgba(0, 0, 0, 0.56)",
  glint: "#4a6a5c",
  thumb: "#3d5c4e",
};
/** An account's or tag's saved color, lighter on a dark card so it can still be seen. */
const savedOnDark: Record<string, string> = {
  "#214b39": "#7fc4a3",
  "#23566d": "#7fb9d6",
  "#694568": "#cf9fcd",
  "#9b563b": "#e0a083",
  "#54613a": "#b3c48a",
  "#514c83": "#aea8ec",
};
export const savedColor = (color: string | undefined, colors: Colors) =>
  !color ? colors.tint : colors === darkColors ? savedOnDark[color.toLowerCase()] ?? color : color;

export const space = { xxs: 4, xs: 8, s: 12, l: 16, xl: 20, xxl: 24, section: 32, page: 48 } as const;
export const radius = { s: 8, control: 10, card: 16, sheet: 20, pill: 999 } as const;
/** The smallest a control may be to the touch: enough for Android's 48 and more than Apple's 44. */
export const touch = 48;
/** The bar above a page, and the menu beside it in a wide window. */
export const bar = 52,
  sidebar = 264;

const digits = { fontVariant: ["tabular-nums"] } satisfies TextStyle;
/** The named text styles. Arabic letters join, so Arabic gets no letter spacing and taller lines. */
export const type = {
  hero: { fontSize: 38, lineHeight: 46, fontWeight: "700", letterSpacing: -0.8, ...digits },
  largeTitle: { fontSize: 32, lineHeight: 39, fontWeight: "700", letterSpacing: -0.5 },
  amount: { fontSize: 26, lineHeight: 33, fontWeight: "700", letterSpacing: -0.3, ...digits },
  title: { fontSize: 20, lineHeight: 26, fontWeight: "600", letterSpacing: -0.1 },
  headline: { fontSize: 16, lineHeight: 22, fontWeight: "600" },
  rowAmount: { fontSize: 16, lineHeight: 22, fontWeight: "600", ...digits },
  body: { fontSize: 16, lineHeight: 23 },
  subhead: { fontSize: 14, lineHeight: 20 },
  caption: { fontSize: 13, lineHeight: 18 },
  tab: { fontSize: 11, lineHeight: 15, fontWeight: "500" },
} satisfies Record<string, TextStyle>;
