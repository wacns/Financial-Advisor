import React, { useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useAppearance } from "./appearance.tsx";
import { Body, Button, Card, Muted, Section } from "./ui.tsx";
import Assistant from "./Assistant.tsx";
import DraftList from "./DraftList.tsx";
import type { CaptureItem } from "./DraftList.tsx";
import Field from "./Field";
import { ChipRow, ChoiceChip } from "./FilterChip.tsx";
import PageMenu from "./PageMenu.tsx";
import Problem from "./Problem.tsx";
import TitledSheet, { useSheet } from "./TitledSheet.tsx";
import { spellOutNotes } from "./captureText.ts";
import { parseTransactionText } from "../domain/capture.ts";
import { captureAccount } from "../domain/assistant.ts";
import { categoryPaths, incomeCategory, readCategory } from "../domain/categories.ts";
import { currencyCodes } from "../domain/model.ts";
import {
  recognizeSpeech,
  speechSupported,
  stopSpeech,
} from "../platform/speech";
import { errorMessage, field } from "../guards.ts";
import { say } from "../sentences.ts";
import { space } from "./theme.ts";
import type { OpenForm, ScreenProps } from "./screenTypes.ts";
import type { WorkspaceController } from "./useWorkspace.ts";

export function reviewCapture(
  w: WorkspaceController,
  open: OpenForm,
  draft: unknown,
) {
  const currency = field(draft, "currency"),
    type = field(draft, "type"),
    category = readCategory(w.state, type, field(draft, "category"));
  const account = captureAccount(w.state, currency);
  if (!account)
    throw Error(
      say("Add a {currency} account before reviewing this entry.", {
        currency: String(currency),
      }),
    );
  const categories = categoryPaths(w.state);
  // The captured currency selects the initial matching account. After that,
  // let the form derive its label from the account the user is reviewing.
  // Object.assign copies exactly what the object spread copied, for any draft value.
  const entry: Record<string, unknown> = Object.assign({}, draft);
  delete entry.currency;
  open("transaction", undefined, {
    draft: {
      ...entry,
      accountId: account.id,
      category: categories.some((c) => c === category)
        ? category
        : type === "income"
          ? incomeCategory(w.state)
          : categories[0],
    },
  });
}

