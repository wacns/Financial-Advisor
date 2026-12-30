import React, { Activity, startTransition, useDeferredValue, useEffect, useRef, useState } from "react";
import type { ReactElement } from "react";
import { Platform } from "react-native";
import { tabs } from "./pages.ts";
import type { PageId } from "./pages.ts";
const keeps = Platform.OS !== "web";
/** What the page showed last comes first. What changed since then follows as soon as it is drawn. */
function Kept({ shown, children }: { shown: boolean; children: ReactElement }) {
  return <Activity mode={shown ? "visible" : "hidden"}>{useDeferredValue(children)}</Activity>;
}
/**
 * On a phone, a page of the tab bar stays as it was left: going back shows it at once, where it was.
 * The other tabs are drawn out of sight once the first page has settled, each in its turn, so that
 * they open at once as well. No page is drawn again while it is out of sight, and one that is not in
 * the tab bar is built each time it is opened.
 */
export default function KeptPages({
  page,
  ready,
  draw,
}: {
  page: PageId;
  /** Whether there is something to show on the pages yet. */
  ready: boolean;
  draw: (page: PageId) => ReactElement;
}) {
  const kept = useRef(new Map<PageId, ReactElement>()).current,
    [ahead, setAhead] = useState(0),
    here = keeps && tabs.includes(page);
  useEffect(() => {
    if (!keeps || !ready || ahead >= tabs.length) return;
    const timer = setTimeout(
      () => startTransition(() => setAhead((count) => count + 1)),
      ahead ? 300 : 1000,
    );
    return () => clearTimeout(timer);
  }, [ready, ahead]);
  if (here) kept.set(page, draw(page));
  for (const id of tabs.slice(0, ahead)) if (!kept.has(id)) kept.set(id, draw(id));
  return (
    <>
      {[...kept].map(([id, last]) => (
        <Kept key={id} shown={id === page}>
          {last}
        </Kept>
      ))}
      {here ? null : draw(page)}
    </>
  );
}
