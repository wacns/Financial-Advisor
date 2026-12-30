// One change someone made, kept so that it gives the same result whenever it is applied again: on
// what another device saved meanwhile, or after a restart.
import { validateCycleBudgets } from "../domain/cycles.ts";
import { saveTransaction } from "../domain/ledger.ts";
import { clone, collectionKeys, normalizeWorkspace, validateWorkspace } from "../domain/model.ts";
import { validateProjects } from "../domain/projects.ts";
import type { CollectionKey, Transaction, Workspace } from "../domain/types.ts";
import { undoDelete } from "../domain/undo.ts";
import { field } from "../guards.ts";
import { requireBahrainWorkspace, toFils } from "../locale.ts";
import { applyEntry, togglePlan } from "./workspace.ts";
import type { EntryInput } from "./workspace.ts";

export type Step =
  | {
      type: "entry";
      kind: string;
      data: EntryInput;
      /** Fields given as undefined, which JSON leaves out but which clear what a record had. */
      cleared: string[];
      target: string | null;
      /** For a change that turns something over: how it must end. */
      wanted?: boolean;
      /** For a corrected balance: the fils it moved by. */
      moved?: number;
    }
  | { type: "plan"; kind: string; target: string | null; wanted: boolean }
  /** Takes a delete back: what it changed, as that was around it. */
  | { type: "undo"; name: string; before: Part; after: Part }
  /** Records from a file, added to what is there. */
  | { type: "add"; transactions: Transaction[] }
  /** A backup or the sample data, in place of everything. */
  | { type: "replace"; workspace: Workspace };
/** The records and settings of a workspace that a delete changed. */
type Part = Record<string, unknown>;
export type Change = {
  /** Written into the saved workspace with the change, so it is never applied twice. */
  id: string;
  at: string;
  /** What the person knows it by; empty when it has no name. */
  name: string;
  step: Step;
  /** The ids it generated, in order. */
  ids: string[];
  /** What it filled in by itself, such as today's date, by the id of the new record. */
  made: Record<string, Record<string, unknown>>;
  /** The last fresh start that the workspace had when it was made. */
  since?: string;
};
/** Where new ids and the time come from. */
export type Source = { uuid: () => string; now: () => number };

/** Whether two values hold the same data. The database does not keep the order of keys. */
export function sameData(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || !a || !b) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a) && Array.isArray(b))
    return a.length === b.length && a.every((item, i) => sameData(item, b[i]));
  // JSON leaves out a field that is undefined.
  const used = (value: object) => Object.keys(value).filter((key) => field(value, key) !== undefined),
    keys = used(a);
  return keys.length === used(b).length && keys.every((key) => sameData(field(a, key), field(b, key)));
}
/** Every id in a workspace, those inside projects, budgets and plans included. */
export function idsIn(value: unknown, found = new Set<string>()): Set<string> {
  if (Array.isArray(value)) for (const item of value) idsIn(item, found);
  else if (typeof value === "object" && value) {
    const id = field(value, "id");
    if (typeof id === "string") found.add(id);
    for (const item of Object.values(value)) if (typeof item === "object") idsIn(item, found);
  }
  return found;
}
/** Everything a workspace must pass before it is shown or saved. */
export function check(next: Workspace): Workspace {
  requireBahrainWorkspace(next);
  validateWorkspace(next);
  validateCycleBudgets(next);
  validateProjects(next);
  return next;
}

