import type { ArchiveEntry } from "@/types/entry";

/** When an entry was first saved, by the day its history begins. An old memory written down today is new. */
const addedOn = (entry: ArchiveEntry) => entry.history.at(-1)?.date ?? entry.updatedAt.slice(0, 10);
/** What was added last, whenever it happened. */
export const lastAdded = (entries: ArchiveEntry[], count: number): ArchiveEntry[] =>
  [...entries].sort((a, b) => addedOn(b).localeCompare(addedOn(a)) || b.updatedAt.localeCompare(a.updatedAt)).slice(0, count);

/** A plan with the day it was meant for, so a new date can be asked about again. */
export const planKey = (entry: ArchiveEntry) => `${entry.id} ${entry.targetDate}`;
/** Open plans whose day has passed, the latest first, without those the person chose to keep as they are. */
export const passedPlans = (entries: ArchiveEntry[], today: string, kept: string[]) =>
  entries.filter(entry => entry.targetDate && entry.targetDate < today && (entry.status === "Planned" || entry.status === "In progress") && !kept.includes(planKey(entry))).sort((a, b) => b.targetDate.localeCompare(a.targetDate));

/** `recent` is what the screen already shows, so nothing is remembered twice. */
export function summarise(entries: ArchiveEntry[], today: string, recent: ArchiveEntry[] = []) {
  return {
    current: entries.filter(entry => entry.status === "In progress").sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 3),
    upcoming: entries.filter(entry => entry.targetDate >= today && (entry.status === "Planned" || entry.status === "In progress")).sort((a, b) => a.targetDate.localeCompare(b.targetDate)).slice(0, 3),
    remembered: entries.filter(entry => !recent.includes(entry) && ((entry.kind === "Achievement" && entry.status === "Completed") || entry.kind === "Reflection")).slice(0, 3),
  };
}
