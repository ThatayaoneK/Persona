import type { ArchiveEntry } from "@/types/entry";

/** What backs a record up. Persona never confirms anything itself, so this only says what the person attached. */
export function evidenceLabel(entry: ArchiveEntry, files = 0): string {
  const parts = [files && `${files} ${files === 1 ? "file" : "files"}`, entry.links.length && `${entry.links.length} ${entry.links.length === 1 ? "link" : "links"}`].filter(Boolean);
  return parts.length ? `Self-reported, with ${parts.join(" and ")}` : "Self-reported";
}
