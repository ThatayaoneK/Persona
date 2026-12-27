import type { ArchiveEntry } from "./entry";

/** Records as they travel between devices. History runs oldest first. */
export type EntryChange = ArchiveEntry & { type: "entry"; version: number; changeId: string; deleted: boolean };
export type ReflectionChange = { type: "reflection"; /** The month. */ id: string; version: number; changeId: string; deleted: boolean; note: string; updatedAt: string };
export type RemoteChange = EntryChange | ReflectionChange;
export type OutgoingChange =
  | (Omit<EntryChange, "version"> & { baseVersion: number })
  | (Omit<ReflectionChange, "version"> & { baseVersion: number })
  | { type: "entry"; id: string; changeId: string; deleted: true; baseVersion: number };
export type PushResult = { type: RemoteChange["type"]; id: string } & (
  | { status: "applied"; version: number }
  | { status: "conflict"; current: RemoteChange }
  | { status: "rejected"; reason: string });
/** The account's side of sync. */
export type Transport = {
  pull: (since: number) => Promise<{ more: boolean; changes: RemoteChange[] }>;
  push: (changes: OutgoingChange[]) => Promise<PushResult[]>;
};
