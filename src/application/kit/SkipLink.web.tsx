import React from "react";
import type { Satisfies } from "../../platform/contracts.ts";
import { useAppearance } from "../appearance.tsx";
import type { SkipLinkModule } from "./contracts.ts";
import type * as Self from "./SkipLink.web.tsx";
/** The first stop of the Tab key: past the navigation, straight to the page. Hidden until then. */
export default function SkipLink() {
  const { colors, t } = useAppearance();
  return (
    <a
      href="#main"
      data-skip=""
      // The address already names the page, so it stays as it is.
      onClick={(event) => {
        event.preventDefault();
        document.getElementById("main")?.focus();
      }}
      style={{ background: colors.action, color: colors.onAction }}
    >
      {t("Skip to the page")}
    </a>
  );
}
// Compile-time check that this module matches the skip link contract.
export type SkipLinkCheck = Satisfies<SkipLinkModule, typeof Self>;
