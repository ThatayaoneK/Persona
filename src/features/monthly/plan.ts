import { happenedOn } from "../archive/days.ts";
import type { ArchiveEntry } from "@/types/entry";

const isPlan = (entry: ArchiveEntry) => entry.kind === "Intention" || entry.kind === "Commitment";
export const isUnfinished = (entry: ArchiveEntry) => entry.status === "Planned" || entry.status === "In progress" || entry.status === "Paused";

/** True when an entry was planned for the month, carried into it, or runs across it. */
export function isInMonth(entry: ArchiveEntry, month: string): boolean {
  if (entry.plannedMonths.includes(month)) return true;
  const start = (entry.startDate || entry.date).slice(0, 7);
  const end = entry.targetDate.slice(0, 7);
  if (end && start <= month && month <= end) return true;
  // A plan made for a chosen month belongs there, not to the month it was written down.
  return !entry.plannedMonths.length && start === month;
}

/** Being planned for a month is not the same as being done in it, so what is only planned, paused or let go stays with the plans. */
export type MonthView = { plans: ArchiveEntry[]; activities: ArchiveEntry[]; achievements: ArchiveEntry[]; toCarry: ArchiveEntry[] };
export function viewMonth(entries: ArchiveEntry[], month: string, previousMonth: string): MonthView {
  const inMonth = entries.filter(entry => isInMonth(entry, month));
  const isJustNoted = (entry: ArchiveEntry) => entry.kind === "Interest" || entry.kind === "Reflection" || !!entry.extra.unsorted;
  const isDone = (entry: ArchiveEntry) => !!happenedOn(entry)?.startsWith(month);
  const isDoing = (entry: ArchiveEntry) => entry.status === "In progress" && (entry.kind === "Activity" || entry.kind === "Learning");
  return {
    plans: inMonth.filter(entry => isPlan(entry) || (!isJustNoted(entry) && !isDone(entry) && !isDoing(entry))),
    activities: entries.filter(entry => entry.kind === "Activity" || entry.kind === "Learning").filter(entry => isDone(entry) || (isDoing(entry) && isInMonth(entry, month))),
    achievements: entries.filter(entry => entry.kind === "Achievement" && isDone(entry)),
    toCarry: entries.filter(entry => entry.kind !== "Achievement" && entry.kind !== "Reflection" && entry.kind !== "Interest" && isUnfinished(entry) && isInMonth(entry, previousMonth) && !isInMonth(entry, month)),
  };
}
