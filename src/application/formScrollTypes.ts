import type { ComponentType, ReactNode } from "react";
import type { StyleProp, ViewStyle } from "react-native";
export type FormScrollProps = {
  contentContainerStyle?: StyleProp<ViewStyle>;
  children?: ReactNode;
};
export interface FormScrollModule {
  default: ComponentType<FormScrollProps>;
}
