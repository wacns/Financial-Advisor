// Unfinished entry forms, kept on this device so they can be restored later. Drafts are never
// part of the workspace: they are not synced, backed up or counted in any balance.
import { field } from "../guards.ts";
import { bahrainDate } from "../locale.ts";
import type { Preferences } from "../notifications.ts";

/** Drafts older than this are deleted instead of offered. */
export const DRAFT_DAYS = 7;
/** Only the newest drafts are kept, so device storage stays small. */
export const DRAFT_LIMIT = 10;
const lifetime = DRAFT_DAYS * 86400000;

type Values = Record<string, unknown>;
/** The parts of an entry form that drafts depend on. */
export type DraftForm = {
  kind: string;
  id?: string | null;
  fields: readonly {
    name: string;
    type: string;
    options?: readonly (string | { value: string })[];
  }[];
  values: Values;
};
export type Draft = {
  kind: string;
  id: string;
  /** When the draft was last saved, in milliseconds. */
  savedAt: number;
  /** What the form contained when it was opened. */
  base: Record<string, string>;
  /** What the person had entered. */
  values: Record<string, string>;
};

const isAttachment = (type: string) => ["image", "file"].includes(type);
const isSecret = (name: string, type = "") =>
  type === "password" ||
  /password|passcode|secret|token|api_?key|cvv/i.test(name);
const text = (value: unknown) => String(value ?? "");

/** The form's current field values that a draft may hold: no attachments and no secrets. */
export function draftValues(form: DraftForm, values: Values) {
  return Object.fromEntries(
    form.fields
      .filter((f) => !isAttachment(f.type) && !isSecret(f.name, f.type))
      .map((f) => [f.name, text(values[f.name])]),
  );
}
const differs = (form: DraftForm, values: Values, names: string[]) =>
  names.some((name) => text(values[name]) !== text(form.values[name]));
export const draftChanged = (form: DraftForm, values: Values) =>
  differs(form, values, Object.keys(draftValues(form, values)));
export const attachmentChanged = (form: DraftForm, values: Values) =>
  differs(
    form,
    values,
    form.fields.filter((f) => isAttachment(f.type)).map((f) => f.name),
  );

// Includes values without a visible field, such as the project or due date an entry belongs to.
function openingValues(form: DraftForm): Record<string, string> {
  const types = new Map(form.fields.map((f) => [f.name, f.type]));
  return Object.fromEntries(
    Object.entries(form.values)
      .filter(
        ([name, value]) =>
          !isAttachment(types.get(name) || "") &&
          !isSecret(name, types.get(name)) &&
          ["string", "number", "boolean"].includes(typeof value) &&
          !text(value).startsWith("data:"),
      )
      .map(([name, value]) => [name, text(value)]),
  );
}
/**
 * Whether a draft was started from this same form. A form that opens with other values (another
 * template, or a record changed since) does not match, so a draft cannot undo a newer change.
 * Fields that default to today still match on a later day.
 */
export function draftMatches(draft: Draft, form: DraftForm, now: number) {
  if (draft.kind !== form.kind || draft.id !== (form.id || "")) return false;
  const opening = openingValues(form),
    then = bahrainDate(new Date(draft.savedAt)),
    today = bahrainDate(new Date(now)),
    names = new Set([...Object.keys(draft.base), ...Object.keys(opening)]);
  return [...names].every(
    (name) =>
      draft.base[name] === opening[name] ||
      (draft.base[name] === then && opening[name] === today),
  );
}
/** The draft's values that still fit the form; a choice that no longer exists is left out. */
export function restoredValues(draft: Draft, form: DraftForm) {
  return Object.fromEntries(
    form.fields.flatMap((f) => {
      const value = draft.values[f.name];
      const missing =
        f.type === "select" &&
        !f.options?.some((o) => (typeof o === "string" ? o : o.value) === value);
      return value === undefined || missing ? [] : [[f.name, value]];
    }),
  );
}

