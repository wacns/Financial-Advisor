// What the person is told about their changes, and which notice stays when another one comes.
import { displayLanguage } from "../locale.ts";
import { asTyped, say } from "../sentences.ts";
import type { Named, Report } from "./sync.ts";

export type Notice = {
  text: string;
  /** A problem stays until the person dismisses it. */
  tone: "good" | "problem";
  action?: { label: string; onPress: () => void };
  /** Set on a problem that goes by itself once everything is saved. */
  passing?: boolean;
  /** Set on one that passes too, but stays readable beside a confirmation or another passing one. */
  needed?: boolean;
};
type Translate = (text: string) => string;

/** What the person calls a change. */
export function changeName({ name, type }: Named, t: Translate): string {
  if (name) return asTyped(name);
  if (type === "undo") return t("Undo");
  if (type === "add") return t("Imported records");
  if (type === "replace") return t("Restored workspace");
  return t("A change");
}
const list = (changes: Named[], t: Translate) =>
  changes.map((change) => changeName(change, t)).join(displayLanguage() === "ar" ? "، " : ", ");
/** A report as a notice. Every text without a value is in the dictionary in appearance.tsx. */
export function reportNotice(report: Report, t: Translate, retry?: () => void): Notice {
  const again = retry && { action: { label: "Try again", onPress: retry } };
  if (report.type === "saved") return { text: t("All your changes are saved."), tone: "good" };
  if (report.type === "refused")
    return {
      text: `${t("Your last changes are not saved:")} ${t(report.problem)}`,
      tone: "problem",
      passing: true,
      ...again,
    };
  if (report.type === "waiting")
    return {
      text: t(
        report.kept
          ? "Not on the server yet. Your changes are kept on this device and sent when there is a connection."
          : "Not on the server yet. Keep the app open: your changes are sent when there is a connection.",
      ),
      tone: "problem",
      passing: true,
      ...again,
    };
  // The copy on this device is open, and the next try brings in the rest.
  if (report.type === "unread")
    return {
      text: say("Unable to load your workspace: {problem}", { problem: t(report.problem) }),
      tone: "problem",
      passing: true,
      ...again,
    };
  if (report.type === "over")
    return {
      text: t(
        report.unsaved
          ? "You were signed out before your last changes were saved. Sign in again to save them."
          : report.problem,
      ),
      tone: "problem",
    };
  if (report.type === "unsure")
    return {
      text: `${t("Not known yet whether this was saved. Wait for a connection before you enter it again:")} ${list(report.changes, t)}`,
      tone: "problem",
      passing: true,
      needed: true,
    };
  if (report.type === "lost")
    return {
      text: `${t("The app closed before this was saved. Enter it again:")} ${list(report.changes, t)}`,
      tone: "problem",
    };
  return {
    text: [
      t("Your workspace changed on another device, so this was not saved:"),
      ...report.changes.map(({ change, problem }) => `${changeName(change, t)} (${t(problem)})`),
    ].join(" "),
    tone: "problem",
  };
}
/** What to say before a sign-out that would lose changes. */
export const unsavedText = (changes: Named[], t: Translate) =>
  `${t("Signing out now loses what is not saved yet:")} ${list(changes, t)}`;

/**
 * The notice to show when another one comes. A problem is never replaced by what comes after it,
 * unless it has passed. `minor` marks a confirmation that gives way to any notice that matters.
 */
export function noticeAfter(now: Notice | null, next: Notice, minor = false): Notice {
  if (!now || now.text === next.text) return next;
  // The way to take a delete back stays, with the news that it is not on the server yet.
  if (next.passing && now.tone === "good" && now.action)
    return { ...next, text: `${now.text}\n${next.text}`, action: now.action };
  if (now.needed && (next.passing || next.tone === "good"))
    return minor
      ? now
      : {
          ...now,
          text: now.text.split("\n").includes(next.text) ? now.text : `${now.text}\n${next.text}`,
          action: next.action ?? now.action,
        };
  if (now.tone === "good" || now.passing) return minor && now.passing ? now : next;
  if (minor) return now;
  const action = next.action ?? now.action,
    told = now.text.split("\n").includes(next.text);
  return {
    text: told ? now.text : `${now.text}\n${next.text}`,
    tone: "problem",
    ...(action && { action }),
  };
}
/** The notice to show when everything is saved after all. */
export function noticeWhenSaved(now: Notice | null, saved: Notice): Notice {
  return !now || now.passing || (now.tone === "good" && !now.action) ? saved : now;
}
