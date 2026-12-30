import React, { useEffect, useMemo, useState } from "react";
import { Button, Label, Muted, Section } from "./ui.tsx";
import ConfirmSheet from "./ConfirmSheet.tsx";
import { CountRow, kindNames } from "./Counts.tsx";
import Problem from "./Problem.tsx";
import TitledSheet, { useSheet } from "./TitledSheet.tsx";
import type { SheetState } from "./TitledSheet.tsx";
import { exportBackup } from "./backup.ts";
import Segmented from "./kit/Segmented.tsx";
import { sameData } from "./sync-changes.ts";
import { categoryPaths } from "../domain/categories.ts";
import { startFresh } from "../domain/fresh.ts";
import type { FreshStart } from "../domain/fresh.ts";
import { collectionKeys } from "../domain/model.ts";
import type { Workspace } from "../domain/types.ts";
import { errorMessage } from "../guards.ts";
import type { ScreenProps } from "./screenTypes.ts";
const choices: Record<
  FreshStart,
  { name: string; what: string; question: string; sure: string; yes: string }
> = {
  newStart: {
    name: "New start",
    what: "Removes your transactions and payment history. Accounts keep their balances, and your budgets, bills, categories and settings stay.",
    question: "Remove your history?",
    sure: "Your transactions and payment history go. You can undo this for a few seconds, and later only with a backup.",
    yes: "Remove history",
  },
  clearAll: {
    name: "Clear all",
    what: "Removes all your own records, accounts and budgets included. Only your sign-in, language, theme and animations stay.",
    question: "Clear everything?",
    sure: "All your own records go. You can undo this for a few seconds, and later only with a backup.",
    yes: "Clear everything",
  },
};
const payments = (s: Workspace) => s.subscriptions.reduce((sum, plan) => sum + plan.payments.length, 0);
/** What goes, kind by kind. More tags can stay than there were: those that only transactions had. */
function changes(state: Workspace, next: Workspace) {
  const kinds: [string, (s: Workspace) => number][] = [
    ...collectionKeys.map((key): [string, (s: Workspace) => number] => [kindNames[key], (s) => s[key].length]),
    ["Payments of subscriptions", payments],
    ["Categories", (s) => categoryPaths(s).length],
  ];
  return kinds
    .map(([name, count]) => ({ name, now: count(state), after: count(next) }))
    .filter(({ now, after }) => now > after);
}
/** What someone may not expect of it, as far as it is about something they have. */
function notes(state: Workspace, next: Workspace, choice: FreshStart, demo: boolean): string[] {
  const own =
    choice === "clearAll"
      ? ["Your currency, the first day of the month, categories and the times and kinds of reminders go back to how they were at the start. Reminders stay on where you turned them on."]
      : [
          next.debts.length < state.debts.length || next.installments.length < state.installments.length
            ? "Debts and installments that are paid off go as well."
            : "",
          state.budgets.length || state.cycleBudgets.length
            ? "Your budgets count what you spend from zero again, this month as well."
            : "",
          state.transactions.some((row) => row.projectId)
            ? "What you spent on projects counts from zero again. Paid milestones stay paid."
            : "",
          next.installments.some((plan) => plan.payments.length)
            ? "Installments remember what you paid, so what is left stays right."
            : "",
        ];
  return [...own, demo ? "" : "It applies on all your devices. Shared accounts stay as they are."].filter(Boolean);
}
function Choice({ workspace: w, sheet }: { workspace: ScreenProps["workspace"]; sheet: SheetState }) {
  const [choice, setChoice] = useState<FreshStart>("newStart"),
    [exporting, setExporting] = useState(false),
    // What the question is about: that stays on screen, also while the sheet goes.
    [before, setBefore] = useState<Workspace | null>(null),
    [done, setDone] = useState(false),
    [problem, setProblem] = useState<string>();
  const asked = useSheet(),
    { name, what, question, sure, yes } = choices[choice],
    { demo } = w,
    state = before ?? w.state;
  const { rows, about, nothing } = useMemo(() => {
    const next = startFresh(state, choice);
    return {
      rows: changes(state, next),
      about: notes(state, next, choice, demo),
      nothing: sameData(state, next),
    };
  }, [state, choice, demo]);
  const { close } = sheet;
  // One after the other, as a phone cannot take two sheets away at once.
  useEffect(() => {
    if (asked.shown) return;
    if (done) close();
    else setBefore(null);
  }, [done, asked.shown, close]);
  function ask() {
    setProblem(undefined);
    setBefore(state);
    asked.show();
  }
  async function download() {
    setExporting(true);
    setProblem(undefined);
    try {
      await exportBackup(state);
    } catch (error) {
      setProblem(errorMessage(error));
    } finally {
      setExporting(false);
    }
  }
  return (
    <>
      <Segmented
        label="What to remove"
        value={choice}
        options={[
          { value: "newStart", label: choices.newStart.name },
          { value: "clearAll", label: choices.clearAll.name },
        ]}
        onChange={(value) => setChoice(value === "clearAll" ? "clearAll" : "newStart")}
      />
      <Label>{what}</Label>
      {nothing ? (
        <Muted>There is nothing to remove.</Muted>
      ) : (
        <>
          {rows.length ? (
            <Section title="Now and afterwards" testID="fresh-counts">
              {rows.map((row) => (
                <CountRow key={row.name} {...row} />
              ))}
            </Section>
          ) : null}
          {about.map((note) => (
            <Muted key={note}>{note}</Muted>
          ))}
          <Problem>{problem}</Problem>
          <Button secondary icon="share" busy={exporting} onPress={() => void download()}>
            Export full backup
          </Button>
        </>
      )}
      <Button danger icon="delete" disabled={nothing || done} onPress={ask}>
        {name}
      </Button>
      <ConfirmSheet
        sheet={asked}
        title={question}
        icon="delete"
        yes={yes}
        no="Keep everything"
        onYes={async () => {
          if (await w.startFresh(choice, state)) setDone(true);
          else setProblem("Your records changed on another device. Look at what goes now, and confirm again.");
        }}
      >
        {sure}
      </ConfirmSheet>
    </>
  );
}
/** Takes away the history, or everything, after showing what goes. */
export default function StartFresh({
  workspace,
  sheet,
}: {
  workspace: ScreenProps["workspace"];
  sheet: SheetState;
}) {
  return (
    <TitledSheet sheet={sheet} title="Start fresh" testID="start-fresh">
      <Choice workspace={workspace} sheet={sheet} />
    </TitledSheet>
  );
}
