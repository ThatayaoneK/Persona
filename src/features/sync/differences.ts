import type { Conflict } from "../../services/sync.ts";
import type { EntryChange } from "../../types/sync.ts";
import { kindOf } from "../../types/entry.ts";

const labels: [keyof EntryChange, string][] = [["title", "Title"], ["note", "Notes"], ["area", "Workspace"], ["kind", "Record type"], ["status", "Status"], ["progress", "Progress"], ["date", "Date"], ["startDate", "Start date"], ["targetDate", "Target date"], ["completedDate", "Completed"], ["project", "Project"], ["client", "Client"], ["links", "Links"], ["related", "Linked entries"]];

/** The parts of a record that are not the same in both versions. */
export function differences(conflict: Conflict): { label: string; mine: string; theirs: string }[] {
  const show = (value: unknown) => Array.isArray(value) ? value.join("\n") || "None" : value === "" ? "Empty" : String(value);
  if (conflict.type === "reflection") return [{ label: "Reflection", mine: show(conflict.mine.note), theirs: show(conflict.theirs.note) }];
  const { mine, theirs } = conflict;
  // Entries are named by id, which says nothing to a person, so they are counted.
  const read = (version: EntryChange, key: keyof EntryChange) => key === "related" ? `${version.related.length} linked` : show(version[key]) + (key === "progress" ? "%" : "");
  const found = labels.filter(([key]) => String(mine[key]) !== String(theirs[key])).map(([key, label]) => ({ label, mine: read(mine, key), theirs: read(theirs, key) }));
  if (!mine.extra.unsorted === !theirs.extra.unsorted) return found;
  return [...found.filter(item => item.label !== "Record type"), { label: "Record type", mine: kindOf(mine), theirs: kindOf(theirs) }];
}
