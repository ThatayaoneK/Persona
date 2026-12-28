import { isAutomatic } from "../archive/changes.ts";
import type { ArchiveEntry } from "../../types/entry.ts";

/** What belongs to a life thread, in the order it happened. */
export const inThread = (entries: ArchiveEntry[], id: string): ArchiveEntry[] =>
  entries.filter(entry => entry.extra.threads?.includes(id)).sort((a, b) => a.date.localeCompare(b.date) || a.updatedAt.localeCompare(b.updatedAt));

export type Step = { key: string; date: string; entry: ArchiveEntry; /** Something that happened to the entry later. Empty for the entry itself. */ text: string };
/** Changes of direction: when something was started, paused, let go or finished. */
const turn = / → (In progress|Completed|Paused|Let go)$/;
/** The story of a thread: its entries, what the person added to them later, and where they changed direction. */
export function stepsOf(entries: ArchiveEntry[]): Step[] {
  const steps = entries.flatMap(entry => [
    { key: entry.id, date: entry.date, entry, text: "" },
    ...entry.history.slice(0, -1).reverse().flatMap(item => {
      const status = item.text.split(" · ").find(part => part.startsWith("Status: "));
      const text = isAutomatic(item.text) ? status?.match(turn)?.[1] ?? "" : item.text;
      return text ? [{ key: item.id, date: item.date, entry, text }] : [];
    }),
  ]);
  return steps.sort((a, b) => a.date.localeCompare(b.date));
}