/** How something that can be turned over stands now. */
function standing(state: Workspace, kind: string, target: string | null, data?: EntryInput) {
  const found =
    kind === "pinTransaction"
      ? [state.transactions.find((t) => t.id === target), "pinned"]
      : kind === "projectComplete"
        ? [
            state.projects
              .find((p) => p.id === data?.projectId)
              ?.milestones.find((m) => m.id === target),
            "complete",
          ]
        : kind === "pause"
          ? [state.recurring.find((r) => r.id === target), "paused"]
          : kind === "archive"
            ? [state.projects.find((p) => p.id === target), "archived"]
            : [undefined, ""];
  // A record that is missing has no standing; the command says so itself.
  return found[0] ? !!field(found[0], String(found[1])) : undefined;
}
// Balances are counted from these, so they always come from the command itself.
const counted = [
  "id",
  "type",
  "amount",
  "received",
  "principal",
  "balance",
  "accountId",
  "toAccountId",
];
/** The fields a command filled in by itself on the records it created. */
function filledIn(before: Workspace, after: Workspace, data: EntryInput): Change["made"] {
  const made: Change["made"] = {};
  for (const key of collectionKeys) {
    const had = new Set<string>(before[key].map((row) => row.id));
    for (const row of after[key]) {
      if (had.has(row.id)) continue;
      const fields: [string, unknown][] = Object.entries(row);
      made[row.id] = clone(
        Object.fromEntries(
          fields.filter(([name, value]) => !counted.includes(name) && !sameData(value, field(data, name))),
        ),
      );
    }
  }
  return made;
}
/** Puts back what the first time filled in: names in the language of then, dates, currencies. */
function settle(next: Workspace, { step, ids, made, at }: Change): Workspace {
  for (const key of collectionKeys)
    for (const row of next[key]) if (Object.hasOwn(made, row.id)) Object.assign(row, clone(made[row.id]));
  if (step.type !== "entry") return next;
  if (step.kind === "projectDocument")
    for (const project of next.projects)
      for (const file of project.documents) if (ids.includes(file.id)) file.createdAt = at;
  if (step.kind === "refreshRates")
    for (const quote of next.settings.rateHistory ?? []) if (quote.asOf === step.data.asOf) quote.savedAt = at;
  return next;
}
const correctsBalance = (kind: string) => kind === "editAccount" || kind === "reconcile";
const balanceOf = (state: Workspace, id: string | null) =>
  toFils(state.accounts.find((a) => a.id === id)?.balance ?? 0);
const isBlank = (value: unknown) => value == null || value === "";

const whole = (part: Part) => normalizeWorkspace({ currency: "BHD", ...part });
function take(state: Workspace, step: Step, uuid: () => string): Workspace {
  if (step.type === "replace") {
    const next = normalizeWorkspace(step.workspace);
    // A backup can hold the list of changes that were in it, which are not part of this one.
    Reflect.deleteProperty(next, "savedChanges");
    return next;
  }
  if (step.type === "add") {
    const next = normalizeWorkspace(state);
    // The newest is first in the list, and each one saved goes to the top of it.
    for (const t of [...step.transactions].reverse()) saveTransaction(next, clone(t), t.id, uuid);
    return next;
  }
  if (step.type === "undo") {
    const next = undoDelete(whole(step.before), whole(step.after), state);
    if (!next) throw Error("This could not be undone because the records have changed since.");
    return next;
  }
  if (step.type === "plan")
    return standing(state, step.kind, step.target) === step.wanted
      ? state
      : togglePlan(state, step.kind, step.target);
  const { kind, target, wanted, moved, cleared } = step;
  if (wanted !== undefined && standing(state, kind, target, step.data) === wanted) return state;
  const data: EntryInput = {
    ...Object.fromEntries(cleared.map((name) => [name, undefined])),
    ...clone(step.data),
  };
  // A correction moves the balance by as much as it did, so records that came from another device
  // since then still count.
  if (moved !== undefined) data.balance = (balanceOf(state, target) + moved) / 1000;
  return applyEntry(state, kind, data, target, uuid);
}
const freshStartTook = "A fresh start removed this transaction.";
/** Whether a step changes a transaction that is not there. */
const missesTransaction = (state: Workspace, step: Step) =>
  step.type === "entry" &&
  ["editTransaction", "deleteTransaction", "pinTransaction"].includes(step.kind) &&
  !!step.target &&
  !state.transactions.some(({ id }) => id === step.target);
/**
 * Whether a fresh start, on another device, took the transaction that a change is about. The
 * balance kept what it had moved, so making it again would count that twice.
 */
