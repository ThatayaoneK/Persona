import { inThread } from "../threads/thread.ts";
import type { ArchiveEntry } from "../../types/entry.ts";

export type GlanceMonth = { month: string; count: number; milestones: number };
export type GlanceYear = { year: string; count: number; months: GlanceMonth[]; milestones: ArchiveEntry[]; /** Threads that were moving that year, with the first and last month (0 to 11). */ threads: { id: string; title: string; from: number; to: number }[] };
/** Every year from the first to the last that holds something, newest first, so a quiet year is seen as part of the whole. */
export function glance(entries: ArchiveEntry[], threads: ArchiveEntry[]): GlanceYear[] {
  if (!entries.length) return [];
  const held = entries.map(entry => Number(entry.date.slice(0, 4)));
  const [first, last] = [Math.min(...held), Math.max(...held)];
  const stories = threads.map(thread => ({ thread, members: inThread(entries, thread.id) })).filter(({ members }) => members.length);
  return Array.from({ length: last - first + 1 }, (_, i) => String(last - i)).map(year => {
    const own = entries.filter(entry => entry.date.startsWith(year));
    const months = Array.from({ length: 12 }, (_, i) => {
      const month = `${year}-${String(i + 1).padStart(2, "0")}`;
      const inMonth = own.filter(entry => entry.date.startsWith(month));
      return { month, count: inMonth.length, milestones: inMonth.filter(entry => entry.extra.milestone).length };
    });
    const moving = stories.flatMap(({ thread, members }) => {
      const [start, end] = [members[0].date.slice(0, 7), members[members.length - 1].date.slice(0, 7)];
      if (start.slice(0, 4) > year || end.slice(0, 4) < year) return [];
      return [{ id: thread.id, title: thread.title, from: start.startsWith(year) ? Number(start.slice(5)) - 1 : 0, to: end.startsWith(year) ? Number(end.slice(5)) - 1 : 11 }];
    });
    return { year, count: own.length, months, milestones: own.filter(entry => entry.extra.milestone).sort((a, b) => a.date.localeCompare(b.date)), threads: moving };
  });
}
