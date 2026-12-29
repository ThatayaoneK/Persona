import { documentedOn } from "../archive/days.ts";
import { addMonths, fromDateKey, toDateKey } from "../../lib/dates.ts";
import type { ArchiveEntry } from "@/types/entry";

export const reminderKinds = ["planning", "midMonth", "monthEnd", "milestones", "checkIn"] as const;
export type ReminderKind = (typeof reminderKinds)[number];
export type ReminderSettings = Record<ReminderKind, boolean> & {
  checkInEvery: "day" | "week"; weekday: number;
  /** Minutes after midnight. */
  time: number; quiet: boolean; quietFrom: number; quietUntil: number;
};
export const defaultReminders: ReminderSettings = { planning: false, midMonth: false, monthEnd: false, milestones: false, checkIn: false, checkInEvery: "week", weekday: 0, time: 18 * 60, quiet: false, quietFrom: 21 * 60, quietUntil: 8 * 60 };

export type Reminder = { key: string; kind: ReminderKind; title: string; detail: string; entryId?: string };

const minutes = (now: Date) => now.getHours() * 60 + now.getMinutes();
export function isQuiet(settings: ReminderSettings, now: Date): boolean {
  if (!settings.quiet || settings.quietFrom === settings.quietUntil) return false;
  const at = minutes(now);
  return settings.quietFrom < settings.quietUntil ? at >= settings.quietFrom && at < settings.quietUntil : at >= settings.quietFrom || at < settings.quietUntil;
}
const daysBetween = (from: string, to: string) => Math.round((fromDateKey(to).getTime() - fromDateKey(from).getTime()) / 86400000);
function addDays(key: string, days: number): string { const date = fromDateKey(key); date.setDate(date.getDate() + days); return toDateKey(date); }

/** Reminders to show now. Each has a key for its occasion, so dismissing one does not silence the next. */
export function dueReminders(settings: ReminderSettings, now: Date, entries: ArchiveEntry[], dismissed: string[]): Reminder[] {
  if (isQuiet(settings, now)) return [];
  const today = toDateKey(now);
  const month = today.slice(0, 7);
  // An occasion opens at the preferred time on its first day, and closes by itself.
  const open = (first: string, last: string) => today <= last && (today > first || (today === first && minutes(now) >= settings.time));
  const due: Reminder[] = [];
  if (settings.planning && open(`${month}-01`, `${month}-07`)) due.push({ key: `planning-${month}`, kind: "planning", title: "A new month", detail: "What would you like to make space for?" });
  if (settings.midMonth && open(`${month}-15`, `${month}-20`)) due.push({ key: `midMonth-${month}`, kind: "midMonth", title: "Halfway through the month", detail: "Pause for a moment. What has stood out so far?" });
  const lastDay = addDays(`${addMonths(month, 1)}-01`, -1);
  if (settings.monthEnd && open(addDays(lastDay, -2), lastDay)) due.push({ key: `monthEnd-${month}`, kind: "monthEnd", title: "Before the month closes", detail: "Look back on what mattered to you." });
  if (settings.milestones) for (const entry of entries) {
    if (!entry.targetDate || entry.status === "Completed" || entry.status === "Abandoned" || entry.status === "Paused") continue;
    if (!open(addDays(entry.targetDate, -3), entry.targetDate)) continue;
    const days = daysBetween(today, entry.targetDate);
    due.push({ key: `milestone-${entry.id}-${entry.targetDate}`, kind: "milestones", entryId: entry.id, title: entry.title, detail: `You hoped to reach this ${days === 0 ? "today" : days === 1 ? "tomorrow" : `in ${days} days`}.` });
  }
  if (settings.checkIn) {
    const first = settings.checkInEvery === "day" ? today : addDays(today, -((now.getDay() - settings.weekday + 7) % 7));
    const last = settings.checkInEvery === "day" ? today : addDays(first, 2);
    const captured = entries.some(entry => { const written = documentedOn(entry) || entry.date; return written >= first && written <= today; });
    if (open(first, last) && !captured) due.push({ key: `checkIn-${first}`, kind: "checkIn", title: "Anything worth keeping?", detail: "A moment, a thought, or something you noticed." });
  }
  return due.filter(reminder => !dismissed.includes(reminder.key));
}
