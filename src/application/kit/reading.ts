import { Platform } from "react-native";
/**
 * The side a language starts from, for a view that everything below follows. A phone takes it from
 * the style. The web takes it from the attribute, or "start" and "end" in a style stay left and right.
 */
export function reading(language: string) {
  const direction = language === "ar" ? "rtl" : "ltr";
  return Platform.OS === "web"
    ? { style: null, props: { dir: direction } }
    : { style: { direction } as const, props: {} };
}
