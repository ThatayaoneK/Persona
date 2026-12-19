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
};
