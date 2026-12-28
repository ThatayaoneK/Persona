import type { ArchiveEntry } from "@/types/entry";
import { monthLabel, monthOf } from "../../lib/dates.ts";

export type MonthlyNote = { month: string; note: string };
export type ReportSection = { id: string; title: string; entries: ArchiveEntry[] };
export type Report = { period: string; entries: ArchiveEntry[]; sections: ReportSection[]; reflections: MonthlyNote[]; months: { month: string; count: number }[] };

/** A year is "2026", a quarter "2026-Q4" and a month "2026-12". */
export const periodPattern = /^\d{4}(-Q[1-4]|-(0[1-9]|1[0-2]))?$/;
/** The months a period covers, in order. */
export function monthsIn(period: string): string[] {
  const [year, part] = period.split("-");
  const month = (index: number) => `${year}-${String(index).padStart(2, "0")}`;
  if (!part) return Array.from({ length: 12 }, (_, i) => month(i + 1));
  if (!part.startsWith("Q")) return [period];
  return [2, 1, 0].map(back => month(Number(part[1]) * 3 - back));
}
export const quarterOf = (month: string) => `${month.slice(0, 4)}-Q${Math.ceil(Number(month.slice(5, 7)) / 3)}`;
export function periodName(period: string): string {
  const [year, part] = period.split("-");
  return !part ? year : part.startsWith("Q") ? `${part} ${year}` : monthLabel(period);
}
/** An entry counts for each period it happened, finished, was planned for, or ran through. */
export function isInPeriod(entry: ArchiveEntry, period: string): boolean {
  const months = monthsIn(period);
  const [first, last] = [months[0], months.at(-1)!];
  const inside = (value: string) => !!value && first <= monthOf(value) && monthOf(value) <= last;
  if ([entry.date, entry.completedDate, ...entry.plannedMonths].some(inside)) return true;
  return !!entry.targetDate && monthOf(entry.startDate || entry.date) <= last && first <= monthOf(entry.targetDate);
}
/** The years that have a Wrapped: those that are over, newest first. */
export const finishedYears = (recorded: string[], currentYear: string) => [...new Set(recorded)].filter(year => year < currentYear).sort().reverse();
export const isUnfinished = (period: string, thisMonth: string) => monthsIn(period).at(-1)! >= thisMonth;
export const countLabel = (count: number, one: string) => `${count} ${one}${count === 1 ? "" : "s"}`;
export function buildReport(all: ArchiveEntry[], notes: MonthlyNote[], period: string): Report {
  const covered = monthsIn(period);
  const entries = all.filter(entry => isInPeriod(entry, period));
  const isGoal = (entry: ArchiveEntry) => entry.kind === "Intention" || entry.kind === "Commitment";
  // A milestone is shown once, among the milestones.
  const others = entries.filter(entry => !entry.extra.milestone);
  const sections: ReportSection[] = [
    { id: "milestones", title: "Milestones", entries: entries.filter(entry => entry.extra.milestone) },
    { id: "achievements", title: "What I reached", entries: others.filter(entry => entry.kind === "Achievement" && entry.status === "Completed") },
    { id: "intentions", title: "What I wanted to do, and did", entries: others.filter(entry => isGoal(entry) && entry.status === "Completed") },
    { id: "unfinished", title: "Still open, paused or let go", entries: others.filter(entry => isGoal(entry) && entry.status !== "Completed") },
    { id: "experiences", title: "What I did and was curious about", entries: others.filter(entry => entry.area === "Personal" && ((entry.kind === "Activity" && !entry.extra.unsorted) || entry.kind === "Interest")) },
    { id: "work", title: "What I did at work", entries: others.filter(entry => entry.area === "Work" && entry.kind === "Activity" && !entry.extra.unsorted) },
    { id: "learning", title: "What I learned", entries: others.filter(entry => entry.kind === "Learning") },
    { id: "reflections", title: "What I noticed", entries: others.filter(entry => entry.kind === "Reflection") },
    { id: "unsorted", title: "What else I kept", entries: others.filter(entry => entry.extra.unsorted) },
  ];
  const months = covered.map(month => ({ month, count: entries.filter(entry => entry.date.startsWith(month)).length }));
  return { period, entries, sections: sections.filter(section => section.entries.length), reflections: notes.filter(item => covered.includes(item.month) && item.note).sort((a, b) => a.month.localeCompare(b.month)), months };
}
/** A few plain facts about a period. The busiest month is the earliest one when several hold as much. */
export function highlights(report: Report): { moments: number; months: number; busiest: { month: string; count: number } | null; /** Several months held as much, so none held the most. */ tied: boolean } {
  const active = report.months.filter(item => item.count);
  const busiest = active.reduce<{ month: string; count: number } | null>((most, item) => most && most.count >= item.count ? most : item, null);
  return { moments: report.entries.length, months: active.length, busiest, tied: active.filter(item => item.count === busiest?.count).length > 1 };
}
/** The text that will be shared: only the chosen records, and no notes unless they were asked for. */
export function shareText(report: Report, chosen: ReadonlySet<string>, withNotes: boolean): string {
  const blocks = report.sections.map(section => ({ title: section.title, entries: section.entries.filter(entry => chosen.has(entry.id)) })).filter(section => section.entries.length)
    .map(section => [section.title, ...section.entries.map(entry => `• ${entry.title}${withNotes && entry.note ? `\n  ${entry.note.replace(/\n/g, "\n  ")}` : ""}`)].join("\n"));
  return [`My ${periodName(report.period)} in review`, ...blocks].join("\n\n");
}
