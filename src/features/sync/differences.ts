import type { Conflict } from "../../services/sync.ts";
import type { EntryChange } from "../../types/sync.ts";

const labels: [keyof EntryChange, string][] = [["title", "Title"], ["note", "Notes"], ["area", "Workspace"], ["kind", "Record type"], ["status", "Status"], ["progress", "Progress"], ["date", "Date"], ["startDate", "Start date"], ["targetDate", "Target date"], ["completedDate", "Completed"]];

/** The parts of a record that are not the same in both versions. */
export function differences(conflict: Conflict): { label: string; mine: string; theirs: string }[] {
  const show = (value: unknown) => value === "" ? "Empty" : String(value);
  if (conflict.type === "reflection") return [{ label: "Reflection", mine: show(conflict.mine.note), theirs: show(conflict.theirs.note) }];
  const { mine, theirs } = conflict;
  return labels.filter(([key]) => mine[key] !== theirs[key]).map(([key, label]) => ({ label, mine: show(mine[key]) + (key === "progress" ? "%" : ""), theirs: show(theirs[key]) + (key === "progress" ? "%" : "") }));
}
