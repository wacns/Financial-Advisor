import React, { useState } from "react";
import { Image, StyleSheet, View } from "react-native";
import { Amount, Body, Button, Empty, IconTile, Muted, Section } from "./ui.tsx";
import { DetailRow } from "./Detail.tsx";
import Field from "./Field";
import { useAppearance } from "./appearance.tsx";
import ListRow from "./ListRow.tsx";
import { reviewCapture } from "./MoneyTools.tsx";
import { PageAction } from "./PageMenu.tsx";
import Problem from "./Problem.tsx";
import { fullDate } from "./plans.ts";
import { parseReceipt } from "../domain/receipt.ts";
import { errorMessage } from "../guards.ts";
import { bahrainDate, formatMoney as money } from "../locale.ts";
import { asTyped, categoryName } from "../sentences.ts";
import { native } from "../platform/runtime";
import { scanReceipt } from "../platform/files";
import type { ScreenProps } from "./screenTypes.ts";
import { space } from "./theme.ts";
const noText = "No text was found in this picture. Try again closer and in better light.",
  // Any other problem comes from the text reader in its own words, or without any.
  plain = [noText, "File must be smaller than 16 MB.", "Allow camera access to scan a receipt."];
export function Receipts({ workspace: w, open }: Pick<ScreenProps, "workspace" | "open">) {
  const [busy, setBusy] = useState(false),
    [text, setText] = useState<string | null>(null),
    [photo, setPhoto] = useState(""),
    [problem, setProblem] = useState<string>();
  async function scan(camera: boolean) {
    if (busy) return;
    setBusy(true);
    setProblem(undefined);
    try {
      const read = await scanReceipt(camera);
      // Nothing comes back when the person changes their mind.
      if (!read) return;
      if (!read.text.trim()) throw Error(noText);
      setText(read.text);
      setPhoto(read.photo);
    } catch (error) {
      const said = errorMessage(error);
      setProblem(
        said && plain.includes(said) ? said : "This picture could not be read. Try another one.",
      );
    } finally {
      setBusy(false);
    }
  }
  const choose = { label: "Choose receipt image", icon: "photo", onPress: () => scan(false) } as const,
    main = native
      ? ({ label: "Take receipt photo", icon: "camera", onPress: () => scan(true) } as const)
      : choose;
  return (
    <Body>
      <PageAction {...main} />
      {text === null || busy ? (
        <Section>
          {busy ? (
            <View accessibilityLiveRegion="polite">
              <ListRow
                icon="receipts"
                title="Recognizing receipt…"
                subtitle="This can take a minute the first time."
              />
            </View>
          ) : (
            <View style={styles.start}>
              <Empty icon="receipts" title="Scan a receipt" action={main}>
                The total, the shop and the date are read on this device, and you check them before
                anything is saved. Printed receipts in English work best.
              </Empty>
              {native ? (
                <Button quiet icon="photo" onPress={choose.onPress}>
                  {choose.label}
                </Button>
              ) : null}
            </View>
          )}
        </Section>
      ) : (
        <Found workspace={w} open={open} photo={photo} text={text} setText={setText} />
      )}
      <Problem>{problem}</Problem>
      {native && text !== null && !busy ? (
        <Button quiet icon="photo" onPress={choose.onPress}>
          {choose.label}
        </Button>
      ) : null}
    </Body>
  );
}
/** What was read from the receipt, to check before it becomes a transaction. */
function Found({
  workspace: w,
  open,
  photo,
  text,
  setText,
}: Pick<ScreenProps, "workspace" | "open"> & {
  photo: string;
  text: string;
  setText: (text: string) => void;
}) {
  const { colors, t } = useAppearance(),
    [written, setWritten] = useState(false),
    [problem, setProblem] = useState<string>();
  const { accounts, settings } = w.state,
    parsed = parseReceipt(text),
    // Most receipts do not name their currency.
    currency =
      parsed.currency ||
      (accounts.find((a) => a.id === settings.defaultAccountId) ?? accounts[0])?.currency ||
      settings.base;
  function review() {
    setProblem(undefined);
    try {
      reviewCapture(w, open, { ...parsed, currency, date: parsed.date || bahrainDate() });
    } catch (error) {
      setProblem(errorMessage(error));
    }
  }
  return (
    <Section>
      <Image
        source={{ uri: photo }}
        accessibilityLabel={t("Photo of the receipt")}
        resizeMode="contain"
        style={[styles.photo, { backgroundColor: colors.soft }]}
      />
      <View style={styles.box}>
        <View style={styles.head}>
          <IconTile icon="receipts" />
          <View style={styles.texts}>
            {parsed.amount ? (
              <Amount size={30}>{money(Number(parsed.amount), currency)}</Amount>
            ) : null}
            <Muted>
              {parsed.amount
                ? "Total on the receipt"
                : "No clear total was found. You can enter it in the next step."}
            </Muted>
          </View>
        </View>
      </View>
      {parsed.name ? <DetailRow label="Shop" value={asTyped(parsed.name)} /> : null}
      <DetailRow label="Date" value={parsed.date ? fullDate(parsed.date) : "Not found, so today"} />
      <DetailRow label="Category" value={categoryName(parsed.category)} />
      <View style={styles.box}>
        <Problem>{problem}</Problem>
        <Button icon="check" disabled={!text.trim()} onPress={review}>
          Review expense
        </Button>
        <Button quiet expanded={written} onPress={() => setWritten(!written)}>
          {written ? "Hide text" : "Show text"}
        </Button>
        {written ? (
          <Field
            label="Recognized receipt text"
            type="textarea"
            value={text}
            onChange={setText}
          />
        ) : null}
      </View>
    </Section>
  );
}
const styles = StyleSheet.create({
  start: { paddingBottom: native ? space.l : 0 },
  box: { padding: space.l, gap: space.s },
  // To compare what was read with what is printed.
  photo: { width: "100%", height: 220 },
  head: { flexDirection: "row", alignItems: "center", gap: space.s },
  texts: { flex: 1, minWidth: 0, gap: 2 },
});
