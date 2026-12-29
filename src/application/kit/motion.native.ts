import { useReducedMotion } from "react-native-reanimated";
import { useAppearance } from "../appearance.tsx";
/** Whether things should stay where they are: asked for on the phone or in the app's settings. */
export function useStill(): boolean {
  const reduced = useReducedMotion(),
    { motion } = useAppearance();
  return reduced || !motion;
}
