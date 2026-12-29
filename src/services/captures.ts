import type { ArchiveDatabase } from "@/types/database";
import { finishSpeech, speechType } from "../features/voice/speechAudio.ts";
import type { VoiceRecording } from "../types/entry.ts";
import { dropDraftFiles, transaction } from "./database.ts";

/** A recording or file of an entry that is not saved yet. */
export type DraftFile = VoiceRecording & { transcript: string; /** False when only its words should be saved. */ keep: boolean };
type Row = { id: string; name: string; recordedAt: string; durationMs: number; mimeType: string; audio: Uint8Array; live: string; transcript: string; keep: number };

/** Pieces arrive every few seconds. After this long without one, the recording was cut off, for example because Persona was closed. */
export const interruptedAfterMs = 20_000;
const now = () => new Date().toISOString();

function join(pieces: Uint8Array[]): Uint8Array {
  const all = new Uint8Array(pieces.reduce((size, piece) => size + piece.length, 0));
  let at = 0;
  for (const piece of pieces) { all.set(piece, at); at += piece.length; }
  return all;
}
/** Makes one playable recording of what was heard. */
export const wholeRecording = (pieces: Uint8Array[], mimeType: string): Uint8Array => { const all = join(pieces); return mimeType === speechType ? finishSpeech(all) : all; };

export const keepDraftFile = (db: ArchiveDatabase, draft: string, file: DraftFile) => transaction(db, () => writeFile(db, draft, file));
async function writeFile(db: ArchiveDatabase, draft: string, { id, name, recordedAt, durationMs, mimeType, audio, transcript, keep }: DraftFile) {
  await db.runAsync("DELETE FROM draft_pieces WHERE file_id = ?", id);
  await db.runAsync(`INSERT INTO draft_files (id, draft, name, recorded_at, duration_ms, mime_type, audio, transcript, keep) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET duration_ms = excluded.duration_ms, audio = excluded.audio, live = '', transcript = excluded.transcript, keep = excluded.keep`, id, draft, name, recordedAt, durationMs, mimeType, audio, transcript, keep ? 1 : 0);
}
/** Makes room for a recording before the first word, so nothing depends on it ending well. */
export const beginRecording = (db: ArchiveDatabase, draft: string, { id, recordedAt, mimeType }: Pick<VoiceRecording, "id" | "recordedAt" | "mimeType">) => transaction(db, async () => {
  await db.runAsync("INSERT INTO draft_files (id, draft, name, recorded_at, duration_ms, mime_type, audio, live) VALUES (?, ?, '', ?, 0, ?, x'', ?)", id, draft, recordedAt, mimeType, now()); // A browser's SQLite takes an empty value for none at all, so it is written out.
});
export const keepPiece = (db: ArchiveDatabase, id: string, n: number, data: Uint8Array, durationMs: number) => transaction(db, async () => {
  // Nothing is written for a recording that was let go meanwhile.
  const { changes } = await db.runAsync("UPDATE draft_files SET duration_ms = ?, live = ? WHERE id = ? AND live <> ''", durationMs, now(), id);
  if (changes) await db.runAsync("INSERT INTO draft_pieces (file_id, n, data) VALUES (?, ?, ?) ON CONFLICT DO NOTHING", id, n, data);
});
/** What was kept for a form. A recording that was cut off is made whole first, up to its last piece. One that is still being made in another tab is left alone. */
export const listDraftFiles = (db: ArchiveDatabase, draft: string): Promise<DraftFile[]> => transaction(db, async () => {
  const rows = await db.getAllAsync<Row>("SELECT id, name, recorded_at AS recordedAt, duration_ms AS durationMs, mime_type AS mimeType, audio, live, transcript, keep FROM draft_files WHERE draft = ? ORDER BY recorded_at", draft);
  const files: DraftFile[] = [];
  for (const { live, keep, ...row } of rows) {
    const file: DraftFile = { ...row, keep: keep === 1 };
    if (live) {
      if (Date.now() - Date.parse(live) < interruptedAfterMs) continue;
      const pieces = await db.getAllAsync<{ data: Uint8Array }>("SELECT data FROM draft_pieces WHERE file_id = ? ORDER BY n", row.id);
      if (!pieces.length) { await db.runAsync("DELETE FROM draft_files WHERE id = ?", row.id); continue; }
      file.audio = wholeRecording(pieces.map(piece => piece.data), row.mimeType);
      await writeFile(db, draft, file);
    }
    files.push(file);
  }
  return files;
});
export const keepTranscript = (db: ArchiveDatabase, id: string, transcript: string, keep: boolean) => transaction(db, async () => { await db.runAsync("UPDATE draft_files SET transcript = ?, keep = ? WHERE id = ?", transcript, keep ? 1 : 0, id); });
export const removeDraftFile = (db: ArchiveDatabase, id: string) => transaction(db, async () => {
  await db.runAsync("DELETE FROM draft_pieces WHERE file_id = ?", id);
  await db.runAsync("DELETE FROM draft_files WHERE id = ?", id);
});
export const clearDraftFiles = (db: ArchiveDatabase, draft: string) => transaction(db, () => dropDraftFiles(db, draft));

export const moveDraftFiles = (db: ArchiveDatabase, from: string, to: string) => transaction(db, async () => { await db.runAsync("UPDATE draft_files SET draft = ? WHERE draft = ?", to, from); });
/** Which of these are already part of another entry, for example because the same form was open in two tabs and saved in both. */
export async function savedElsewhere(db: ArchiveDatabase, ids: string[], entryId: string): Promise<string[]> {
  const taken: string[] = [];
  for (const id of ids) if (await db.getFirstAsync("SELECT id FROM voice_entries WHERE id = ? AND entry_id <> ?", id, entryId)) taken.push(id);
  return taken;
}

export type UnsavedDraft = { draft: string; recordings: number; files: number; latest: string };
/** The forms that still hold something unsaved, newest first. */
export async function listUnsavedDrafts(db: ArchiveDatabase): Promise<UnsavedDraft[]> {
  const rows = await db.getAllAsync<UnsavedDraft & { live: string }>("SELECT draft, sum(name = '') AS recordings, sum(name <> '') AS files, max(recorded_at) AS latest, max(live) AS live FROM draft_files GROUP BY draft ORDER BY latest DESC");
  // One that is being recorded this moment is not left behind.
  return rows.filter(row => !row.live || Date.now() - Date.parse(row.live) >= interruptedAfterMs).map(({ draft, recordings, files, latest }) => ({ draft, recordings, files, latest }));
}
