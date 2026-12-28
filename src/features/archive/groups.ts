import { groupByMonth, type MonthNote } from "./filters.ts";
import { isUnfinished } from "../monthly/plan.ts";
import { monthLabel } from "../../lib/dates.ts";
import type { ArchiveEntry } from "../../types/entry.ts";

export type Group = { key: string; title: string; entries: ArchiveEntry[]; /** How many are not finished. */ open: number; reflection?: string; /** How many to show until the group is opened. */ shortTo?: number };
const shownForProject = 5;
/** A curiosity or something noticed is never unfinished. */
export const isOpen = (entry: ArchiveEntry) => isUnfinished(entry) && entry.kind !== "Interest" && entry.kind !== "Reflection";

/** Each main list answers its own question: what is still open in Personal, how each project stands in Work, and what happened when in Timeline. */
export function groupFor(screen: "Personal" | "Work" | "Timeline", entries: ArchiveEntry[], reflections: MonthNote[], filtering: boolean): Group[] {
  const byMonth = (list: ArchiveEntry[]): Group[] => groupByMonth(list, reflections).map(group => ({ key: group.month, title: monthLabel(group.month), entries: group.entries, open: 0, reflection: group.reflection }));
  if (screen === "Work") {
    const projects = new Map<string, ArchiveEntry[]>();
    for (const entry of entries) projects.set(entry.project, [...(projects.get(entry.project) ?? []), entry]);
    const groups = [...projects].map(([project, list]): Group => ({ key: `project ${project}`, title: project || (projects.size > 1 ? "Outside a project" : "All work"), entries: list, open: list.filter(isOpen).length, shortTo: filtering || projects.size === 1 ? undefined : shownForProject }));
    // Entries arrive newest first, so within each half the project touched last stays first.
    const rank = (group: Group) => group.key === "project " ? 2 : group.open ? 0 : 1;
    return groups.sort((a, b) => rank(a) - rank(b));
  }
  if (screen === "Timeline" || filtering) return byMonth(entries);
  const open = entries.filter(isOpen);
  return [...(open.length ? [{ key: "open", title: "Still open", entries: open, open: open.length }] : []), ...byMonth(entries.filter(entry => !isOpen(entry)))];
}
