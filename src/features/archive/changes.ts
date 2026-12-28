import { kindNames, type ArchiveEntry } from "../../types/entry.ts";

export type EntryFields = Omit<ArchiveEntry, "id" | "history" | "updatedAt" | "plannedMonths">;

/** Describes an edit for the entry's history. Empty when nothing changed. */
export function describeChanges(before: EntryFields, after: EntryFields): string {
  const changes: string[] = [];
  if (before.title !== after.title) changes.push(`Title: ${before.title} → ${after.title}`);
  if (before.note !== after.note) changes.push("Updated notes");
  if (before.area !== after.area) changes.push(`Workspace: ${before.area} → ${after.area}`);
  if (before.kind !== after.kind) changes.push(`Type: ${kindNames[before.kind]} → ${kindNames[after.kind]}`);
  if (before.status !== after.status) changes.push(`Status: ${before.status} → ${after.status}`);
  if (before.progress !== after.progress) changes.push(`Progress: ${before.progress}% → ${after.progress}%`);
  if (before.date !== after.date) changes.push(`Date: ${before.date} → ${after.date}`);
  for (const [label, key] of [["Start date", "startDate"], ["Target date", "targetDate"]] as const) {
    if (before[key] !== after[key]) changes.push(`${label}: ${before[key] || "not set"} → ${after[key] || "not set"}`);
  }
  for (const [label, key] of [["Project", "project"], ["Client", "client"]] as const) {
    if (before[key] !== after[key]) changes.push(`${label}: ${before[key] || "not set"} → ${after[key] || "not set"}`);
  }
  for (const [one, many, key] of [["link", "links", "links"], ["linked entry", "linked entries", "related"]] as const) {
    const count = (items: string[]) => `${items.length} ${items.length === 1 ? one : many}`;
    const added = after[key].filter(item => !before[key].includes(item));
    const removed = before[key].filter(item => !after[key].includes(item));
    if (added.length) changes.push(`Added ${count(added)}`);
    if (removed.length) changes.push(`Removed ${count(removed)}`);
  }
  return changes.join(" · ");
}
