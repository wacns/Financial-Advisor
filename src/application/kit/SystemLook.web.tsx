import { useEffect } from "react";
import { useAppearance } from "../appearance.tsx";
/** Colors the browser's own bar like the page. */
export default function SystemLook() {
  const { colors } = useAppearance();
  useEffect(() => {
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", colors.cream);
  }, [colors]);
  return null;
}
