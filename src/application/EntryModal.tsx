import React, { useCallback, useEffect, useRef, useState } from "react";
import { Keyboard, Platform, StyleSheet, View } from "react-native";
import { useAppearance } from "./appearance.tsx";
import Field from "./Field";
import FileField from "./FileField.tsx";
import { CategoryPicks, Swatches } from "./Picks.tsx";
import { accountIcon, categoryIcon, savedIcons } from "./accountIcon.ts";
import { Button, Heading, Muted, Label } from "./ui.tsx";
import Sheet from "./kit/Sheet";
import Press from "./kit/Press";
import Icon from "./kit/Icon";
import * as haptics from "../platform/haptics";
import { errorMessage } from "../guards.ts";
import type { FormField, FormSpec } from "./enhancementForms.ts";
import {
  draftOf,
  draftOwner,
  dropDraft,
  fieldOf,
  firstToType,
  isChanged,
  keepDraft,
} from "./formState.ts";
import { typingProblem } from "./fieldOptions.ts";
import { followChange, isShown, valuesToSave } from "./forms.ts";
import { bar, space, touch, type } from "./theme.ts";
export default function EntryModal({
  form,
  onClose,
  onSave,
}: {
  form: FormSpec;
  onClose: () => void;
  onSave: (
    kind: string,
    values: Record<string, unknown>,
    id: string | null | undefined,
  ) => Promise<unknown>;
}) {
  const { colors, t } = useAppearance();
  const [draft, setDraft] = useState(() => draftOf(form)),
    [owner] = useState(draftOwner);
  const [values, setValues] = useState(draft?.values ?? form.values),
    [touched, setTouched] = useState<ReadonlySet<string>>(new Set(draft?.touched)),
    [failure, setFailure] = useState<{ text: string; field?: string } | null>(null),
    [busy, setBusy] = useState(false),
    [open, setOpen] = useState(true);
  const saving = useRef(false),
    done = useRef(false),
    latest = useRef({ values, touched });
  latest.current = { values, touched };
  // Closing the form in passing, or leaving the page, keeps what was typed. Cancel does not.
  useEffect(
    () => () => {
      const { values, touched } = latest.current;
      if (!done.current) keepDraft(form, { values, touched: [...touched] }, owner);
    },
    [form, owner],
  );
  const leave = useCallback(() => setOpen(false), []),
    cancel = () => {
      done.current = true;
      dropDraft(form);
      setOpen(false);
    };
  const startOver = () => {
    dropDraft(form);
    setDraft(undefined);
    setValues(form.values);
    setTouched(new Set());
    setFailure(null);
  };
  const shown = form.fields.filter((field) => isShown(field, values)),
    main = shown.filter((field) => !field.extra),
    more = shown.filter((field) => field.extra);
  const [opened, setOpened] = useState(
    () =>
      more.some((field) => isChanged(field, values[field.name])) ||
      // Two short fields are no trouble to anyone.
      more.length < 3,
  );
  const [first] = useState(() => (draft ? undefined : firstToType(form, main)));
  async function submit() {
    if (saving.current) return;
    for (const field of shown) {
      const text = typingProblem(field.type, String(values[field.name] ?? ""), field.max);
      if (!text) continue;
      haptics.failed();
      if (field.extra) setOpened(true);
      // Taken away first: the same message a second time still leads to its field.
      setFailure(null);
      setTimeout(() => setFailure({ text, field: field.name }));
      return;
    }
    saving.current = true;
    // Put away at once: the keyboard need not wait until the change is worked out.
    if (Platform.OS !== "web") Keyboard.dismiss();
    // Most changes are saved before anyone could read that they are being saved.
    const slow = setTimeout(() => setBusy(true), 200);
    setFailure(null);
    try {
      await onSave(form.kind, valuesToSave(form, values, touched), form.id);
      haptics.succeeded();
      done.current = true;
      dropDraft(form);
      setOpen(false);
    } catch (error) {
      haptics.failed();
      const text = errorMessage(error) || "Something went wrong. Nothing was saved.",
        field = fieldOf(text, shown, values, form.values);
      if (more.some((one) => one.name === field)) setOpened(true);
      setFailure({ text, field });
      saving.current = false;
      setBusy(false);
    } finally {
      clearTimeout(slow);
    }
  }
  const change = (name: string, value: unknown, fileName?: string | number) => {
    const now = new Set(touched).add(name);
    setTouched(now);
    setValues((previous) =>
      followChange(
        form,
        { ...previous, [name]: value, ...(fileName ? { fileName } : {}) },
        name,
        now,
      ),
    );
    if (failure?.field === name) setFailure(null);
  };
  const currency = String(
    values.currency ||
      (form.fields.some((f) => f.name === "accountId")
        ? form.accounts?.find((a) => a.id === (values.accountId || form.accounts?.[0]?.id))
            ?.currency
        : undefined) ||
      form.reportingCurrency ||
      "BHD",
  );
  /** What the first of the icons stands for: the one that suits the account or the category. */
  const automatic =
    form.kind === "category"
      ? categoryIcon(form.id ?? "") ?? "categories"
      : accountIcon({ type: String(values.type ?? "") });
  const draw = (field: FormField) => {
    const props = {
      ...field,
      label: field.label.replaceAll("BHD", field.currency ?? currency),
      value: values[field.name],
      disabled: busy,
      autoFocus: field.name === first,
      error: failure?.field === field.name ? failure.text : undefined,
      signed: /negative|signed/.test(field.label) || values.type === "adjustment",
      onSubmit: submit,
      // FileField passes a file name; the native picker passes an option index here.
      onChange: (value: string, fileName?: string | number) =>
        change(field.name, value, fileName),
    };
    switch (field.type) {
      case "image":
      case "file":
        return React.createElement(FileField, { key: field.name, ...props });
      case "categories":
        return (
          <CategoryPicks
            key={field.name}
            {...props}
            onChange={(paths) => change(field.name, paths)}
          />
        );
      case "color":
      case "icon":
        return (
          <Swatches
            key={field.name}
            {...props}
            icons={field.type === "icon" ? savedIcons(automatic) : undefined}
          />
        );
      default:
        return React.createElement(Field, { key: field.name, ...props });
    }
  };
  return (
    <Sheet
      open={open}
      onRequestClose={leave}
      onClosed={onClose}
      label={form.title}
      locked={busy}
      testID="entry-dialog"
      bar={
        <>
          <View style={styles.bar}>
            <View style={styles.side}>
              <Button quiet disabled={busy} onPress={cancel}>
                Cancel
              </Button>
            </View>
            <Heading style={styles.title}>{form.title}</Heading>
            <View style={[styles.side, styles.end]}>
              <Button
                busy={busy}
                // It is felt once the change is saved.
                feel="none"
                onPress={submit}
                testID="entry-save"
                style={styles.save}
              >
                {busy ? "Saving…" : form.submitLabel || "Save"}
              </Button>
            </View>
          </View>
          {/* Beside the button that was pressed, so it is in view wherever the form was scrolled to. */}
          {failure && !failure.field ? (
            <View style={[styles.error, { backgroundColor: colors.dangerSoft }]}>
              <Icon name="error" size={20} color={colors.danger} />
              <Label accessibilityRole="alert" style={[type.subhead, { color: colors.danger, flex: 1 }]}>
                {failure.text}
              </Label>
            </View>
          ) : null}
        </>
      }
    >
      {draft ? (
        <View style={[styles.draft, { backgroundColor: colors.soft }]}>
          <Muted style={styles.draftText}>Picked up where you left off.</Muted>
          <Button quiet disabled={busy} onPress={startOver}>
            Start over
          </Button>
        </View>
      ) : null}
      {form.why ? <Label>{form.why}</Label> : null}
      {main.map(draw)}
      {more.length ? (
        opened ? (
          more.map(draw)
        ) : (
          <Press
            accessibilityRole="button"
            accessibilityLabel={t("More details")}
            accessibilityState={{ expanded: false }}
            {...{ "aria-expanded": false }}
            give={1}
            onPress={() => setOpened(true)}
            style={styles.more}
          >
            <Icon name="expand" size={20} color={colors.tint} />
            <Label style={[type.headline, { color: colors.tint }]}>
              More details
            </Label>
          </Press>
        )
      ) : null}
      {form.note ? <Muted>{form.note}</Muted> : null}
    </Sheet>
  );
}
const styles = StyleSheet.create({
  bar: {
    minHeight: bar,
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    // The words of Cancel and the end of Save stand in line with the fields.
    paddingStart: space.xxs,
    paddingEnd: space.l,
    paddingVertical: space.xxs,
  },
  side: { flexDirection: "row", flexShrink: 0 },
  end: { justifyContent: "flex-end" },
  title: { ...type.headline, flex: 1, minWidth: 0, textAlign: "center" },
  save: { minHeight: touch, paddingVertical: 8, paddingHorizontal: space.l },
  draft: {
    flexDirection: "row",
    alignItems: "center",
    paddingStart: space.s,
    borderRadius: 12,
  },
  draftText: { flex: 1 },
  more: { minHeight: touch, flexDirection: "row", alignItems: "center", gap: space.xs },
  error: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    marginHorizontal: space.l,
    marginBottom: space.xs,
    padding: space.s,
    borderRadius: 12,
  },
});
