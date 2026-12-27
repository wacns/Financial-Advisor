import React, { useCallback, useEffect, useState } from "react";
import { Button, Card, Heading, Label, Muted, Row } from "./ui.tsx";
import { native } from "../platform/runtime";
import { draftScope, entryDrafts } from "./entryDrafts.ts";
import type { ScreenProps } from "./screenTypes.ts";
export default function DraftSettings({
  workspace: w,
}: Pick<ScreenProps, "workspace">) {
  const scope = draftScope(w),
    [on, setOn] = useState<boolean | null>(null),
    [count, setCount] = useState(0),
    [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    if (!scope) return;
    setOn(await entryDrafts.enabled(scope));
    setCount(await entryDrafts.count(scope));
  }, [scope]);
  useEffect(() => {
    load().catch(() => {});
  }, [load]);
  async function change(action: () => Promise<void>, message: string) {
    setBusy(true);
    try {
      await action();
      await load();
      w.setMessage(message);
    } catch {
      w.setMessage("Draft settings could not be changed. Try again.");
    } finally {
      setBusy(false);
    }
  }
  if (!scope) return null;
  return (
    <Card testID="draft-settings">
      <Heading>Unfinished entries</Heading>
      {on === null ? null : (
        <Label>
          {on
            ? "Drafts are on for this device."
            : "Drafts are off for this device."}
        </Label>
      )}
      <Muted>
        If you leave a form before saving, you can restore it for 7 days. Drafts
        stay on this device and are deleted when you sign out or leave the demo.
        Attachments are not kept.
      </Muted>
      <Muted>
        {native
          ? "Drafts are stored in this device's encrypted storage."
          : "Drafts in a browser or the desktop app are not encrypted and can include amounts and notes. Leave this off on a shared computer."}
      </Muted>
      <Row>
        {on ? (
          <Button
            secondary
            disabled={busy}
            onPress={() =>
              change(
                () => entryDrafts.setEnabled(scope, false),
                "Drafts are off. Saved drafts were deleted.",
              )
            }
          >
            Turn off and delete drafts
          </Button>
        ) : (
          <Button
            secondary
            disabled={busy}
            onPress={() =>
              change(
                () => entryDrafts.setEnabled(scope, true),
                "Drafts are on. Unfinished entries stay on this device for 7 days.",
              )
            }
          >
            Keep drafts on this device
          </Button>
        )}
        {on && count ? (
          <Button
            secondary
            disabled={busy}
            onPress={() =>
              change(
                () => entryDrafts.clear(scope),
                "Saved drafts were deleted.",
              )
            }
          >
            Delete saved drafts
          </Button>
        ) : null}
      </Row>
    </Card>
  );
}
