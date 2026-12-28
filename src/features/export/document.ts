import type { ArchiveEntry } from "@/types/entry";
import { evidenceLabel } from "./evidence.ts";

const html = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const groups: [string, ArchiveEntry["kind"][]][] = [["Achievements", ["Achievement"]], ["Activities", ["Activity"]], ["Goals", ["Intention", "Commitment"]], ["Learning and reflections", ["Learning", "Reflection", "Interest"]]];

/** A printable page of the chosen records, used to make the PDF. */
export function professionalDocument(entries: ArchiveEntry[], createdOn: string, files: ReadonlyMap<string, number> = new Map()): string {
  const sections = groups.map(([title, kinds]) => {
    const items = entries.filter(entry => kinds.includes(entry.kind));
    if (!items.length) return "";
    return `<h2>${title}</h2>${items.map(entry => `<article><h3>${html(entry.title)}</h3><p class="meta">${html([entry.kind, entry.status === "Completed" ? "Completed" : `${entry.status}, ${entry.progress}%`, entry.date, entry.targetDate && `target ${entry.targetDate}`, entry.project, entry.client, evidenceLabel(entry, files.get(entry.id))].filter(Boolean).join(" · "))}</p>${entry.note ? `<p class="note">${html(entry.note)}</p>` : ""}${entry.links.map(link => `<p class="meta">${html(link)}</p>`).join("")}</article>`).join("")}`;
  }).join("");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Professional archive ${createdOn}</title><style>
    @page { margin: 18mm; } body { font: 11pt/1.5 Georgia, serif; color: #222821; margin: 0; } h1 { font-size: 24pt; margin: 0; } h2 { font-size: 15pt; color: #244633; border-bottom: 1px solid #ccd5c6; margin: 20pt 0 8pt; break-after: avoid; }
    article { break-inside: avoid; margin-bottom: 12pt; } h3 { font-size: 12pt; margin: 0; } p { margin: 2pt 0; } .meta { font: 9pt Arial, sans-serif; color: #5f665b; overflow-wrap: anywhere; } .note { white-space: pre-wrap; overflow-wrap: anywhere; }
  </style></head><body><h1>Professional archive</h1><p class="meta">Created ${createdOn} · ${entries.length} ${entries.length === 1 ? "record" : "records"} · Self-reported</p>${sections}</body></html>`;
}
