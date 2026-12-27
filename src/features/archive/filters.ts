import type { ArchiveEntry, EntryKind, EntryStatus, Workspace } from "@/types/entry";

export type Filters = { query: string; area: Workspace | "All"; kind: EntryKind | "All"; status: EntryStatus | "All" };
export const noFilters: Filters = { query: "", area: "All", kind: "All", status: "All" };

export function filterEntries(entries: ArchiveEntry[], filters: Filters): ArchiveEntry[] {
  const words = filters.query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return entries.filter(entry => {
    if (filters.area !== "All" && entry.area !== filters.area) return false;
    if (filters.kind !== "All" && entry.kind !== filters.kind) return false;
    if (filters.status !== "All" && entry.status !== filters.status) return false;
    const haystack = `${entry.title} ${entry.note} ${entry.kind} ${entry.area} ${entry.status}`.toLowerCase();
    return words.every(word => haystack.includes(word));
  });
}
export function groupByMonth(entries: ArchiveEntry[]): { month: string; entries: ArchiveEntry[] }[] {
  const groups = new Map<string, ArchiveEntry[]>();
  for (const entry of entries) {
    const month = entry.date.slice(0, 7);
    groups.set(month, [...(groups.get(month) ?? []), entry]);
  }
  return Array.from(groups, ([month, items]) => ({ month, entries: items }));
}
