import { backupProblem } from "../domain/file-size.ts";
import { backupText } from "../domain/imports.ts";
import { exportFile } from "../platform/runtime";
import type { Workspace } from "../domain/types.ts";
/** Saves everything in one file, unless the file could not be restored later. */
export async function exportBackup(state: Workspace): Promise<void> {
  const text = backupText(state),
    problem = backupProblem(text);
  if (problem) throw Error(problem);
  await exportFile(text, "application/json", "financial-advisor-full-backup.json");
}
