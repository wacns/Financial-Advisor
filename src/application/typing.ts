/** A text field while someone types in it, and the form around it that answers a moment later. */
export type Typing = {
  /** The text in the field. */
  shown: string;
  /** What the form last said it is. */
  value: string;
  /** What was typed here and not heard back yet, the oldest first. */
  sent: readonly string[];
};
export const startTyping = (value: string): Typing => ({ shown: value, value, sent: [] });
/** Shown in the same step as the key, as an older text in between would move the cursor. */
export const typed = (now: Typing, text: string): Typing =>
  text === now.shown ? now : { ...now, shown: text, sent: [...now.sent, text] };
/**
 * What the form says by now. An answer to something typed here is old news. Anything else, such as an
 * amount that follows another field, is shown.
 */
export function heard(now: Typing, value: string): Typing {
  if (value === now.shown) return now.value === value && !now.sent.length ? now : startTyping(value);
  if (value === now.value) return now;
  const at = now.sent.indexOf(value);
  return at < 0 ? startTyping(value) : { ...now, value, sent: now.sent.slice(at + 1) };
}