function strings(value: unknown): Record<string, string> | null {
  if (typeof value !== "object" || value === null) return null;
  return Object.fromEntries(
    Object.entries(value).map(([name, entry]) => [name, text(entry)]),
  );
}
function parseDrafts(raw: string | null | undefined): Draft[] {
  let stored: unknown;
  try {
    stored = JSON.parse(raw || "[]");
  } catch {
    return [];
  }
  if (!Array.isArray(stored)) return [];
  return stored.flatMap((row: unknown) => {
    const kind = field(row, "kind"),
      id = field(row, "id"),
      savedAt = field(row, "savedAt"),
      base = strings(field(row, "base")),
      values = strings(field(row, "values"));
    return typeof kind === "string" &&
      typeof id === "string" &&
      typeof savedAt === "number" &&
      Number.isFinite(savedAt) &&
      base &&
      values
      ? [{ kind, id, savedAt, base, values }]
      : [];
  });
}

export type DraftStore = ReturnType<typeof createDraftStore>;
/**
 * Stores drafts for each scope (a user ID, or "demo") under its own key.
 * `onByDefault` is true only where device storage is encrypted; elsewhere the person opts in.
 */
export function createDraftStore(
  storage: Preferences,
  onByDefault: boolean,
  now: () => number = Date.now,
) {
  const draftsKey = (scope: string) => `financial-advisor-drafts-v1:${scope}`,
    choiceKey = (scope: string) => `financial-advisor-keep-drafts:${scope}`;
  // Each change reads and rewrites the whole list, so changes run one at a time.
  let last: Promise<unknown> = Promise.resolve();
  function inOrder<T>(task: () => Promise<T>): Promise<T> {
    const result = last.then(task);
    last = result.catch(() => {});
    return result;
  }
  async function isOn(scope: string) {
    const choice = await storage.get(choiceKey(scope));
    return choice ? choice === "yes" : onByDefault;
  }
  async function read(scope: string) {
    const raw = await storage.get(draftsKey(scope)),
      all = parseDrafts(raw),
      // A date far in the future means the device clock changed; treat it as expired too.
      current = all.filter((d) => Math.abs(now() - d.savedAt) < lifetime);
    if (raw && (current.length !== all.length || !all.length))
      await write(scope, current);
    return current;
  }
  async function write(scope: string, drafts: Draft[]) {
    if (drafts.length)
      await storage.set(draftsKey(scope), JSON.stringify(drafts));
    else await storage.remove(draftsKey(scope));
  }
  return {
    enabled: (scope: string) => inOrder(() => isOn(scope)),
    /** Turning drafts off also deletes the ones already saved. */
    setEnabled: (scope: string, on: boolean) =>
      inOrder(async () => {
        await storage.set(choiceKey(scope), on ? "yes" : "no");
        if (!on) await storage.remove(draftsKey(scope));
      }),
    count: (scope: string) => inOrder(async () => (await read(scope)).length),
    find: (scope: string, form: DraftForm) =>
      inOrder(async () =>
        (await isOn(scope))
          ? ((await read(scope)).find((d) => draftMatches(d, form, now())) ??
            null)
          : null,
      ),
    /** Returns when the draft was saved, or null when drafts are off. */
    save: (scope: string, form: DraftForm, values: Values) =>
      inOrder(async () => {
        if (!(await isOn(scope))) return null;
        const savedAt = now(),
          others = (await read(scope)).filter(
            (d) => !draftMatches(d, form, savedAt),
          );
        await write(
          scope,
          [
            {
              kind: form.kind,
              id: form.id || "",
              savedAt,
              base: openingValues(form),
              values: draftValues(form, values),
            },
            ...others,
          ].slice(0, DRAFT_LIMIT),
        );
        return savedAt;
      }),
    remove: (scope: string, form: DraftForm) =>
      inOrder(async () => {
        const all = await read(scope),
          others = all.filter((d) => !draftMatches(d, form, now()));
        if (others.length !== all.length) await write(scope, others);
      }),
    clear: (scope: string) =>
      inOrder(async () => {
        await storage.remove(draftsKey(scope));
      }),
  };
}
