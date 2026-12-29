import React, { useState } from "react";
import { Button } from "./ui.tsx";
/** Shows a few rows of a list in a sheet first, and more of them on request. */
export function useMore(count: number, first: number) {
  const [shown, setShown] = useState(first);
  return {
    shown,
    more:
      shown < count ? (
        <Button quiet onPress={() => setShown(shown + 12)}>
          Show more
        </Button>
      ) : null,
  };
}
