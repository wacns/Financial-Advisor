import { Platform } from "react-native";
import * as Font from "expo-font";
import symbols from "@expo-google-fonts/material-symbols/400Regular/MaterialSymbols_400Regular.ttf";
export const iconFont = "MaterialSymbols";
/** Android draws its icons from a font. It is read before the first page, so no icon starts blank. */
export const loadIcons = async () => {
  if (Platform.OS === "android") await Font.loadAsync({ [iconFont]: symbols });
};
