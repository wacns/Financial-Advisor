import type { ReactNode } from "react";
/** Phones need gesture and keyboard tracking around the whole app. A browser has its own. */
export default function Root({ children }: { children?: ReactNode }) {
  return children;
}
