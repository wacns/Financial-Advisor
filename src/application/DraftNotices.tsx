import React, { useState } from "react";
import { useAppearance } from "./appearance.tsx";
import { Button, Label, Muted, Row, Stack } from "./ui.tsx";
import { TIME_ZONE } from "../locale.ts";
import type { useEntryDraft } from "./useEntryDraft.ts";
function savedTime(savedAt: number, language: string, withDate: boolean) {
  return new Intl.DateTimeFormat(language === "ar" ? "ar-BH" : "en-GB", {
    timeZone: TIME_ZONE,
    calendar: "gregory",
    hour: "2-digit",
    minute: "2-digit",
    ...(withDate ? { day: "numeric", month: "short" } : {}),
  }).format(savedAt);
}
/** Asks what to do with an earlier draft before the form can be filled in. */
export function DraftOffer({
  savedAt,
  onRestore,
  onDiscard,
  onClose,
}: {
  savedAt: number;
  onRestore: () => void;
  onDiscard: () => Promise<void>;
  onClose: () => void;
}) {
  const { colors, language, t } = useAppearance();
  const [failed, setFailed] = useState(false);
  return (
    <Stack style={{ gap: 17 }}>
      <Label style={{ fontWeight: "700" }}>You have an unfinished entry</Label>
      <Label>
        {`${t("Last changed")}: ${savedTime(savedAt, language, true)}`}
      </Label>
      <Muted>
        Restore it to continue where you stopped, or discard it and start again.
        Nothing is recorded until you save.
      </Muted>
      {failed ? (
        <Label accessibilityRole="alert" style={{ color: colors.danger }}>
          The draft could not be discarded. Try again.
        </Label>
      ) : null}
      <Row style={{ justifyContent: "flex-end" }}>
        <Button secondary onPress={onClose}>
          Cancel
        </Button>
        <Button
          secondary
          onPress={() => {
            onDiscard().catch(() => setFailed(true));
          }}
        >
          Discard draft
        </Button>
        <Button onPress={onRestore}>Restore draft</Button>
      </Row>
    </Stack>
  );
}
/** Says whether what has been typed so far would survive closing the form. */
export default function DraftStatus({
  draft,
}: {
  draft: Pick<
    ReturnType<typeof useEntryDraft>,
    "status" | "savedAt" | "attachment" | "keeps"
  >;
}) {
  const { colors, language, t } = useAppearance();
  return (
    <>
      {draft.status === "failed" ? (
        <Label accessibilityRole="alert" style={{ color: colors.danger }}>
          The draft could not be saved. Keep this form open until you save the
          entry.
        </Label>
      ) : draft.status === "idle" ? null : (
        <Muted testID="draft-status">
          {draft.status === "off"
            ? "Not saved yet. You can keep drafts of unfinished entries from Settings."
            : draft.status === "saving"
              ? "Saving draft…"
              : `${t("Draft saved on this device")} · ${savedTime(draft.savedAt, language, false)}`}
        </Muted>
      )}
      {draft.keeps && draft.attachment ? (
        <Muted>
          Attachments are not kept in drafts. Choose the file again after
          restoring.
        </Muted>
      ) : null}
    </>
  );
}
