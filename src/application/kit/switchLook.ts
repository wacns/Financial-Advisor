import type { ViewStyle } from "react-native";
import { radius } from "../theme.ts";
export const track: ViewStyle = {
  width: 50,
  height: 30,
  borderRadius: radius.pill,
  borderWidth: 2,
  justifyContent: "center",
};
export const knob: ViewStyle = {
  width: 20,
  height: 20,
  borderRadius: radius.pill,
  alignSelf: "flex-start",
};
/** The knob is smaller while off, so the two states differ in more than color and place. */
export const small = 0.7;
/** From three points inside one end of the track to three points inside the other. */
export const travel = 23;
