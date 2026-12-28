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
};
/** What the fields above start as. Backups and records from an older Persona do not have them. */
export const noDetails = { project: "", client: "", links: [] as string[], related: [] as string[] };
/** A recording, photo or file kept with an entry. A recording has no name, and a file has no duration. */
export type VoiceNote = { id: string; name: string; recordedAt: string; durationMs: number; mimeType: string };
/** The same, with its content. */
export type VoiceRecording = VoiceNote & { audio: Uint8Array };
/** What lists and search need to know about a recording, photo or file. */
export type KeptFile = Pick<VoiceNote, "name" | "mimeType">;
