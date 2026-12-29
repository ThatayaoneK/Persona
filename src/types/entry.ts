export const entryKinds = ["Activity", "Achievement", "Learning", "Reflection", "Intention", "Commitment", "Interest"] as const;
export type EntryKind = (typeof entryKinds)[number];
/** What each kind is called wherever it is shown. Files that leave Persona keep the short names above. */
export const kindNames: Record<EntryKind, string> = {
  Activity: "Something I did", Achievement: "Something I reached", Learning: "Something I learned", Reflection: "Something I noticed",
  Intention: "Something I want to do", Commitment: "A commitment", Interest: "A curiosity",
};
export const entryStatuses = ["Planned", "In progress", "Completed", "Paused", "Abandoned"] as const;
export type EntryStatus = (typeof entryStatuses)[number];
/** What each status is called wherever it is shown. Stopping is a choice, not a failure. */
export const statusNames: Record<EntryStatus, string> = { Planned: "Planned", "In progress": "In progress", Completed: "Completed", Paused: "Paused", Abandoned: "Let go" };
export type Workspace = "Personal" | "Work";
export type HistoryItem = { id: string; date: string; text: string };
export type ArchiveEntry = {
  id: string;
  title: string;
  note: string;
  area: Workspace;
  kind: EntryKind;
  status: EntryStatus;
  progress: number;
  date: string;
  history: HistoryItem[];
  updatedAt: string;
  /** Optional dates are empty strings when not set. */
  startDate: string;
  targetDate: string;
  completedDate: string;
  /** Months this entry was planned for or carried into, as YYYY-MM. */
  plannedMonths: string[];
  /** Mostly for Work. Empty when not set. */
  project: string;
  client: string;
  /** Web addresses. */
  links: string[];
  /** Ids of entries this one is about. An id can point to an entry that was deleted since. */
  related: string[];
  extra: EntryExtra;
};
/** Things that are only true of some entries. What is not true is left out, and anything a newer Persona added is passed along. */
export type EntryExtra = {
  /** Kept without choosing a type. It is a finished record, and never something that waits to be done. Its kind is "Activity" until one is chosen. */
  unsorted?: true;
  /** A moment that mattered to the person, whatever its type. */
  milestone?: true;
  /** The life threads it belongs to, by id. An id can point to a thread that was deleted since. */
  threads?: string[];
  /** What the person practised or learned, in their own words. */
  skills?: string[];
  /** Never brought back as a memory. */
  quiet?: true;
  /** This record is a life thread itself. It is kept, synced and backed up like an entry, and never shown as one. */
  thread?: true;
  /** This record is the professional profile itself. There is one, kept like a life thread. */
  profile?: true;
  /** What was heard in its recording, as the person left it, so an entry can be compared with what was said. */
  transcript?: string;
  /** What the profile shows, by id. Only what the person ticked. An id can point to an entry that was deleted since. */
  include?: string[];
};
/** Life threads and the profile are kept as records, but they are not moments, so lists and counts leave them out. */
export const isMoment = (entry: Pick<ArchiveEntry, "extra">): boolean => !entry.extra.thread && !entry.extra.profile;
export const unsortedName = "Not sorted yet";
/** What an entry is called wherever its type is shown. */
export const kindOf = (entry: Pick<ArchiveEntry, "kind" | "extra">): string => entry.extra.unsorted ? unsortedName : kindNames[entry.kind];
/** One order for the parts, whichever device or account they came from, so two can be compared. */
export const tidyExtra = (extra: EntryExtra): EntryExtra => Object.fromEntries(Object.entries(extra).filter(([, value]) => value !== undefined && !(Array.isArray(value) && !value.length)).sort(([a], [b]) => a < b ? -1 : 1));
/** What the fields above start as. Backups and records from an older Persona do not have them. */
export const noDetails = { project: "", client: "", links: [] as string[], related: [] as string[], extra: {} as EntryExtra };
/** A recording, photo or file kept with an entry. A recording has no name, and a file has no duration. */
export type VoiceNote = { id: string; name: string; recordedAt: string; durationMs: number; mimeType: string };
/** The same, with its content. */
export type VoiceRecording = VoiceNote & { audio: Uint8Array };
/** What lists and search need to know about a recording, photo or file. */
export type KeptFile = Pick<VoiceNote, "name" | "mimeType">;
