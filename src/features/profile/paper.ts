import { happenedOn } from "../archive/days.ts";
import { growthMap } from "../growth/growth.ts";
import { monthLabel } from "../../lib/dates.ts";
import type { ArchiveEntry } from "../../types/entry.ts";

/** A page to give to someone, made only from records the person ticked and in their own words. */
export type Paper = { title: string; lines: string[]; words: string; sections: { title: string; items: PaperItem[] }[] };
export type PaperItem = { title: string; detail: string; note: string; links: string[] };
export type PaperOptions = { notes: boolean; links: boolean };

/** What can stand on a profile: Work that is finished and has a type. */
export const canShow = (entry: ArchiveEntry): boolean => entry.area === "Work" && entry.status === "Completed" && !entry.extra.unsorted && entry.kind !== "Interest" && entry.kind !== "Reflection";

const month = (entry: ArchiveEntry) => monthLabel((happenedOn(entry) ?? entry.date).slice(0, 7));
function span(entries: ArchiveEntry[]): string {
  const months = entries.flatMap(entry => [entry.startDate, entry.date, entry.completedDate]).filter(Boolean).map(date => date.slice(0, 7)).sort();
  const [first, last] = [months[0], months[months.length - 1]];
  return first === last ? monthLabel(first) : `${monthLabel(first)} to ${monthLabel(last)}`;
}
const itemOf = (entry: ArchiveEntry, { notes, links }: PaperOptions, detail = ""): PaperItem => ({ title: entry.title, detail: [month(entry), detail].filter(Boolean).join(" · "), note: notes && entry.note !== entry.title ? entry.note : "", links: links ? entry.links : [] });
const withItems = (sections: Paper["sections"]) => sections.filter(section => section.items.length);

export function profilePaper(who: { name: string; headline: string; about: string }, entries: ArchiveEntry[], options: PaperOptions): Paper {
  const of = (kind: ArchiveEntry["kind"]) => entries.filter(entry => entry.kind === kind);
  const where = (entry: ArchiveEntry) => [entry.project, entry.client].filter(Boolean).join(", ");
  const skills = growthMap(entries).filter(skill => skill.stage === "shown").sort((a, b) => b.evidence.length - a.evidence.length);
  return {
    title: who.name || who.headline || "Professional profile", lines: who.name && who.headline ? [who.headline] : [], words: who.about,
    sections: withItems([
      { title: "Achievements", items: of("Achievement").map(entry => itemOf(entry, options, where(entry))) },
      { title: "Work", items: entries.filter(entry => entry.kind === "Activity" || entry.kind === "Commitment" || entry.kind === "Intention").map(entry => itemOf(entry, options, where(entry))) },
      // A skill is only listed with the records that show it, so nothing stands on its own word.
      { title: "Skills", items: skills.map(skill => ({ title: skill.name, detail: `Shown in ${skill.evidence.map(entry => entry.title).join("; ")}`, note: "", links: [] })) },
      { title: "Learning", items: of("Learning").map(entry => itemOf(entry, options, where(entry))) },
    ]),
  };
}

/** One project told from its aim to what came of it. */
export function caseStudyPaper(project: string, entries: ArchiveEntry[], options: PaperOptions): Paper {
  const inOrder = [...entries].sort((a, b) => a.date.localeCompare(b.date));
  const part = (title: string, ...kinds: ArchiveEntry["kind"][]) => ({ title, items: inOrder.filter(entry => kinds.includes(entry.kind)).map(entry => itemOf(entry, options, entry.status === "Completed" ? "" : entry.status === "Abandoned" ? "Let go" : entry.status)) });
  const clients = [...new Set(inOrder.map(entry => entry.client).filter(Boolean))];
  // Only what was used in the project. Something learned for it is told under what was learned.
  const skills = growthMap(inOrder).filter(skill => skill.stage === "shown").map(skill => skill.name);
  return {
    title: project, words: "",
    lines: [clients.length ? `For ${clients.join(", ")}` : "", inOrder.length ? span(inOrder) : "", skills.length ? `Skills: ${skills.join(", ")}` : ""].filter(Boolean),
    sections: withItems([part("The aim", "Intention", "Commitment", "Interest"), part("What was done", "Activity"), part("What came of it", "Achievement"), part("What was learned", "Learning", "Reflection")]),
  };
}

const html = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** The same page for printing, used to make the PDF. */
export function paperDocument(paper: Paper): string {
  const sections = paper.sections.map(({ title, items }) => `<h2>${html(title)}</h2>${items.map(item => `<article><h3>${html(item.title)}</h3>${item.detail ? `<p class="meta">${html(item.detail)}</p>` : ""}${item.note ? `<p class="note">${html(item.note)}</p>` : ""}${item.links.map(link => `<p class="meta">${html(link)}</p>`).join("")}</article>`).join("")}`).join("");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${html(paper.title)}</title><style>
    @page { margin: 18mm; } body { font: 11pt/1.5 Georgia, serif; color: #222821; margin: 0; } h1 { font-size: 26pt; line-height: 1.15; margin: 0 0 4pt; } h2 { font-size: 14pt; color: #244633; border-bottom: 1px solid #ccd5c6; margin: 18pt 0 8pt; break-after: avoid; }
    article { break-inside: avoid; margin-bottom: 9pt; } h3 { font-size: 12pt; margin: 0; } p { margin: 2pt 0; } .meta { font: 9pt Arial, sans-serif; color: #5f665b; overflow-wrap: anywhere; } .note { white-space: pre-wrap; overflow-wrap: anywhere; } .line { font-size: 12pt; }
  </style></head><body><h1>${html(paper.title)}</h1>${paper.lines.map(line => `<p class="line">${html(line)}</p>`).join("")}${paper.words ? `<p class="note">${html(paper.words)}</p>` : ""}${sections}</body></html>`;
}
