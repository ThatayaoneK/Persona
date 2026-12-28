import { addMonths, fromDateKey, monthNames, toDateKey } from "../../lib/dates.ts";
import type { ArchiveEntry, EntryKind } from "../../types/entry.ts";

export type MemorySettings = { every: "day" | "week" | "month" | "never"; /** Types that are not brought back. */ without: EntryKind[] };
export const defaultMemories: MemorySettings = { every: "week", without: [] };
export type Memory = { entry: ArchiveEntry; /** Why it is shown now. */ why: string };

/** The days one memory stays for. */
function daysOf(every: MemorySettings["every"], today: string): string[] {
  const day = fromDateKey(today);
  if (every === "day") return [today];
  const length = every === "week" ? 7 : new Date(day.getFullYear(), day.getMonth() + 1, 0).getDate();
  const first = every === "week" ? day.getDate() - (day.getDay() + 6) % 7 : 1;
  return Array.from({ length }, (_, i) => toDateKey(new Date(day.getFullYear(), day.getMonth(), first + i, 12)));
}
/** A number that looks random and is always the same for the same words. */
function scatter(words: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < words.length; i++) hash = Math.imul(hash ^ words.charCodeAt(i), 0x01000193);
  hash = Math.imul(hash ^ (hash >>> 15), 0x85ebca6b);
  return (hash ^ (hash >>> 13)) >>> 0;
}
const numbers = ["", "One year", "Two years", "Three years", "Four years", "Five years"];
const yearsAgo = (count: number) => `${numbers[count] ?? `${count} years`} ago`;

/**
 * One moment from at least a month ago. A day that returns this week, month or today comes first, then any other.
 * What is open, paused or let go is never brought back, so a memory never points at something undone.
 */
export function pickMemory(entries: ArchiveEntry[], settings: MemorySettings, today: string): Memory | null {
  if (settings.every === "never") return null;
  const newest = `${addMonths(today.slice(0, 7), -1)}${today.slice(7)}`;
  const kept = entries.filter(entry => entry.date <= newest && !entry.extra.quiet && !settings.without.includes(entry.kind) && (entry.status === "Completed" || entry.kind === "Reflection" || (entry.kind === "Interest" && entry.status !== "Abandoned")));
  const days = daysOf(settings.every, today);
  const returning = new Set(days.map(day => day.slice(5)));
  const sameDays = kept.filter(entry => returning.has(entry.date.slice(5)) && entry.date.slice(0, 4) < today.slice(0, 4));
  const from = sameDays.length ? sameDays : kept;
  if (!from.length) return null;
  const order = (entry: ArchiveEntry) => scatter(`${days[0]} ${entry.id}`);
  // The same one stays until the next period, also when other entries are added.
  const entry = from.reduce((best, item) => order(item) < order(best) ? item : best);
  const count = Number(today.slice(0, 4)) - Number(entry.date.slice(0, 4));
  const when = settings.every === "day" ? "today" : settings.every === "week" ? "this week" : "this month";
  return { entry, why: sameDays.length ? `${yearsAgo(count)} ${when}` : `From ${monthNames[Number(entry.date.slice(5, 7)) - 1]} ${entry.date.slice(0, 4)}` };
}
