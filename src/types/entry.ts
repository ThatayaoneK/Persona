export const entryKinds = ["Interest", "Intention", "Commitment", "Activity", "Achievement", "Reflection", "Learning"] as const;
export type EntryKind = (typeof entryKinds)[number];
export const entryStatuses = ["Planned", "In progress", "Completed", "Paused", "Abandoned"] as const;
export type EntryStatus = (typeof entryStatuses)[number];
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
};
/** A recording kept with an entry. */
export type VoiceNote = { id: string; recordedAt: string; durationMs: number; mimeType: string };
export type VoiceRecording = VoiceNote & { audio: Uint8Array };