/** Payments written, pasted or spoken become entries to check. Questions about money come second. */
export default function MoneyTools({
  workspace: w,
  open,
  month,
  capture,
  onCaptureConsumed,
}: Pick<
  ScreenProps,
  "workspace" | "open" | "month" | "capture" | "onCaptureConsumed"
>) {
  const { language, t } = useAppearance(),
    shortcuts = useSheet();
  const [text, setText] = useState(""),
    [currency, setCurrency] = useState("BHD"),
    [drafts, setDrafts] = useState<CaptureItem[]>([]),
    [error, setError] = useState<string>(),
    [listening, setListening] = useState(false),
    [spoken, setSpoken] = useState<string>();
  // People mostly speak the language they read, until they choose the other one.
  const speechLanguage = spoken ?? (language === "ar" ? "ar-BH" : "en-BH");
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      stopSpeech().catch(() => {});
    };
  }, []);
  useEffect(() => {
    if (!capture) return;
    // A capture link carries either message text or a ready draft.
    if ("text" in capture && capture.text) {
      setText(capture.text);
      setDrafts([]);
    } else if ("draft" in capture && capture.draft) {
      setDrafts([
        {
          draft: capture.draft,
          warnings: [
            "Review the amount, direction, date and account before saving.",
          ],
          source: "Shortcut",
        },
      ]);
    }
    onCaptureConsumed();
  }, [capture, onCaptureConsumed]);
  function parse() {
    setError(undefined);
    try {
      setDrafts(
        parseTransactionText(spellOutNotes(text, currency), { defaultCurrency: currency }),
      );
    } catch (e) {
      setError(errorMessage(e));
    }
  }
  const review = (draft: unknown) => reviewCapture(w, open, draft);
  async function dictate() {
    setError(undefined);
    setListening(true);
    try {
      const result = await recognizeSpeech(speechLanguage);
      if (alive.current && result) {
        setText((previous) => (previous ? `${previous}\n${result}` : result));
        setDrafts([]);
      }
    } catch (e) {
      if (alive.current) setError(errorMessage(e));
    } finally {
      if (alive.current) setListening(false);
    }
  }
  return (
    <Body>
      <PageMenu
        items={[
          {
            id: "shortcuts",
            label: "Shortcuts & quick entry",
            icon: "info",
            onPress: shortcuts.show,
          },
        ]}
      />
      <Section
        plain
        footer={[
          "Messages are read on your device. Nothing is saved until you review an entry and press Save.",
          "Voice uses your device's speech service, which may process audio online. Microphone access is requested only when you choose it. Speech availability depends on the device and language.",
        ]
          .map(t)
          .join("\n\n")}
      >
        <Card>
          <Field
            label="What did you pay or receive?"
            type="textarea"
            value={text}
            onChange={(value) => {
              setText(value);
              setDrafts([]);
            }}
          />
          <Muted>
            For example: Coffee 1.200, taxi 3. You can also paste messages from your bank, one per
            line.
          </Muted>
          <ChipRow>
            <ChoiceChip
              label="Default capture currency"
              value={currency}
              all={currency}
              onChange={setCurrency}
              options={currencyCodes.map((code) => ({ value: code, label: code }))}
            />
            {speechSupported() ? (
              <ChoiceChip
                label="Speech language"
                value={speechLanguage}
                all={speechLanguage}
                onChange={setSpoken}
                options={[
                  { value: "en-BH", label: "English" },
                  { value: "ar-BH", label: "العربية" },
                ]}
              />
            ) : null}
            {text && !listening ? (
              <Button
                quiet
                onPress={() => {
                  setText("");
                  setDrafts([]);
                  setError(undefined);
                }}
              >
                Clear
              </Button>
            ) : null}
          </ChipRow>
          <View style={styles.buttons}>
            <Button disabled={!text.trim() || listening} onPress={parse}>
              Prepare drafts
            </Button>
            {listening ? (
              <Button
                secondary
                icon="stop"
                onPress={() => stopSpeech().catch((e) => setError(errorMessage(e)))}
              >
                Finish speaking
              </Button>
            ) : (
              <Button secondary icon="mic" disabled={!speechSupported()} onPress={dictate}>
                Dictate
              </Button>
            )}
          </View>
          {listening ? (
            <Muted accessibilityLiveRegion="polite">Listening. Stop when you have finished.</Muted>
          ) : null}
          <Problem>{error}</Problem>
        </Card>
      </Section>
      {drafts.length ? (
        <DraftList
          state={w.state}
          title="Review captured entries"
          footer="Ambiguous amounts and dates are left for you to enter. Text-message drafts are checked for duplicate saves. Review Transactions before intentionally recording a separate payment."
          drafts={drafts}
          onReview={review}
        />
      ) : null}
      <Assistant workspace={w} month={month} onReview={review} />
      <TitledSheet sheet={shortcuts} title="Shortcuts & quick entry">
        <Muted>
          On iOS, choose FinancialAdvisor → Review payment in Shortcuts. You can
          pass text from a personal automation, or pass an amount, description
          and currency. The app opens a draft for review. FinancialAdvisor does
          not read your SMS inbox or Apple Pay history.
        </Muted>
        <Muted>
          URL example:
          com.wacns.financialadvisor://capture?amount=4.250&amp;currency=BHD&amp;name=Coffee
        </Muted>
        <Muted>
          Android also supports this URL and the existing home-screen
          quick-entry and template widgets. A newer native build is required for
          microphone capture and iOS Shortcuts.
        </Muted>
      </TitledSheet>
    </Body>
  );
}
const styles = StyleSheet.create({
  buttons: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: space.xs },
});
