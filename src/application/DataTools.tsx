import React, { useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useAppearance } from "./appearance.tsx";
import { Body, Button, Columns, Label, Muted, Section } from "./ui.tsx";
import { DetailRow } from "./Detail.tsx";
import Field from "./Field";
import ListRow from "./ListRow.tsx";
import { PageAction } from "./PageMenu.tsx";
import Problem from "./Problem.tsx";
import Icon from "./kit/Icon";
import { categoryPaths } from "../domain/commands.ts";
import { backupText, parseBackup, importCSV } from "../domain/imports.ts";
import { backupProblem } from "../domain/file-size.ts";
import { collectionKeys } from "../domain/model.ts";
import { errorMessage, field } from "../guards.ts";
import { bahrainDate, formatDate } from "../locale.ts";
import { say } from "../sentences.ts";
import { exportFile } from "../platform/runtime";
import { pickFile } from "../platform/files";
import type { ScreenProps } from "./screenTypes.ts";
import type { CollectionKey, Workspace } from "../domain/types.ts";
import { radius, space, type } from "./theme.ts";
/** Every kind of record a backup replaces. The compiler asks for a name when one is added. */
const kindNames: Record<CollectionKey, string> = {
  accounts: "Accounts",
  transactions: "Transactions",
  budgets: "Budgets",
  goals: "Goals",
  recurring: "Schedules",
  debts: "Debts & loans",
  projects: "Projects",
  warranties: "Warranties",
  cycleBudgets: "Cycle budgets",
  templates: "Templates",
  payees: "Payees & payers",
  tags: "Tags",
  subscriptions: "Subscriptions",
  installments: "Installments",
};
type Backup = { workspace: Workspace; exported: string };
/** The day a backup was made, or "" when the file does not say. */
function exportedOn(text: string): string {
  const time = Date.parse(String(field(JSON.parse(text.replace(/^\uFEFF/, "")), "exportedAt")));
  return Number.isNaN(time) ? "" : bahrainDate(new Date(time));
}
function readBackup(text: string): Backup {
  try {
    return { workspace: parseBackup(text), exported: exportedOn(text) };
  } catch (error) {
    // Any error but a plain one is the browser's own, about a file that is cut off or is no backup.
    throw field(error, "name") === "Error" ? error : Error("Invalid backup. Nothing was changed.");
  }
}
type Part = "backup" | "restore" | "csv";
export function DataTools({ workspace: w, open }: Pick<ScreenProps, "workspace" | "open">) {
  const [backup, setBackup] = useState<Backup | null>(null),
    [csv, setCSV] = useState(""),
    [pasting, setPasting] = useState(false),
    [chosen, setAccount] = useState(""),
    [busy, setBusy] = useState<Part | null>(null),
    [problem, setProblem] = useState<{ part: Part; text?: string } | null>(null);
  const { accounts } = w.state,
    account = accounts.find((a) => a.id === chosen)?.id ?? accounts[0]?.id ?? "";
  const problemOf = (part: Part) => (problem?.part === part ? problem.text : undefined);
  /** Runs one part at a time, and shows what goes wrong in that part. */
  async function run(part: Part, work: () => Promise<void>) {
    if (busy) return;
    setBusy(part);
    setProblem(null);
    try {
      await work();
    } catch (error) {
      setProblem({ part, text: errorMessage(error) });
    } finally {
      setBusy(null);
    }
  }
  const exportAll = () =>
      run("backup", async () => {
        const text = backupText(w.state),
          problem = backupProblem(text);
        if (problem) throw Error(problem);
        await exportFile(text, "application/json", "financial-advisor-full-backup.json");
      }),
    // Either button takes both kinds of file, so a file chosen in the wrong place still works.
    choose = (part: "restore" | "csv") =>
      run(part, async () => {
        const file = await pickFile();
        if (!file) return;
        const name = file.name.toLowerCase();
        if (name.endsWith(".json") || (part === "restore" && !name.endsWith(".csv")))
          setBackup(readBackup(file.text ?? ""));
        else if (file.text) setCSV(file.text);
        else throw Error("There is no text in this file. Choose a CSV file.");
      }),
    restore = (chosen: Backup) =>
      run("restore", async () => {
        await w.replace(chosen.workspace);
        setBackup(null);
      }),
    importRows = () =>
      run("csv", async () => {
        const result = importCSV(w.state, csv, account);
        const { added, skipped, transfers, elsewhere } = result;
        // With nothing new to save, what other devices saved in the meantime must stay.
        if (added) await w.replace(result.state);
        w.setMessage(
          [
            say("{added} records imported; {skipped} duplicates skipped.", { added, skipped }),
            transfers
              ? say("{transfers} transfers were left out: record them between your accounts.", {
                  transfers,
                })
              : "",
            elsewhere
              ? say("{rows} rows of other accounts were left out: choose their account to import them.", {
                  rows: elsewhere,
                })
              : "",
          ]
            .filter(Boolean)
            .join(" "),
        );
        setCSV("");
        setPasting(false);
      });
  return (
    <Body>
      <PageAction label="Export full backup" icon="share" onPress={exportAll} />
      <Columns>
        <Body>
          <Section title="Back up" footer="The file is not locked. Keep it somewhere private.">
            <ListRow
              icon="data"
              title="Everything in one file"
              subtitle="Your records, settings and attachments. Export it now and then, and before a big change."
            />
          </Section>
          <Problem>{problemOf("backup")}</Problem>
          {backup ? (
            <RestoreCheck
              state={w.state}
              backup={backup}
              busy={busy === "restore"}
              problem={problemOf("restore")}
              onRestore={() => restore(backup)}
              onCancel={() => {
                setBackup(null);
                setProblem(null);
              }}
            />
          ) : (
            <Section title="Restore">
              <ListRow
                icon="import"
                title="Choose backup file"
                subtitle={
                  busy === "restore"
                    ? "Reading…"
                    : "You see what changes before anything is replaced."
                }
                chevron
                onPress={() => choose("restore")}
              />
              {problemOf("restore") ? (
                <View style={styles.box}>
                  <Problem>{problemOf("restore")}</Problem>
                </View>
              ) : null}
            </Section>
          )}
        </Body>
        {accounts.length ? (
          <Section
            title="Import CSV"
            footer="The file needs the columns date, type and amount, and can have category, name, note and time. Write dates as YYYY-MM-DD. Rows you already have are skipped, and nothing is saved until every row is checked."
          >
            <View style={styles.box}>
              <Field
                label="Import into account"
                type="select"
                value={account}
                onChange={setAccount}
                options={accounts.map((a) => ({
                  value: a.id,
                  label: `${a.name} · ${a.currency}`,
                }))}
              />
              {csv || pasting ? (
                <>
                  <Field label="CSV data" type="textarea" value={csv} onChange={setCSV} />
                  <Problem>{problemOf("csv")}</Problem>
                  <Button
                    icon="check"
                    busy={busy === "csv"}
                    disabled={!csv}
                    onPress={importRows}
                  >
                    Check and import
                  </Button>
                  <Button
                    secondary
                    disabled={busy === "csv"}
                    onPress={() => {
                      setCSV("");
                      setPasting(false);
                      setProblem(null);
                    }}
                  >
                    Cancel
                  </Button>
                </>
              ) : (
                <>
                  <Problem>{problemOf("csv")}</Problem>
                  <Button
                    secondary
                    icon="import"
                    busy={busy === "csv"}
                    onPress={() => choose("csv")}
                  >
                    Choose CSV file
                  </Button>
                  <Button quiet onPress={() => setPasting(true)}>
                    Paste the text instead
                  </Button>
                </>
              )}
            </View>
          </Section>
        ) : (
          <Section title="Import CSV">
            <ListRow
              icon="accounts"
              title="Add account"
              subtitle="Add an account first. The records go into it."
              chevron
              onPress={() => open("account")}
            />
          </Section>
        )}
      </Columns>
    </Body>
  );
}
/** What a backup would change, kind by kind, before it replaces everything. */
function RestoreCheck({
  state,
  backup: { workspace, exported },
  busy,
  problem,
  onRestore,
  onCancel,
}: {
  state: Workspace;
  backup: Backup;
  busy: boolean;
  problem?: string;
  onRestore: () => void;
  onCancel: () => void;
}) {
  const { colors } = useAppearance();
  const { kinds, gone } = useMemo(() => {
    const kinds = collectionKeys.map((key) => {
      const kept = new Set(workspace[key].map(({ id }) => id));
      return {
        key,
        name: kindNames[key],
        now: state[key].length,
        after: workspace[key].length,
        gone: state[key].filter(({ id }) => !kept.has(id)).length,
      };
    });
    return { kinds, gone: kinds.reduce((sum, kind) => sum + kind.gone, 0) };
  }, [state, workspace]);
  return (
    <Section title="Review backup before replacing records" testID="restore-check">
      <View style={styles.box}>
        {exported ? (
          <Muted>
            {say("Exported on {date}", {
              date: formatDate(exported, { day: "numeric", month: "long", year: "numeric" }),
            })}
          </Muted>
        ) : null}
        <View style={[styles.note, { backgroundColor: gone ? colors.dangerSoft : colors.soft }]}>
          <Icon
            name={gone ? "warning" : "success"}
            size={20}
            color={gone ? colors.danger : colors.tint}
          />
          <Label style={[type.subhead, styles.words, gone > 0 && { color: colors.danger }]}>
            {gone
              ? say(
                  gone === 1
                    ? "One record you have now is not in this backup. Restoring removes it."
                    : "{count} records you have now are not in this backup. Restoring removes them.",
                  { count: gone },
                )
              : "Every record you have now is also in this backup."}
          </Label>
        </View>
        <Muted>How many you have now, and how many after restoring:</Muted>
      </View>
      {[
        ...kinds,
        {
          key: "categories",
          name: "Categories",
          now: categoryPaths(state).length,
          after: categoryPaths(workspace).length,
          gone: 0,
        },
      ].map((kind) => (
        <DetailRow
          key={kind.key}
          label={kind.name}
          value={
            <Label
              style={[
                type.rowAmount,
                (kind.gone > 0 || kind.after < kind.now) && { color: colors.danger },
              ]}
            >
              {say("{now} → {after}", { now: kind.now, after: kind.after })}
            </Label>
          }
        />
      ))}
      <DetailRow
        label="Reporting currency"
        value={say("{now} → {after}", {
          now: state.settings.base,
          after: workspace.settings.base,
        })}
      />
      <View style={styles.box}>
        <Muted>
          Changes made since the backup are lost too. Export a backup first if you may want them.
        </Muted>
        <Problem>{problem}</Problem>
        <Button danger icon="import" busy={busy} onPress={onRestore}>
          Replace workspace with this backup
        </Button>
        <Button secondary disabled={busy} onPress={onCancel}>
          Cancel restore
        </Button>
      </View>
    </Section>
  );
}
const styles = StyleSheet.create({
  box: { padding: space.l, gap: space.s },
  note: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    padding: space.s,
    borderRadius: radius.control + 2,
    borderCurve: "continuous",
  },
  words: { flex: 1, minWidth: 0 },
});