function overtaken(state: Workspace, { step, since }: Pick<Change, "step" | "since">): boolean {
  const { freshStart } = state.settings;
  if (!freshStart || freshStart.id === since) return false;
  if (step.type !== "undo") return missesTransaction(state, step);
  const left = idsIn(step.after.transactions),
    here = idsIn(state.transactions);
  return [...idsIn(step.before.transactions)].some((id) => !left.has(id) && !here.has(id));
}
/** Applies a change for the second time or later. The result is the same as the first time. */
export function applyAgain(state: Workspace, change: Change, uuid: () => string): Workspace {
  if (overtaken(state, change)) throw Error(freshStartTook);
  let used = 0;
  // A newer workspace can need one more id than before; it is then kept as well.
  const next = take(state, change.step, () => (change.ids[used++] ??= uuid()));
  return next === state ? state : settle(next, change);
}
/** Whether a delete has nothing left to do, because the record is gone already, or its undo. */
export function alreadyDone(state: Workspace, { step, since }: Pick<Change, "step" | "since">): boolean {
  if (overtaken(state, { step, since })) return false;
  if (step.type === "undo") {
    const left = idsIn(step.after),
      gone = [...idsIn(step.before)].filter((id) => !left.has(id)),
      here = idsIn(state);
    return gone.length > 0 && gone.every((id) => here.has(id));
  }
  if (step.type !== "entry") return false;
  const { kind, target, data } = step;
  if (kind === "deleteCategory") return (state.settings.hiddenCategories ?? []).includes(String(target));
  if (!kind.startsWith("delete") && kind !== "projectDeleteItem") return false;
  return !idsIn(state).has(String(target || data.projectId));
}

/** The step an entry form or a button submits. */
export const entryStep = (kind: string, data: EntryInput, id?: string | null): Step => ({
  type: "entry",
  kind,
  data: clone(data),
  cleared: Object.keys(data).filter((name) => field(data, name) === undefined),
  target: id ?? null,
});
/** The step that turns a schedule or a project over from how it stands now. */
export const planStep = (state: Workspace, kind: string, id?: string | null): Step => ({
  type: "plan",
  kind: kind === "pause" ? kind : "archive",
  target: id ?? null,
  wanted: !standing(state, kind === "pause" ? kind : "archive", id ?? null),
});
type CollectionRow = { id: string };
/** By what undoDelete tells whether something saved since then took the place of a record. */
const claimed = [
  "name",
  "category",
  "period",
  "loanInstallment",
  "toAccountId",
  "captureFingerprint",
  "recurringId",
  "debtId",
  "scheduledFor",
];
/** The one of those that most records of a list do not share. */
const ties: { [key in CollectionKey]?: string } = {
  transactions: "scheduledFor",
  payees: "name",
  tags: "name",
  budgets: "category",
  recurring: "toAccountId",
};
/** The rows of a list that a delete changed, with only what shows the place of each. */
function rowsAround(
  key: CollectionKey,
  before: CollectionRow[],
  after: CollectionRow[],
): [CollectionRow[], CollectionRow[]] {
  // Nothing is left beside them.
  if (!after.length) return [before, after];
  const tie = (row: CollectionRow) => String(field(row, ties[key] ?? "") ?? "").toLowerCase(),
    was = new Map(before.map((row) => [row.id, row])),
    left = new Map(after.map((row) => [row.id, row])),
    beside = new Set<string>();
  before.forEach((row, i) => {
    if (left.has(row.id)) return;
    // One loan installment is two records, for example, and neither took the other's place.
    if (tie(row)) for (const other of after) if (tie(other) === tie(row)) beside.add(other.id);
    // More than one, as another device can have deleted the nearest.
    for (const near of before.slice(0, i).filter(({ id }) => left.has(id)).slice(-3)) beside.add(near.id);
    for (const near of before.slice(i + 1).filter(({ id }) => left.has(id)).slice(0, 2)) beside.add(near.id);
  });
  const outline = (row: CollectionRow) =>
      Object.assign({ id: row.id }, Object.fromEntries(claimed.map((name) => [name, field(row, name)]))),
    rows = (list: CollectionRow[]) =>
      list.flatMap((row) =>
        !sameData(was.get(row.id), left.get(row.id)) ? [row] : beside.has(row.id) ? [outline(row)] : [],
      );
  return [rows(before), rows(after)];
}
/** The step that takes back a delete that was just made, given the workspace around it. */
export function undoStep({ name }: Change, before: Workspace, after: Workspace): Step {
  const settings = Object.keys({ ...before.settings, ...after.settings }).filter(
      (key) => !sameData(field(before.settings, key), field(after.settings, key)),
    ),
    pick = (state: Workspace) => Object.fromEntries(settings.map((key) => [key, field(state.settings, key)])),
    was: Part = { settings: pick(before) },
    left: Part = { settings: pick(after) };
  for (const key of collectionKeys)
    if (!sameData(before[key], after[key])) [was[key], left[key]] = rowsAround(key, before[key], after[key]);
  return { type: "undo", name, before: clone(was), after: clone(left) };
}
/**
 * The step for a whole workspace. A file import also arrives as one: when all it does is add
 * records to what is on screen, only those records are kept, so it cannot undo another device's.
 */
