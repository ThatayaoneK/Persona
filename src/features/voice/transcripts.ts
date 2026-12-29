import type { EntryExtra } from "../../types/entry.ts";
import { maxKeptTranscript } from "./suggestions.ts";

const plain = (value: string) => value.replace(/\s+/g, " ").trim().toLowerCase();
/**
 * What is kept beside an entry of what was said in its recordings. Words that are already in the note as they were said
 * are not kept twice. What was kept before stays.
 */
export function withTranscript({ note, extra }: { note: string; extra: EntryExtra }, spoken: string[]): EntryExtra {
  const parts = extra.transcript ? [extra.transcript] : [];
  for (const words of spoken.map(item => item.trim())) if (words && !plain(note).includes(plain(words)) && !parts.some(part => plain(part).includes(plain(words)))) parts.push(words);
  if (!parts.length) return extra;
  const all = parts.join("\n\n");
  return { ...extra, transcript: all.length > maxKeptTranscript ? `${all.slice(0, maxKeptTranscript - 1)}…` : all };
}
