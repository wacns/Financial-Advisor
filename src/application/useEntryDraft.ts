import { useCallback, useEffect, useRef, useState } from "react";
import {
  attachmentChanged,
  draftChanged,
  restoredValues,
} from "../domain/drafts.ts";
import type { Draft } from "../domain/drafts.ts";
import { subscribeLeave } from "../platform/leave";
import { entryDrafts } from "./entryDrafts.ts";
import type { FormSpec } from "./enhancementForms.ts";
const SAVE_DELAY = 600;
type Status = "idle" | "off" | "saving" | "saved" | "failed";
/** Keeps an open entry form's draft up to date. Without a scope the form has no drafts. */
export function useEntryDraft(
  form: FormSpec,
  values: Record<string, unknown>,
  scope: string | undefined,
) {
  const [offer, setOffer] = useState<Draft | null>(null),
    [checking, setChecking] = useState(!!scope),
    [on, setOn] = useState(false),
    [status, setStatus] = useState<Status>("idle"),
    [savedAt, setSavedAt] = useState(0);
  // The write that has not happened yet, so closing or leaving can do it at once.
  const pending = useRef<(() => Promise<boolean>) | null>(null),
    stored = useRef(false),
    finished = useRef(false),
    unsafe = useRef(false);
  const changed = draftChanged(form, values),
    attachment = attachmentChanged(form, values);
  useEffect(() => {
    if (!scope) return;
    let active = true;
    // If the device cannot read drafts, the form still opens; saving a draft then reports it.
    Promise.all([entryDrafts.enabled(scope), entryDrafts.find(scope, form)])
      .then(([enabled, draft]) => {
        if (!active) return;
        setOn(enabled);
        setOffer(draft);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setChecking(false);
      });
    return () => {
      active = false;
    };
  }, [scope, form]);
  const flush = useCallback(async () => {
    const write = pending.current;
    pending.current = null;
    return write ? write() : true;
  }, []);
  useEffect(() => {
    if (!scope || checking || offer || finished.current) return;
    if (!on) {
      setStatus(changed ? "off" : "idle");
      return;
    }
    if (!changed && !stored.current) {
      pending.current = null;
      setStatus("idle");
      return;
    }
    setStatus(changed ? "saving" : "idle");
    pending.current = async () => {
      try {
        if (changed) {
          stored.current = true;
          const time = await entryDrafts.save(scope, form, values);
          if (time === null) {
            setOn(false);
            return false;
          }
          setSavedAt(time);
          // A newer change may already be waiting; it reports its own result.
          if (!pending.current) setStatus("saved");
        } else {
          await entryDrafts.remove(scope, form);
          stored.current = false;
        }
        return true;
      } catch {
        setStatus("failed");
        return false;
      }
    };
    const timer = setTimeout(() => void flush(), SAVE_DELAY);
    return () => clearTimeout(timer);
  }, [scope, form, values, changed, checking, offer, on, flush]);
  useEffect(() => {
    unsafe.current = attachment || (changed && (!on || status === "failed"));
  }, [attachment, changed, on, status]);
  useEffect(() => {
    const stop = subscribeLeave(
      () => void flush(),
      () => unsafe.current,
    );
    return () => {
      stop();
      // Moving to another page closes the form without a button press.
      void flush();
    };
  }, [flush]);
  /** Deletes this form's draft and stops saving it. */
  const finish = useCallback(async () => {
    finished.current = true;
    pending.current = null;
    try {
      if (scope) await entryDrafts.remove(scope, form);
    } catch (error) {
      finished.current = false;
      throw error;
    }
  }, [scope, form]);
  return {
    checking,
    offer,
    status,
    savedAt,
    attachment,
    /** True when closing the form keeps what was entered. */
    keeps: on && changed && status !== "failed",
    flush,
    finish,
    restore() {
      if (!offer) return {};
      stored.current = true;
      setOffer(null);
      return restoredValues(offer, form);
    },
    async discardOffer() {
      if (scope) await entryDrafts.remove(scope, form);
      setOffer(null);
    },
  };
}
