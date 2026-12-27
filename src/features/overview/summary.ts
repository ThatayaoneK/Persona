import type { ArchiveEntry } from "@/types/entry";

export function summarise(entries: ArchiveEntry[], today: string) {
  return {
    current: entries.filter(entry => entry.status === "In progress").sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 3),
    upcoming: entries.filter(entry => entry.targetDate >= today && (entry.status === "Planned" || entry.status === "In progress")).sort((a, b) => a.targetDate.localeCompare(b.targetDate)).slice(0, 3),
    remembered: entries.filter(entry => (entry.kind === "Achievement" && entry.status === "Completed") || entry.kind === "Reflection").slice(0, 3),
  };
}
