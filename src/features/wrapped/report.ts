import type { ArchiveEntry } from "@/types/entry";
import { documentedOn, happenedOn, placeIn, type Place } from "../archive/days.ts";
import { monthLabel } from "../../lib/dates.ts";

export type MonthlyNote = { month: string; note: string };
export type ReportSection = { id: string; title: string; entries: ArchiveEntry[] };
/**
 * Each number counts one thing:
 * - `moments` happened or were finished in the period. Each is counted once, on one day, so the months add up to it.
 * - `others` belong to the period without having happened in it: planned for it, under way, paused or let go. They are listed, never counted as done.
 * - `reflections` were written for its months, and are not entries.
 * - `writtenLater` are the moments written down after the period was over, and `lookedBack` the earlier moments written down during it.
 */
export type Report = { period: string; entries: ArchiveEntry[]; moments: ArchiveEntry[]; others: ArchiveEntry[]; sections: ReportSection[]; reflections: MonthlyNote[]; months: { month: string; count: number }[]; writtenLater: number; lookedBack: number };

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
const placeOf = (entry: ArchiveEntry, period: string): Place | null => { const months = monthsIn(period); return placeIn(entry, months[0], months.at(-1)!); };
/** An entry belongs to each period it happened in, was planned for, or ran through. */
export const isInPeriod = (entry: ArchiveEntry, period: string): boolean => placeOf(entry, period) !== null;
/** The years that have a Wrapped: those that are over, newest first. */
export const finishedYears = (recorded: string[], currentYear: string) => [...new Set(recorded)].filter(year => year < currentYear).sort().reverse();
export const isUnfinished = (period: string, thisMonth: string) => monthsIn(period).at(-1)! >= thisMonth;
export const countLabel = (count: number, one: string) => `${count} ${one}${count === 1 ? "" : "s"}`;
export function buildReport(all: ArchiveEntry[], notes: MonthlyNote[], period: string): Report {
  const covered = monthsIn(period);
  const [first, last] = [covered[0], covered.at(-1)!];
  const placed = (place: Place) => all.filter(entry => placeOf(entry, period) === place);
  const moments = placed("happened");
  const [underway, open] = [placed("underway"), placed("open")];
  const isGoal = (entry: ArchiveEntry) => entry.kind === "Intention" || entry.kind === "Commitment";
  // A milestone is shown once, among the milestones.
  const usual = moments.filter(entry => !entry.extra.milestone);
  const sorted = usual.filter(entry => !entry.extra.unsorted);
  const sections: ReportSection[] = [
    { id: "milestones", title: "Milestones", entries: moments.filter(entry => entry.extra.milestone) },
    { id: "achievements", title: "What I reached", entries: sorted.filter(entry => entry.kind === "Achievement") },
    { id: "intentions", title: "What I wanted to do, and did", entries: sorted.filter(isGoal) },
    { id: "experiences", title: "What I did and was curious about", entries: sorted.filter(entry => (entry.area === "Personal" && entry.kind === "Activity") || entry.kind === "Interest") },
    { id: "work", title: "What I did at work", entries: sorted.filter(entry => entry.area === "Work" && entry.kind === "Activity") },
    { id: "learning", title: "What I learned", entries: sorted.filter(entry => entry.kind === "Learning") },
    { id: "reflections", title: "What I noticed", entries: sorted.filter(entry => entry.kind === "Reflection") },
    { id: "unsorted", title: "What else I kept", entries: usual.filter(entry => entry.extra.unsorted) },
    { id: "underway", title: "What was under way", entries: underway },
    { id: "unfinished", title: "Planned, paused or let go", entries: open },
  ];
  const months = covered.map(month => ({ month, count: moments.filter(entry => happenedOn(entry)!.startsWith(month)).length }));
  const written = (entry: ArchiveEntry) => documentedOn(entry).slice(0, 7);
  return {
    period, entries: [...moments, ...underway, ...open], moments, others: [...underway, ...open], sections: sections.filter(section => section.entries.length), months,
    reflections: notes.filter(item => covered.includes(item.month) && item.note).sort((a, b) => a.month.localeCompare(b.month)),
    writtenLater: moments.filter(entry => written(entry) > last).length,
    lookedBack: all.filter(entry => (happenedOn(entry) ?? "9").slice(0, 7) < first && first <= written(entry) && written(entry) <= last).length,
  };
}
/** How many of the moments were of each sort, milestones included. */
export function sorts(report: Report): { label: string; count: number }[] {
  const count = (...kinds: ArchiveEntry["kind"][]) => report.moments.filter(entry => !entry.extra.unsorted && kinds.includes(entry.kind)).length;
  return [{ label: "Did", count: count("Activity", "Intention", "Commitment") }, { label: "Reached", count: count("Achievement") }, { label: "Learned", count: count("Learning") }, { label: "Noticed", count: count("Reflection") }].filter(item => item.count);
}
const mostRepeated = 3;
/** Projects and skills that more than one moment had in common, the most frequent first. */
export function repeated(report: Report): { name: string; kind: "project" | "skill"; count: number }[] {
  const found = new Map<string, { name: string; kind: "project" | "skill"; count: number }>();
  const add = (kind: "project" | "skill", name: string) => { const key = `${kind} ${name.toLowerCase()}`; const known = found.get(key) ?? { name, kind, count: 0 }; found.set(key, { ...known, count: known.count + 1 }); };
  for (const entry of report.moments) { if (entry.project) add("project", entry.project); for (const skill of entry.extra.skills ?? []) add("skill", skill); }
  return [...found.values()].filter(item => item.count > 1).sort((a, b) => b.count - a.count).slice(0, mostRepeated);
}
/** A few plain facts about a period. The busiest month is the earliest one when several hold as much. */
export function highlights(report: Report): { moments: number; months: number; busiest: { month: string; count: number } | null; /** Several months held as much, so none held the most. */ tied: boolean } {
  const active = report.months.filter(item => item.count);
  const busiest = active.reduce<{ month: string; count: number } | null>((most, item) => most && most.count >= item.count ? most : item, null);
  return { moments: report.moments.length, months: active.length, busiest, tied: active.filter(item => item.count === busiest?.count).length > 1 };
}
/** The text that will be shared: only the chosen records, and no notes unless they were asked for. */
export function shareText(report: Report, chosen: ReadonlySet<string>, withNotes: boolean): string {
  const blocks = report.sections.map(section => ({ title: section.title, entries: section.entries.filter(entry => chosen.has(entry.id)) })).filter(section => section.entries.length)
    .map(section => [section.title, ...section.entries.map(entry => `• ${entry.title}${withNotes && entry.note ? `\n  ${entry.note.replace(/\n/g, "\n  ")}` : ""}`)].join("\n"));
  return [`My ${periodName(report.period)} in review`, ...blocks].join("\n\n");
}
