import { useAppearance } from "./appearance.tsx";
import React, { useState } from "react";
import {
  Modal,
  View,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { useSafeAreaInsets } from "../platform/safe-area";
import Field from "./Field";
import FileField from "./FileField.tsx";
import { Button, Heading, Muted, Label, Row, colors } from "./ui.tsx";
import { errorMessage } from "../guards.ts";
import DraftStatus, { DraftOffer } from "./DraftNotices.tsx";
import { useEntryDraft } from "./useEntryDraft.ts";
import type { FormSpec } from "./enhancementForms.ts";
export default function EntryModal({
  form,
  draftScope,
  onClose,
  onSave,
}: {
  form: FormSpec;
  /** Whose drafts this form uses; without it the form is not kept when closed. */
  draftScope?: string;
  onClose: () => void;
  onSave: (
    kind: string,
    values: Record<string, unknown>,
    id: string | null | undefined,
  ) => Promise<unknown>;
}) {
  const { colors, motion, language, t } = useAppearance();
  const [values, setValues] = useState(form.values),
    [error, setError] = useState<string | undefined>(""),
    [busy, setBusy] = useState(false);
  const insets = useSafeAreaInsets();
  const draft = useEntryDraft(
    form,
    values,
    // A confirmation has no fields to restore.
    form.fields.length ? draftScope : undefined,
  );
  // An earlier draft is restored or discarded before the form can be filled in.
  const fields = draft.offer ? [] : form.fields;
  async function submit() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await onSave(form.kind, values, form.id);
      // The entry is recorded, so a draft that cannot be deleted must not look like a failed save.
      await draft.finish().catch(() => {});
      onClose();
    } catch (error) {
      setError(errorMessage(error));
      setBusy(false);
    }
  }
  async function close() {
    if (busy) return;
    // If the draft could not be saved, stay open and say so instead of losing the entry.
    if (await draft.flush()) onClose();
  }
  async function discard() {
    setError("");
    try {
      await draft.finish();
      onClose();
    } catch {
      setError("The draft could not be discarded. Try again.");
    }
  }
  return (
    <Modal
      visible
      transparent
      animationType={motion ? "fade" : "none"}
      onRequestClose={close}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={{
          flex: 1,
          justifyContent: "center",
          alignItems: "center",
          padding: 16,
          paddingTop: Math.max(16, insets.top),
          paddingBottom: Math.max(16, insets.bottom),
          backgroundColor: "#10291dc0",
        }}
      >
        <View
          testID="entry-dialog"
          accessibilityLabel={t(form.title)}
          accessibilityViewIsModal
          style={{
            width: "100%",
            maxWidth: 540,
            direction: language === "ar" ? "rtl" : "ltr",
            maxHeight: "94%",
            borderRadius: 18,
            backgroundColor: colors.white,
            overflow: "hidden",
          }}
        >
          <ScrollView
            contentContainerStyle={{ padding: 25, gap: 17 }}
            keyboardShouldPersistTaps="handled"
          >
            <Muted>SMALL STEPS, FORWARD</Muted>
            <Heading>{form.title}</Heading>
            {fields.map((field) => {
              const props = {
                ...field,
                label: field.label.replaceAll(
                  "BHD",
                  // String() is the conversion replaceAll applies to a replacement value.
                  String(
                    values.currency ||
                      (form.fields.some((f) => f.name === "accountId")
                        ? form.accounts?.find(
                            (a) =>
                              a.id ===
                              (values.accountId || form.accounts?.[0]?.id),
                          )?.currency
                        : undefined) ||
                      form.reportingCurrency ||
                      "BHD",
                  ),
                ),
                value: values[field.name],
                disabled: busy || draft.checking,
                // FileField passes a file name; the native picker passes an option index here.
                onChange: (value: string, fileName?: string | number) =>
                  setValues((previous) => ({
                    ...previous,
                    [field.name]: value,
                    ...(fileName ? { fileName } : {}),
                  })),
              };
              return ["image", "file"].includes(field.type)
                ? React.createElement(FileField, { key: field.name, ...props })
                : React.createElement(Field, { key: field.name, ...props });
            })}
            {draft.offer ? (
              <DraftOffer
                savedAt={draft.offer.savedAt}
                onRestore={() => {
                  const restored = draft.restore();
                  setValues((previous) => ({ ...previous, ...restored }));
                }}
                onDiscard={draft.discardOffer}
                onClose={onClose}
              />
            ) : null}
            {form.note && !draft.offer ? <Muted>{form.note}</Muted> : null}
            <DraftStatus draft={draft} />
            {error ? (
              <Label accessibilityRole="alert" style={{ color: colors.danger }}>
                {error}
              </Label>
            ) : null}
            {draft.offer ? null : (
              <Row style={{ justifyContent: "flex-end" }}>
                {draft.keeps ? (
                  <Button secondary disabled={busy} onPress={discard}>
                    Discard draft
                  </Button>
                ) : null}
                <Button secondary disabled={busy} onPress={close}>
                  {draft.keeps ? "Close and keep draft" : "Cancel"}
                </Button>
                <Button disabled={busy || draft.checking} onPress={submit}>
                  {busy ? "Saving…" : form.submitLabel || "Save"}
                </Button>
              </Row>
            )}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
