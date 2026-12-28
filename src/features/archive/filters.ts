import { isAutomatic } from "./changes.ts";
import { monthLabel, monthOf } from "../../lib/dates.ts";
import { kindOf, statusNames, type ArchiveEntry, type EntryKind, type EntryStatus, type KeptFile, type Workspace } from "../../types/entry.ts";

export type Filters = { query: string; area: Workspace | "All"; kind: EntryKind | "Unsorted" | "All"; status: EntryStatus | "All"; /** Empty for every project. */ project: string; /** A year ("2026") or a month ("2026-03"). Empty for any time. */ time: string; /** Only entries marked as milestones. */ milestones: boolean };
export const noFilters: Filters = { query: "", area: "All", kind: "All", status: "All", project: "", time: "", milestones: false };

const wordsIn = (query: string) => query.trim().toLowerCase().split(/\s+/).filter(Boolean);
/** Everything about an entry that can be searched for: its words, the names of its files, and its month and year. */
const searchable = (entry: ArchiveEntry, files: KeptFile[]) => [
  entry.title, entry.note, ...(entry.extra.unsorted ? [] : [entry.kind]), kindOf(entry), entry.area, entry.status, statusNames[entry.status], entry.project, entry.client, ...entry.links, entry.extra.milestone ? "milestone" : "", ...entry.extra.skills ?? [], monthLabel(monthOf(entry.date)),
  ...files.map(file => file.name), ...entry.history.map(item => item.text).filter(text => !isAutomatic(text)),
].join(" ").toLowerCase();

export function filterEntries(entries: ArchiveEntry[], filters: Filters, files?: ReadonlyMap<string, KeptFile[]>): ArchiveEntry[] {
  const words = wordsIn(filters.query);
  return entries.filter(entry => {
    if (filters.area !== "All" && entry.area !== filters.area) return false;
    if (filters.kind !== "All" && (entry.extra.unsorted ? "Unsorted" : entry.kind) !== filters.kind) return false;
    if (filters.status !== "All" && entry.status !== filters.status) return false;
    if (filters.project && entry.project !== filters.project) return false;
    if (filters.milestones && !entry.extra.milestone) return false;
    if (!entry.date.startsWith(filters.time)) return false;
    if (!words.length) return true;
    const haystack = searchable(entry, files?.get(entry.id) ?? []);
    return words.every(word => haystack.includes(word));
  });
}
export type MonthNote = { month: string; note: string };
/** Monthly reflections that fit. They belong to a whole month, so they have no area, status or project to filter by. */
export function filterReflections<T extends MonthNote>(reflections: T[], filters: Filters): T[] {
  if (filters.area !== "All" || filters.status !== "All" || filters.project || filters.milestones || (filters.kind !== "All" && filters.kind !== "Reflection")) return [];
  const words = wordsIn(filters.query);
  return reflections.filter(({ month, note }) => {
    if (!note || !month.startsWith(filters.time)) return false;
    const haystack = `${note} monthly reflection ${monthLabel(month)}`.toLowerCase();
    return words.every(word => haystack.includes(word));
  });
}
/** Names already used, most recent first, so one project is not written two ways. */
export function namesUsed(entries: ArchiveEntry[], field: "project" | "client"): string[] {
  return [...new Set(entries.map(entry => entry[field]).filter(Boolean))];
}
export type MonthGroup = { month: string; entries: ArchiveEntry[]; /** The monthly reflection, when it is shown too. */ reflection?: string };
/** Entries under their months, newest first, with each month's reflection. A month can hold only a reflection. */
export function groupByMonth(entries: ArchiveEntry[], reflections: MonthNote[] = []): MonthGroup[] {
  const groups = new Map<string, MonthGroup>();
  const group = (month: string) => { const found = groups.get(month) ?? { month, entries: [] }; groups.set(month, found); return found; };
  for (const entry of entries) group(monthOf(entry.date)).entries.push(entry);
  for (const { month, note } of reflections) group(month).reflection = note;
  return [...groups.values()].sort((a, b) => b.month.localeCompare(a.month));
}
