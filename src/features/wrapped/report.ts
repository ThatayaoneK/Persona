import type { ArchiveEntry } from "@/types/entry";

export type MonthlyNote = { month: string; note: string };
export type ReportSection = { id: string; title: string; entries: ArchiveEntry[] };
export type YearReport = { year: string; entries: ArchiveEntry[]; sections: ReportSection[]; reflections: MonthlyNote[]; months: { month: string; count: number }[] };

/** An entry counts for each year it happened, finished, was planned for, or ran through. */
export function isInYear(entry: ArchiveEntry, year: string): boolean {
  if ([entry.date, entry.completedDate, ...entry.plannedMonths].some(value => value.startsWith(year))) return true;
  const start = (entry.startDate || entry.date).slice(0, 4);
  return !!entry.targetDate && start <= year && year <= entry.targetDate.slice(0, 4);
}
export function yearsWithRecords(entries: ArchiveEntry[], notes: MonthlyNote[], currentYear: string): string[] {
  const years = new Set([currentYear, ...entries.flatMap(entry => [entry.date, entry.completedDate].filter(Boolean).map(date => date.slice(0, 4))), ...notes.filter(item => item.note).map(item => item.month.slice(0, 4))]);
  return [...years].filter(year => year <= currentYear).sort().reverse();
}
export function buildReport(all: ArchiveEntry[], notes: MonthlyNote[], year: string): YearReport {
  const entries = all.filter(entry => isInYear(entry, year));
  const isGoal = (entry: ArchiveEntry) => entry.kind === "Intention" || entry.kind === "Commitment";
  const sections: ReportSection[] = [
    { id: "achievements", title: "Achievements", entries: entries.filter(entry => entry.kind === "Achievement" && entry.status === "Completed") },
    { id: "intentions", title: "Intentions and commitments kept", entries: entries.filter(entry => isGoal(entry) && entry.status === "Completed") },
    { id: "unfinished", title: "Still open, paused or let go", entries: entries.filter(entry => isGoal(entry) && entry.status !== "Completed") },
    { id: "experiences", title: "Experiences and interests", entries: entries.filter(entry => entry.area === "Personal" && (entry.kind === "Activity" || entry.kind === "Interest")) },
    { id: "work", title: "Work contributions", entries: entries.filter(entry => entry.area === "Work" && entry.kind === "Activity") },
    { id: "learning", title: "Skills and learning", entries: entries.filter(entry => entry.kind === "Learning") },
    { id: "reflections", title: "Reflections", entries: entries.filter(entry => entry.kind === "Reflection") },
  ];
  const months = Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, "0")}`).map(month => ({ month, count: entries.filter(entry => entry.date.startsWith(month)).length }));
  return { year, entries, sections: sections.filter(section => section.entries.length), reflections: notes.filter(item => item.month.startsWith(year) && item.note).sort((a, b) => a.month.localeCompare(b.month)), months };
}
/** The text that will be shared: only the chosen records, and no notes unless they were asked for. */
export function shareText(report: YearReport, chosen: ReadonlySet<string>, withNotes: boolean): string {
  const blocks = report.sections.map(section => ({ title: section.title, entries: section.entries.filter(entry => chosen.has(entry.id)) })).filter(section => section.entries.length)
    .map(section => [section.title, ...section.entries.map(entry => `• ${entry.title}${withNotes && entry.note ? `\n  ${entry.note.replace(/\n/g, "\n  ")}` : ""}`)].join("\n"));
  return [`My ${report.year} in review`, ...blocks].join("\n\n");
}
