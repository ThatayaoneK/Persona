import type { EntryFields } from "@/features/archive/changes";
import { maxLinks, toLink } from "@/features/archive/links";
import { todayKey } from "@/lib/dates";
import type { ArchiveEntry, EntryKind, EntryStatus } from "@/types/entry";

/** An entry while it is being written. */
export type Draft = Omit<EntryFields, "progress"> & { progress: string; /** A web address being typed. */ link: string };
export const toDraft = ({ id: _id, history: _history, updatedAt: _updatedAt, plannedMonths: _months, ...entry }: ArchiveEntry): Draft => ({ ...entry, progress: String(entry.progress), link: "" });

export const kindHints: Record<EntryKind, string> = {
  Interest: "Something you are curious about. An interest is not an unfinished task.",
  Intention: "A direction you would like to move in.",
  Commitment: "Something you have decided to follow through on.",
  Activity: "Something you did or are doing.",
  Achievement: "Something you reached, planned or not.",
  Reflection: "Something you noticed about yourself or your life.",
  Learning: "A skill, idea or lesson you are exploring.",
};
/** Something that already happened is done. Something ahead, or something to be done over time, is not. */
export function startingStatus(kind: EntryKind, date: string, unsorted?: boolean): Pick<EntryFields, "status" | "progress"> {
  const done = unsorted || kind === "Reflection" || ((kind === "Achievement" || kind === "Activity" || kind === "Learning") && date <= todayKey());
  return done ? { status: "Completed", progress: 100 } : { status: "Planned", progress: 0 };
}
/** Gives an unsorted entry its type. It gets the status that a new entry of that type would have. */
export const sortInto = (entry: ArchiveEntry, kind: EntryKind): Partial<EntryFields> => {
  const { unsorted: _unsorted, ...extra } = entry.extra;
  const status = startingStatus(kind, entry.date);
  return { kind, extra, ...status, completedDate: status.status === "Completed" ? entry.completedDate || entry.date : "" };
};
/** Things that happen over time can have a start and a target. Moments cannot. */
export const hasSchedule = (kind: EntryKind) => kind === "Intention" || kind === "Commitment" || kind === "Activity" || kind === "Learning";

/** Things that are finished on a day, which can be another than the day they are about. */
export const isFinishedOnADay = ({ kind, status, extra }: Pick<Draft, "kind" | "status" | "extra">) => status === "Completed" && kind !== "Reflection" && kind !== "Interest" && !extra.unsorted;

/** Status and progress follow each other. */
export const withStatus = (draft: Draft, status: EntryStatus): Partial<Draft> => ({ status, progress: status === "Completed" ? "100" : draft.progress === "100" ? "0" : draft.progress, ...finished(draft, status) });
/** Finishing something fills in today, where it can be seen and changed. */
const finished = (draft: Draft, status: EntryStatus): Partial<Draft> => status === "Completed" && !draft.completedDate && isFinishedOnADay({ ...draft, status }) ? { completedDate: draft.date > todayKey() ? draft.date : todayKey() } : {};
export function withProgress(draft: Draft, value: string): Partial<Draft> {
  const digits = value.replace(/\D/g, "").slice(0, 3);
  const percent = Number(digits);
  const status = percent === 100 ? "Completed" : draft.status === "Completed" || (draft.status === "Planned" && percent > 0) ? "In progress" : draft.status;
  return { progress: digits, status, ...finished(draft, status) };
}
/** Something that was finished on its own day stays so when that day is corrected. */
export const withDay = (draft: Draft, date: string): Partial<Draft> => draft.completedDate === draft.date ? { date, completedDate: date } : { date };
/** What a new status changes about a saved entry. */
export const statusChange = (entry: ArchiveEntry, status: EntryStatus, today: string): Pick<EntryFields, "status" | "progress" | "completedDate"> =>
  ({ status, progress: status === "Completed" ? 100 : entry.progress === 100 ? 0 : entry.progress, completedDate: status === "Completed" ? entry.completedDate || today : "" });
/** What is saved, or why it can't be. `completedOn` is used when it is completed and no day was kept for that yet. */
export function toFields({ link: typed, ...rest }: Draft, completedOn: string): EntryFields | string {
  const link = toLink(typed);
  if (typed.trim() && !link) return "The link you typed is not a full web address. Correct it or clear it, then save.";
  const links = link && !rest.links.includes(link) && rest.links.length < maxLinks ? [...rest.links, link] : rest.links;
  return { ...rest, links, project: rest.project.trim(), client: rest.client.trim(), title: rest.title.trim(), note: rest.note.trim(), progress: rest.progress ? Number(rest.progress) : 0, completedDate: rest.status === "Completed" ? rest.completedDate || completedOn : "" };
}
