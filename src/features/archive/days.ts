import { monthOf } from "../../lib/dates.ts";
import type { ArchiveEntry } from "@/types/entry";

/** What is noticed, is a curiosity or has no type yet simply belongs to its day. Its status says nothing about when it was. */
const isJustADay = (entry: ArchiveEntry) => !!entry.extra.unsorted || entry.kind === "Interest" || entry.kind === "Reflection";
/** The one day an entry is counted on: when it was finished, or the day it is about. An entry that is not finished has not happened yet. */
export function happenedOn(entry: ArchiveEntry): string | null {
  if (isJustADay(entry)) return entry.date;
  if (entry.status !== "Completed") return null;
  return entry.completedDate > entry.date ? entry.completedDate : entry.date;
}
/** The day an entry was written down, which its history begins with. This can be long after it happened. */
export const documentedOn = (entry: ArchiveEntry): string => entry.history.at(-1)?.date ?? "";

/** How an entry belongs to a stretch of months. Only what `happened` is counted there. */
export type Place = "happened" | "underway" | "open";
export function placeIn(entry: ArchiveEntry, first: string, last: string): Place | null {
  const inside = (value: string) => !!value && first <= monthOf(value) && monthOf(value) <= last;
  const day = happenedOn(entry);
  if (day && inside(day)) return "happened";
  // Something finished before then no longer belonged to it, whatever it had been planned for.
  if (isJustADay(entry) || (day && monthOf(day) < first)) return null;
  const from = monthOf(entry.startDate || entry.date);
  const doing = entry.kind === "Activity" || entry.kind === "Learning";
  // It was going on when it had begun, and either still is or was finished later.
  if ((day || entry.status === "In progress") && from <= last && (entry.startDate || (inside(entry.date) && (doing || !day)))) return "underway";
  const spans = !!entry.targetDate && from <= last && first <= monthOf(entry.targetDate);
  if (!spans && !inside(entry.date) && !entry.plannedMonths.some(inside)) return null;
  return entry.status === "In progress" ? "underway" : "open";
}
