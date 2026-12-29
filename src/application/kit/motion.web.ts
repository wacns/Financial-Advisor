import { useEffect, useState } from "react";
import { useAppearance } from "../appearance.tsx";
const query = "(prefers-reduced-motion: reduce)";
/** Whether things should stay where they are: asked for in the system or in the app's settings. */
export function useStill(): boolean {
  const { motion } = useAppearance(),
    [reduced, setReduced] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const list = matchMedia(query),
      update = () => setReduced(list.matches);
    list.addEventListener("change", update);
    return () => list.removeEventListener("change", update);
  }, []);
  return reduced || !motion;
}
