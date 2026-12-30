import { createDraftStore } from "../domain/drafts.ts";
import * as runtime from "../platform/runtime";
/** Native preferences are encrypted. Browser and desktop storage is not, so drafts are opt-in there. */
export const entryDrafts = createDraftStore(runtime.preferences, runtime.native);
/** Whose drafts a workspace uses; undefined until a user is verified. */
export const draftScope = (w: {
  demo: boolean;
  user: { id: string } | null;
}): string | undefined => (w.demo ? "demo" : w.user?.id);
