import { kindOf, statusNames, type ArchiveEntry } from "../../types/entry.ts";

export type EntryFields = Omit<ArchiveEntry, "id" | "history" | "updatedAt" | "plannedMonths">;

/** Tells what Persona noted by itself in a history from what the person wrote there. */
export const isAutomatic = (text: string) => /^(Added( as “.*|, not sorted yet)?|(Added|Removed) \d+ (voice note|file|link|linked entr).*|Updated notes( · .*)?|Carried forward from .*|Marked as a milestone.*|No longer a milestone.*|Added to a life thread.*|Taken out of a life thread.*|Not brought back as a memory.*|Can come back as a memory.*|(Title|Workspace|Type|Status|Progress|Date|Start date|Target date|Completed on|Project|Client|Skills): .* → .*)$/s.test(text);

/** Describes an edit for the entry's history. Empty when nothing changed. */
export function describeChanges(before: EntryFields, after: EntryFields): string {
  const changes: string[] = [];
  if (before.title !== after.title) changes.push(`Title: ${before.title} → ${after.title}`);
  if (before.note !== after.note) changes.push("Updated notes");
  if (before.area !== after.area) changes.push(`Workspace: ${before.area} → ${after.area}`);
  if (kindOf(before) !== kindOf(after)) changes.push(`Type: ${kindOf(before)} → ${kindOf(after)}`);
  if (before.status !== after.status) changes.push(`Status: ${statusNames[before.status]} → ${statusNames[after.status]}`);
  if (before.progress !== after.progress) changes.push(`Progress: ${before.progress}% → ${after.progress}%`);
  if (before.date !== after.date) changes.push(`Date: ${before.date} → ${after.date}`);
  for (const [label, key] of [["Start date", "startDate"], ["Target date", "targetDate"]] as const) {
    if (before[key] !== after[key]) changes.push(`${label}: ${before[key] || "not set"} → ${after[key] || "not set"}`);
  }
  // A new status, or a day that was corrected, already says why the day of finishing moved with it.
  const followed = before.status !== after.status || (after.completedDate === after.date && (!before.completedDate || before.completedDate === before.date));
  if (before.completedDate !== after.completedDate && !followed) changes.push(`Completed on: ${before.completedDate || "not set"} → ${after.completedDate || "not set"}`);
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
  if (!before.extra.milestone !== !after.extra.milestone) changes.push(after.extra.milestone ? "Marked as a milestone" : "No longer a milestone");
  const [was, is] = [before.extra.threads ?? [], after.extra.threads ?? []];
  if (is.some(id => !was.includes(id))) changes.push("Added to a life thread");
  if (was.some(id => !is.includes(id))) changes.push("Taken out of a life thread");
  if ((before.extra.transcript ?? "") !== (after.extra.transcript ?? "")) changes.push("Kept what was said in a recording");
  if (!before.extra.quiet !== !after.extra.quiet) changes.push(after.extra.quiet ? "Not brought back as a memory" : "Can come back as a memory");
  const [knew, knows] = [before.extra.skills ?? [], after.extra.skills ?? []];
  if (knew.join() !== knows.join()) changes.push(`Skills: ${knew.join(", ") || "none"} → ${knows.join(", ") || "none"}`);
  if ((before.extra.include ?? []).join() !== (after.extra.include ?? []).join()) changes.push(`Records shown: ${after.extra.include?.length ?? 0}`);
  return changes.join(" · ");
}