export function wholeStep(state: Workspace, whole: Workspace): Step {
  const had = new Set(state.transactions.map((t) => t.id)),
    transactions = whole.transactions.filter((t) => !had.has(t.id)),
    step: Step = { type: "add", transactions: clone(transactions) };
  if (!transactions.length || transactions.length + had.size !== whole.transactions.length)
    return { type: "replace", workspace: whole };
  try {
    const added = take(state, step, () => {
      throw Error("Every imported record has its id.");
    });
    if (sameData(added, whole)) return step;
  } catch {
    // It is more than records added to this workspace.
  }
  return { type: "replace", workspace: whole };
}

/** The name of the record a change is about, with the amount as typed. */
function nameOf(state: Workspace, step: Step): string {
  if (step.type === "undo") return step.name;
  if (step.type === "add" || step.type === "replace") return "";
  const data = step.type === "entry" ? step.data : {},
    named = (value: unknown): string | undefined => {
      if (Array.isArray(value)) {
        for (const item of value) {
          const name = named(item);
          if (name) return name;
        }
        return undefined;
      }
      if (typeof value !== "object" || !value) return undefined;
      const name = field(value, "name");
      return field(value, "id") === step.target && typeof name === "string"
        ? name
        : named(Object.values(value).filter((item) => typeof item === "object"));
    };
  const typed = typeof data.name === "string" ? data.name.trim() : "",
    name = typed || (step.target && named(state)) || "";
  return name && !isBlank(data.amount) ? `${name} · ${String(data.amount)}` : name;
}
/** Applies a step for the first time. Throws the problem when it cannot be done. */
export function firstTime(state: Workspace, step: Step, { uuid, now }: Source): { change: Change; next: Workspace } {
  const { freshStart } = state.settings;
  // A form can still be open for one that went.
  if (freshStart && missesTransaction(state, step)) throw Error(freshStartTook);
  const change: Change = {
    id: uuid(),
    at: new Date(now()).toISOString(),
    name: nameOf(state, step),
    step,
    ids: [],
    made: {},
    ...(freshStart && { since: freshStart.id }),
  };
  const next = take(state, step, () => {
    const id = uuid();
    change.ids.push(id);
    return id;
  });
  if (step.type === "add") change.ids = step.transactions.map((t) => t.id);
  if (step.type === "entry") {
    const { kind, target, data } = step;
    step.wanted = standing(next, kind, target, data);
    if (correctsBalance(kind) && data.balance !== undefined)
      step.moved = toFils(data.balance) - balanceOf(state, target);
    // What the person saw stays, though the rates or the language can be others by the next time.
    const entry = next.transactions.find((t) => t.id === target || change.ids.includes(t.id)),
      settled = Array.isArray(data.typed) ? [...data.typed] : [];
    if (entry?.type === "transfer" && entry.received !== undefined) {
      data.received = entry.received;
      settled.push("received");
    }
    if (entry && kind === "editTransaction") {
      data.name = entry.name;
      if (entry.rewardPoints !== undefined) {
        data.rewardPoints = entry.rewardPoints;
        settled.push("rewardPoints");
      }
    }
    if (settled.length) data.typed = settled;
    if (kind === "project" && isBlank(data.startDate))
      data.startDate = next.projects.find((p) => p.id === target)?.startDate;
    change.made = filledIn(state, next, data);
  }
  return { change, next: settle(next, change) };
}
