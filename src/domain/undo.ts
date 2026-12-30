// Takes a delete back without touching anything that was saved after it.
import { field } from "../guards.ts";
import { toFils } from "../locale.ts";
import { validateCycleBudgets } from "./cycles.ts";
import { collectionKeys, normalizeWorkspace, validateWorkspace } from "./model.ts";
import { validateProjects } from "./projects.ts";
import type { CollectionKey, Workspace } from "./types.ts";

const isObject = (value: unknown): value is object =>
  typeof value === "object" && value !== null;
/** Whether two values hold the same data. A form saves an empty field where there was none. */
function same(a: unknown, b: unknown): boolean {
  if (!isObject(a) || !isObject(b)) return (a ?? "") === (b ?? "");
  if (Array.isArray(a) && Array.isArray(b) && a.length !== b.length) return false;
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].every((key) =>
    same(field(a, key), field(b, key)),
  );
}
const conflict = (): never => {
  throw Error("Something that was deleted has changed since.");
};
/** What tells the items of a list apart: an id, the path of a category style, or the text itself. */
const keyOf = (item: unknown): unknown =>
  isObject(item)
    ? (field(item, "id") ?? field(item, "path") ?? field(item, "index"))
    : item;
const byKey = (list: readonly unknown[]) =>
  new Map(list.map((item) => [keyOf(item), item]));

/** A record as it is now, with the fields that the delete changed as they were before. */
function restoredRecord(
  before: object,
  after: object,
  now: unknown,
): Record<string, unknown> {
  if (!isObject(now)) return conflict();
  const result: Record<string, unknown> = { ...now };
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
    const was = field(before, key),
      left = field(after, key),
      is = field(now, key);
    if (same(was, left)) {
      // Empty can mean something else than not there: "no category of income" is one of those.
      if (is === left) result[key] = was;
      if (result[key] === undefined) delete result[key];
      continue;
    }
    if (key === "balance") {
      // The same number means another amount in another currency.
      if (!same(field(now, "currency"), field(after, "currency"))) conflict();
      // Other entries can move a balance, so it moves back by what the delete moved it.
      result[key] = (toFils(is) + toFils(was) - toFils(left)) / 1000;
    } else if (same(is, left)) result[key] = was;
    else if (Array.isArray(was) && Array.isArray(left) && Array.isArray(is))
      result[key] = restoredList(was, left, is);
    else conflict();
    if (result[key] === undefined) delete result[key];
  }
  return result;
}
/** A list as it is now, with the items that the delete took out or changed as they were before. */
function restoredList(
  before: readonly unknown[],
  after: readonly unknown[],
  now: readonly unknown[],
): unknown[] {
  const was = byKey(before),
    left = byKey(after),
    is = byKey(now);
  if (!left.size) {
    // All of them went, which can be thousands. What is there now came later.
    if (before.some((item) => is.has(keyOf(item)))) conflict();
    return [...now, ...before];
  }
  let result = [...now];
  for (const [key, item] of left) {
    const old = was.get(key);
    if (same(old, item)) continue;
    if (!is.has(key)) conflict();
    result =
      isObject(old) && isObject(item)
        ? result.map((row) =>
            keyOf(row) === key ? restoredRecord(old, item, row) : row,
          )
        : result.filter((row) => keyOf(row) !== key);
  }
  before.forEach((item, index) => {
    const key = keyOf(item);
    if (left.has(key)) return;
    if (is.has(key)) conflict();
    // Back to its place: after the item it followed, or else before the one that followed it.
    const place = new Map(result.map((row, i) => [keyOf(row), i])),
      previous = before
        .slice(0, index)
        .reverse()
        .find((row) => place.has(keyOf(row))),
      next = before.slice(index + 1).find((row) => place.has(keyOf(row)));
    result.splice(
      previous !== undefined
        ? (place.get(keyOf(previous)) ?? 0) + 1
        : next !== undefined
          ? (place.get(keyOf(next)) ?? 0)
          : result.length,
      0,
      item,
    );
  });
  return result;
}
/** What only one record may have. The commands check it for a new record, and validation does not. */
function claims(collection: CollectionKey, row: unknown): string[] {
  const text = (name: string) => String(field(row, name) ?? "").toLowerCase(),
    all = (...names: string[]) =>
      names.every(text) ? [names.map(text).join("|")] : [];
  switch (collection) {
    case "payees":
    case "tags":
      return all("name");
    case "budgets":
      return [`${text("category")}|${text("period") || "monthly"}`];
    case "recurring":
      return field(row, "loanInstallment") === true ? all("toAccountId") : [];
    case "transactions":
      return [
        ...all("captureFingerprint"),
        ...all("recurringId", "scheduledFor"),
        ...all("debtId", "scheduledFor"),
      ];
    default:
      return [];
  }
}
/** Refuses a list where something saved since then took what a restored record had. */
function checkClaims(
  collection: CollectionKey,
  before: readonly unknown[],
  after: readonly unknown[],
  result: readonly unknown[],
): void {
  const left = byKey(after),
    was = byKey(before),
    taken = new Set(
      before
        .filter((row) => !left.has(keyOf(row)))
        .flatMap((row) => claims(collection, row)),
    );
  for (const row of taken.size ? result : []) {
    const had = claims(collection, was.get(keyOf(row)));
    if (claims(collection, row).some((claim) => taken.has(claim) && !had.includes(claim)))
      conflict();
  }
}
/**
 * The workspace as it is `now`, with what a delete took away back in place: the record itself, the
 * balances it moved, and its links to plans, projects and settings. `before` and `after` are the
 * workspace around the delete. Everything saved since then stays. When the two cannot be combined,
 * for example because the payment was recorded again, the answer is null and nothing changes.
 */
export function undoDelete(
  before: Workspace,
  after: Workspace,
  now: Workspace,
): Workspace | null {
  const was = normalizeWorkspace(before),
    left = normalizeWorkspace(after),
    is = normalizeWorkspace(now);
  try {
    const next: Record<string, unknown> = {
      ...is,
      settings: restoredRecord(was.settings, left.settings, is.settings),
    };
    for (const key of collectionKeys) {
      if (same(was[key], left[key])) continue;
      const rows = same(is[key], left[key])
        ? was[key]
        : restoredList(was[key], left[key], is[key]);
      checkClaims(key, was[key], left[key], rows);
      next[key] = rows;
    }
    return validateProjects(
      validateCycleBudgets(validateWorkspace(normalizeWorkspace(next))),
    );
  } catch {
    return null;
  }
}
