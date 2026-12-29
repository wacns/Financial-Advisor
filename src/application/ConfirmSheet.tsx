import React, { useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Button, Label } from "./ui.tsx";
import Problem from "./Problem.tsx";
import TitledSheet from "./TitledSheet.tsx";
import type { SheetState } from "./TitledSheet.tsx";
import type { IconName } from "./kit/iconNames.ts";
import { errorMessage } from "../guards.ts";
import { space } from "./theme.ts";
/** The second half of a double press on what opened the question must not answer it as well. */
const pause = 500;
/** Asks before something that is hard to notice or to take back. */
export default function ConfirmSheet({
  sheet,
  title,
  children,
  icon,
  yes,
  no,
  onYes,
}: {
  sheet: SheetState;
  title: string;
  /** What will happen, in a sentence or two. */
  children: string;
  icon?: IconName;
  /** What the buttons say: the action itself, and the way out. */
  yes: string;
  no: string;
  onYes: () => Promise<unknown>;
}) {
  const [busy, setBusy] = useState(false),
    [problem, setProblem] = useState<string>();
  const [ready, setReady] = useState(false),
    answering = useRef(false);
  useEffect(() => {
    if (!sheet.open) return;
    setProblem(undefined);
    setReady(false);
    const timer = setTimeout(() => setReady(true), pause);
    return () => clearTimeout(timer);
  }, [sheet.open]);
  async function answer() {
    if (answering.current || !ready || !sheet.open) return;
    answering.current = true;
    setBusy(true);
    setProblem(undefined);
    try {
      await onYes();
      sheet.close();
    } catch (error) {
      setProblem(errorMessage(error));
    } finally {
      answering.current = false;
      setBusy(false);
    }
  }
  return (
    <TitledSheet sheet={sheet} title={title} locked={busy} testID="confirm-sheet">
      <Label>{children}</Label>
      <Problem>{problem}</Problem>
      <View style={styles.answers}>
        <Button secondary disabled={busy} onPress={sheet.close}>
          {no}
        </Button>
        <Button danger icon={icon} busy={busy} disabled={!ready} onPress={answer}>
          {yes}
        </Button>
      </View>
    </TitledSheet>
  );
}
const styles = StyleSheet.create({ answers: { gap: space.s } });
