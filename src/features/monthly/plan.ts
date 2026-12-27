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

export type MonthView = { plans: ArchiveEntry[]; activities: ArchiveEntry[]; achievements: ArchiveEntry[]; toCarry: ArchiveEntry[] };
export function viewMonth(entries: ArchiveEntry[], month: string, previousMonth: string): MonthView {
  const inMonth = entries.filter(entry => isInMonth(entry, month));
  return {
    plans: inMonth.filter(isPlan),
    activities: inMonth.filter(entry => entry.kind === "Activity" || entry.kind === "Learning"),
    achievements: inMonth.filter(entry => entry.kind === "Achievement"),
    toCarry: entries.filter(entry => entry.kind !== "Achievement" && entry.kind !== "Reflection" && entry.kind !== "Interest" && isUnfinished(entry) && isInMonth(entry, previousMonth) && !isInMonth(entry, month)),
  };
}
