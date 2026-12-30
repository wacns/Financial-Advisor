import { useState } from "react";
/** One place of a number on its way from one digit to another; without `from` it stays as it is. */
export type Place = { key: number; from?: string; to: string };
export type Roll = { id: number; places: Place[]; up: boolean };
const plain = /^[A-Z0-9 \u00a0.,+−-]+$/,
  size = (text: string) => Number(text.replace(/[^0-9]/g, "")) * (/[−-]/.test(text) ? -1 : 1);
/**
 * The places of both numbers, compared from the right so that thousands stay with thousands. Null
 * for a text that cannot be taken apart, such as one in Arabic, whose order is not left to right.
 */
export function placesOf(from: string, to: string): Omit<Roll, "id"> | null {
  if (from === to || !plain.test(from) || !plain.test(to) || !/\d/.test(from + to)) return null;
  const old = [...from].reverse(),
    places = [...to]
      .reverse()
      .map((letter, key): Place =>
        old[key] === letter ? { key, to: letter } : { key, from: old[key] ?? "", to: letter },
      );
  return { places: places.reverse(), up: size(to) >= size(from) };
}
/** What to draw while a number rolls to its new value, and null while it stands still. */
export function useRoll(text: string, still: boolean) {
  const [shown, setShown] = useState(text),
    [roll, setRoll] = useState<Roll | null>(null);
  if (shown !== text) {
    const next = still ? null : placesOf(shown, text);
    setShown(text);
    setRoll(next && { ...next, id: (roll?.id ?? 0) + 1 });
  }
  return { roll, done: (id: number) => setRoll((now) => (now?.id === id ? null : now)) };
}
