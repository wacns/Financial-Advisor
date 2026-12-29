import { useEffect } from "react";
let sheets = 0;
/** For a sheet: the page is covered for as long as it is there, its way out included. */
export function useCover(there: boolean) {
  useEffect(() => {
    if (!there) return;
    sheets++;
    return () => {
      sheets--;
    };
  }, [there]);
}
/** Whether a sheet is over the page just now, so nobody would see something move there yet. */
export const covered = () => sheets > 0;
