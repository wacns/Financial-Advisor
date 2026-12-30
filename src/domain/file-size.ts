/** A backup holds every receipt and document, each of up to 1 MB. Other files are one of them. */
const largest = { backup: 64_000_000, other: 16_000_000 };
const isBackup = (name: string) => /\.json$/i.test(name);
/** Refuses a chosen file that is too large to be read. Says whether it can only be a backup. */
export function checkFile(name: string, size: number): { backup: boolean } {
  const backup = isBackup(name);
  if (size > (backup ? largest.backup : largest.other))
    throw Error(
      backup ? "Backup must be smaller than 64 MB." : "File must be smaller than 16 MB.",
    );
  return { backup };
}
/** What stops a backup from being restored later, if anything does. */
export const backupProblem = (text: string): string =>
  // A letter takes up to three bytes, and only the bytes count when the file is chosen again.
  text.length * 3 > largest.backup && new TextEncoder().encode(text).length > largest.backup
    ? "This backup would be larger than 64 MB and could not be restored. Remove some receipts or documents first."
    : "";
