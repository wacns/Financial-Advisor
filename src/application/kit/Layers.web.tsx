import type { ReactNode } from "react";
import { createPortal } from "react-dom";
/** In a browser every sheet is a dialog of its own, which already is above the page. */
export function LayerHost({ children }: { children?: ReactNode }) {
  return children;
}
/**
 * Above the page and above every dialog. The dialogs are put at the end of the document, so this
 * has to be there too, and higher.
 */
export function Layer({ children }: { children: ReactNode; passing?: boolean }) {
  return createPortal(<div data-layer="">{children}</div>, document.body);
}
