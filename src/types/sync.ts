import type { ArchiveEntry, VoiceNote, VoiceRecording } from "./entry";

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
/** What the account knows about a voice note or file. Its content travels separately. */
export type RemoteVoiceNote = VoiceNote & { entryId: string; deleted: boolean };
export type VoiceTransport = {
  list: () => Promise<RemoteVoiceNote[]>;
  /** False when the account refused this recording, for example because it is too large. */
  upload: (note: VoiceRecording & { entryId: string }) => Promise<boolean>;
  /** Null when the audio is not there. */
  download: (id: string) => Promise<Uint8Array | null>;
  remove: (ids: string[]) => Promise<void>;
};
/** The account's side of sync. */
export type Transport = {
  /** `format` is 2 when the account can keep names of files and every field of an entry but `extra`, and 3 when it keeps that too. */
  pull: (since: number) => Promise<{ format?: number; more: boolean; changes: RemoteChange[] }>;
  push: (changes: OutgoingChange[]) => Promise<PushResult[]>;
  voice: VoiceTransport;
};
