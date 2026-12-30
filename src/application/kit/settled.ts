import { useEffect, useState } from "react";
/**
 * Whether something has been up long enough to be seen. A button that cannot be taken back waits for
 * it, because the press may have been meant for what was in its place a moment ago.
 */
export function useSettled(open: boolean, pause: number): boolean {
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => setSettled(true), pause);
    return () => {
      clearTimeout(timer);
      setSettled(false);
    };
  }, [open, pause]);
  return settled;
}
