import { kindNames, type ArchiveEntry, type EntryKind, type EntryStatus, type Workspace } from "../../types/entry.ts";

export type Filters = { query: string; area: Workspace | "All"; kind: EntryKind | "All"; status: EntryStatus | "All"; /** Empty for every project. */ project: string };
export const noFilters: Filters = { query: "", area: "All", kind: "All", status: "All", project: "" };

export function filterEntries(entries: ArchiveEntry[], filters: Filters): ArchiveEntry[] {
  const words = filters.query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return entries.filter(entry => {
    if (filters.area !== "All" && entry.area !== filters.area) return false;
    if (filters.kind !== "All" && entry.kind !== filters.kind) return false;
    if (filters.status !== "All" && entry.status !== filters.status) return false;
    if (filters.project && entry.project !== filters.project) return false;
    const haystack = `${entry.title} ${entry.note} ${entry.kind} ${kindNames[entry.kind]} ${entry.area} ${entry.status} ${entry.project} ${entry.client} ${entry.links.join(" ")}`.toLowerCase();
    return words.every(word => haystack.includes(word));
  });
}
/** Names already used, most recent first, so one project is not written two ways. */
export function namesUsed(entries: ArchiveEntry[], field: "project" | "client"): string[] {
  return [...new Set(entries.map(entry => entry[field]).filter(Boolean))];
}
export function groupByMonth(entries: ArchiveEntry[]): { month: string; entries: ArchiveEntry[] }[] {
  const groups = new Map<string, ArchiveEntry[]>();
  for (const entry of entries) {
    const month = entry.date.slice(0, 7);
    groups.set(month, [...(groups.get(month) ?? []), entry]);
  }
  return Array.from(groups, ([month, items]) => ({ month, entries: items }));
}
