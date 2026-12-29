import type { ArchiveDatabase } from "@/types/database";
import type { Backup, Reflection } from "@/features/export/backup";
import type { EntryChange, ReflectionChange } from "@/types/sync";
import { tidyExtra, type ArchiveEntry, type EntryExtra, type HistoryItem, type KeptFile, type VoiceNote, type VoiceRecording } from "../types/entry.ts";

export type MonthlyReflection = { id: string; month: string; note: string; updatedAt: string };
type EntryRow = Omit<ArchiveEntry, "history" | "updatedAt" | "startDate" | "targetDate" | "completedDate" | "plannedMonths" | "links" | "related" | "extra"> & { links: string; related: string; extra: string; updated_at: string; start_date: string; target_date: string; completed_date: string };

/** Each step runs once, in order. Never edit a released step: add a new one, so existing archives upgrade in place. */
export const migrations = [
  `CREATE TABLE IF NOT EXISTS entries (
     id TEXT PRIMARY KEY NOT NULL, title TEXT NOT NULL, note TEXT NOT NULL DEFAULT '',
     area TEXT NOT NULL, kind TEXT NOT NULL, status TEXT NOT NULL, progress INTEGER NOT NULL DEFAULT 0,
     date TEXT NOT NULL, updated_at TEXT NOT NULL, sync_state TEXT NOT NULL DEFAULT 'local_only'
   );
   CREATE TABLE IF NOT EXISTS activity_updates (
     id TEXT PRIMARY KEY NOT NULL, entry_id TEXT NOT NULL REFERENCES entries(id) ON DELETE CASCADE,
     date TEXT NOT NULL, text TEXT NOT NULL
   );
   CREATE TABLE IF NOT EXISTS monthly_reflections (
     id TEXT PRIMARY KEY NOT NULL, month TEXT NOT NULL UNIQUE, note TEXT NOT NULL, updated_at TEXT NOT NULL
   );`,
  `ALTER TABLE entries ADD COLUMN start_date TEXT NOT NULL DEFAULT '';
   ALTER TABLE entries ADD COLUMN target_date TEXT NOT NULL DEFAULT '';
   ALTER TABLE entries ADD COLUMN completed_date TEXT NOT NULL DEFAULT '';
   CREATE TABLE month_plans (
     entry_id TEXT NOT NULL REFERENCES entries(id) ON DELETE CASCADE, month TEXT NOT NULL,
     PRIMARY KEY (entry_id, month)
   );`,
  `CREATE TABLE voice_entries (
     id TEXT PRIMARY KEY NOT NULL, entry_id TEXT NOT NULL REFERENCES entries(id) ON DELETE CASCADE,
     recorded_at TEXT NOT NULL, duration_ms INTEGER NOT NULL, mime_type TEXT NOT NULL, audio BLOB NOT NULL
   );
   CREATE INDEX voice_entries_entry ON voice_entries (entry_id);`,
  "CREATE TABLE settings (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);",
  // sync_state is 'synced' or 'local_only' (has changes to send). change_id names the latest local change, sent_id the
  // latest one sent, and server_version the version it was based on. conflict holds another device's version, as JSON.
  `ALTER TABLE entries ADD COLUMN server_version INTEGER NOT NULL DEFAULT 0;
   ALTER TABLE entries ADD COLUMN change_id TEXT NOT NULL DEFAULT '';
   ALTER TABLE entries ADD COLUMN sent_id TEXT NOT NULL DEFAULT '';
   ALTER TABLE entries ADD COLUMN conflict TEXT NOT NULL DEFAULT '';
   UPDATE entries SET sync_state = 'local_only', change_id = lower(hex(randomblob(16)));
   ALTER TABLE monthly_reflections ADD COLUMN sync_state TEXT NOT NULL DEFAULT 'local_only';
   ALTER TABLE monthly_reflections ADD COLUMN server_version INTEGER NOT NULL DEFAULT 0;
   ALTER TABLE monthly_reflections ADD COLUMN change_id TEXT NOT NULL DEFAULT '';
   ALTER TABLE monthly_reflections ADD COLUMN sent_id TEXT NOT NULL DEFAULT '';
   ALTER TABLE monthly_reflections ADD COLUMN conflict TEXT NOT NULL DEFAULT '';
   UPDATE monthly_reflections SET change_id = lower(hex(randomblob(16)));
   CREATE TABLE deleted_entries (
     id TEXT PRIMARY KEY NOT NULL, server_version INTEGER NOT NULL, change_id TEXT NOT NULL, sent_id TEXT NOT NULL
   );`,
  // uploaded: 0 never sent, 1 may have been sent, 2 in the account. Empty audio means it has not arrived from the account yet.
  // deleted_voice.with_entry marks recordings that went because their whole entry was deleted.
  `ALTER TABLE voice_entries ADD COLUMN uploaded INTEGER NOT NULL DEFAULT 0;
   CREATE TABLE deleted_voice (id TEXT PRIMARY KEY NOT NULL, entry_id TEXT NOT NULL, with_entry INTEGER NOT NULL);`,
  // links and related are JSON lists. voice_entries also keeps photos and files, which have a name.
  `ALTER TABLE entries ADD COLUMN project TEXT NOT NULL DEFAULT '';
   ALTER TABLE entries ADD COLUMN client TEXT NOT NULL DEFAULT '';
   ALTER TABLE entries ADD COLUMN links TEXT NOT NULL DEFAULT '[]';
   ALTER TABLE entries ADD COLUMN related TEXT NOT NULL DEFAULT '[]';
   ALTER TABLE voice_entries ADD COLUMN name TEXT NOT NULL DEFAULT '';`,
  // extra is a JSON object with what is only true of some entries.
  "ALTER TABLE entries ADD COLUMN extra TEXT NOT NULL DEFAULT '{}';",
  // Recordings and files that belong to something that is still being written, kept on this device only. draft names the
  // form they are in. A recording arrives in pieces while someone speaks, and live is when its last piece came, or empty
  // once it is whole. keep is 0 when only the words of a recording should be saved.
  `CREATE TABLE draft_files (
     id TEXT PRIMARY KEY NOT NULL, draft TEXT NOT NULL, name TEXT NOT NULL, recorded_at TEXT NOT NULL,
     duration_ms INTEGER NOT NULL, mime_type TEXT NOT NULL, audio BLOB NOT NULL, live TEXT NOT NULL DEFAULT '',
     transcript TEXT NOT NULL DEFAULT '', keep INTEGER NOT NULL DEFAULT 1
   );
   CREATE INDEX draft_files_draft ON draft_files (draft);
   CREATE TABLE draft_pieces (
     file_id TEXT NOT NULL REFERENCES draft_files(id) ON DELETE CASCADE, n INTEGER NOT NULL, data BLOB NOT NULL,
     PRIMARY KEY (file_id, n)
   );`,
];
/** A fresh change_id, made by SQLite. */
export const newChange = "lower(hex(randomblob(16)))";

let queue: Promise<unknown> = Promise.resolve();
/** Runs database work one piece at a time. Everything shares one connection, so a write made during another's transaction would join it. */
function inTurn<T>(work: () => Promise<T>): Promise<T> {
  const turn = queue.then(work);
  queue = turn.catch(() => undefined);
  return turn;
}
/** Makes a group of writes all or nothing. Never call it from inside another one. */
export function transaction<T>(db: ArchiveDatabase, work: () => Promise<T>): Promise<T> {
  return inTurn(async () => {
    let result: { value: T } | undefined;
    await db.withTransactionAsync(async () => { result = { value: await work() }; });
    return result!.value;
  });
}

const listeners = new Set<() => void>();
/** Calls back after something the person did changed the archive. Returns a function that stops it. */
export function onArchiveChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
async function change<T>(db: ArchiveDatabase, work: () => Promise<T>): Promise<T> {
  const result = await transaction(db, work);
  for (const listener of listeners) listener();
  return result;
}

/** The archive was already used by a newer Persona, for example in a tab that still runs an older copy of the website. */
export class NewerArchiveError extends Error {}

/** Opens a new archive, or brings an older one up to date. Tests use `latest` to make an archive as an older Persona left it. */
export async function initializeDatabase(db: ArchiveDatabase, latest = migrations.length) {
  await db.execAsync("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
  const version = (await db.getFirstAsync<{ user_version: number }>("PRAGMA user_version"))?.user_version ?? 0;
  // Writing to it without knowing its newer parts could lose some of them.
  if (version > migrations.length) throw new NewerArchiveError("This archive was used by a newer version of Persona.");
  for (let step = version; step < latest; step++) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(migrations[step]);
      await db.execAsync(`PRAGMA user_version = ${step + 1}`);
    });
  }
}

const entryColumns = "id, title, note, area, kind, status, progress, date, updated_at, start_date, target_date, completed_date, project, client, links, related, extra";
function toEntry({ links, related, extra, updated_at, start_date, target_date, completed_date, ...row }: EntryRow, history: HistoryItem[], plannedMonths: string[]): ArchiveEntry {
  return { ...row, links: JSON.parse(links) as string[], related: JSON.parse(related) as string[], extra: tidyExtra(JSON.parse(extra) as EntryExtra), updatedAt: updated_at, startDate: start_date, targetDate: target_date, completedDate: completed_date, history, plannedMonths };
}
function groupBy<T, V>(items: T[], key: (item: T) => string, value: (item: T) => V): Map<string, V[]> {
  const groups = new Map<string, V[]>();
  for (const item of items) { const list = groups.get(key(item)); if (list) list.push(value(item)); else groups.set(key(item), [value(item)]); }
  return groups;
}

/** All entries, newest first, each with its history newest first. */
export async function listEntries(db: ArchiveDatabase): Promise<ArchiveEntry[]> {
  const rows = await db.getAllAsync<EntryRow>(`SELECT ${entryColumns} FROM entries ORDER BY date DESC, updated_at DESC`);
  const updates = await db.getAllAsync<HistoryItem & { entry_id: string }>("SELECT id, entry_id, date, text FROM activity_updates ORDER BY date DESC, rowid DESC");
  const plans = await db.getAllAsync<{ entry_id: string; month: string }>("SELECT entry_id, month FROM month_plans ORDER BY month");
  const histories = groupBy(updates, item => item.entry_id, ({ id, date, text }): HistoryItem => ({ id, date, text }));
  const months = groupBy(plans, item => item.entry_id, item => item.month);
  return rows.map(row => toEntry(row, histories.get(row.id) ?? [], months.get(row.id) ?? []));
}

export async function getEntry(db: ArchiveDatabase, id: string): Promise<ArchiveEntry | null> {
  const row = await db.getFirstAsync<EntryRow>(`SELECT ${entryColumns} FROM entries WHERE id = ?`, id);
  if (!row) return null;
  const history = await db.getAllAsync<HistoryItem>("SELECT id, date, text FROM activity_updates WHERE entry_id = ? ORDER BY date DESC, rowid DESC", id);
  const plans = await db.getAllAsync<{ month: string }>("SELECT month FROM month_plans WHERE entry_id = ? ORDER BY month", id);
  return toEntry(row, history, plans.map(item => item.month));
}

/** `draft` names the form this was written in. Its unsaved copies go in the same step, so the same words are never saved twice. */
export type VoiceChanges = { added: VoiceRecording[]; removedIds: string[]; draft?: { words: string; files: string } };

/** Another tab changed the record after this one read it. `now` is what it holds, to save over it knowingly. */
export class ChangedElsewhereError extends Error {
  now: string;
  constructor(now: string) { super("This record was changed in another tab."); this.now = now; }
}
const isUnsent = async (db: ArchiveDatabase, table: "entries" | "monthly_reflections", key: "id" | "month", value: string) =>
  (await db.getFirstAsync<{ sync_state: string }>(`SELECT sync_state FROM ${table} WHERE ${key} = ?`, value))?.sync_state !== "synced";

/**
 * Saves an entry and appends to its history, all or nothing. Existing history is never rewritten.
 * `basedOn` is the change_id of the version the person was editing. If another device's version arrived since, both are kept for them to choose.
 * A change made in another tab of this browser is reported first, and nothing is saved.
 */
export async function saveEntry(db: ArchiveDatabase, entry: ArchiveEntry, updates: HistoryItem[], voice: VoiceChanges = { added: [], removedIds: [] }, basedOn?: string) {
  await change(db, async () => {
    const other = basedOn === undefined ? null : await readEntryChange(db, entry.id);
    if (other && other.changeId !== basedOn && await isUnsent(db, "entries", "id", entry.id)) throw new ChangedElsewhereError(other.changeId);
    await writeEntry(db, entry, updates, voice);
    if (voice.draft) { await dropDraftFiles(db, voice.draft.files); await writeSetting(db, voice.draft.words, ""); }
    if (other && other.version > 0 && other.changeId !== basedOn) await db.runAsync("UPDATE entries SET conflict = ? WHERE id = ?", JSON.stringify(other), entry.id);
  });
}
/** An entry as it travels between devices. */
export async function readEntryChange(db: ArchiveDatabase, id: string): Promise<EntryChange | null> {
  const entry = await getEntry(db, id);
  const row = await db.getFirstAsync<{ server_version: number; change_id: string }>("SELECT server_version, change_id FROM entries WHERE id = ?", id);
  if (!entry || !row) return null;
  return { ...entry, type: "entry", version: row.server_version, changeId: row.change_id, deleted: false, history: await db.getAllAsync<HistoryItem>("SELECT id, date, text FROM activity_updates WHERE entry_id = ? ORDER BY rowid", id) };
}
export async function writeEntry(db: ArchiveDatabase, entry: ArchiveEntry, updates: HistoryItem[], voice: VoiceChanges) {
  await db.runAsync(
    `INSERT INTO entries (${entryColumns}, sync_state, change_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'local_only', ${newChange})
     ON CONFLICT(id) DO UPDATE SET title=excluded.title, note=excluded.note, area=excluded.area,
     kind=excluded.kind, status=excluded.status, progress=excluded.progress, date=excluded.date,
     updated_at=excluded.updated_at, start_date=excluded.start_date, target_date=excluded.target_date,
     completed_date=excluded.completed_date, project=excluded.project, client=excluded.client,
     links=excluded.links, related=excluded.related, extra=excluded.extra, sync_state='local_only', change_id=excluded.change_id`,
    entry.id, entry.title, entry.note, entry.area, entry.kind, entry.status,
    entry.progress, entry.date, entry.updatedAt, entry.startDate, entry.targetDate, entry.completedDate,
    entry.project, entry.client, JSON.stringify(entry.links), JSON.stringify(entry.related), JSON.stringify(tidyExtra(entry.extra)),
  );
  // An entry brought back after it was deleted continues from the deleted version.
  await db.runAsync("UPDATE entries SET (server_version, sent_id) = (SELECT server_version, sent_id FROM deleted_entries d WHERE d.id = entries.id) WHERE id = ? AND id IN (SELECT id FROM deleted_entries)", entry.id);
  await db.runAsync("DELETE FROM deleted_entries WHERE id = ?", entry.id);
  for (const month of entry.plannedMonths) await addPlannedMonth(db, entry.id, month);
  for (const note of voice.added) {
    // Saving again after an uncertain failure must not trip over what did arrive the first time.
    if (!await db.getFirstAsync("SELECT id FROM voice_entries WHERE id = ? AND entry_id = ?", note.id, entry.id)) await addVoice(db, entry.id, note);
  }
  for (const id of voice.removedIds) await db.runAsync("INSERT INTO deleted_voice (id, entry_id, with_entry) SELECT id, entry_id, 0 FROM voice_entries WHERE id = ? AND entry_id = ? AND uploaded > 0", id, entry.id);
  for (const id of voice.removedIds) await db.runAsync("DELETE FROM voice_entries WHERE id = ? AND entry_id = ?", id, entry.id);
  await addUpdates(db, entry.id, updates);
}
/** Takes the unsaved files of a form away. For use inside a transaction. */
export async function dropDraftFiles(db: ArchiveDatabase, draft: string): Promise<void> {
  await db.runAsync("DELETE FROM draft_pieces WHERE file_id IN (SELECT id FROM draft_files WHERE draft = ?)", draft);
  await db.runAsync("DELETE FROM draft_files WHERE draft = ?", draft);
}
async function addVoice(db: ArchiveDatabase, entryId: string, note: VoiceRecording) {
  await db.runAsync("DELETE FROM deleted_voice WHERE id = ?", note.id);
  await db.runAsync("INSERT INTO voice_entries (id, entry_id, name, recorded_at, duration_ms, mime_type, audio) VALUES (?, ?, ?, ?, ?, ?, ?)", note.id, entryId, note.name, note.recordedAt, note.durationMs, note.mimeType, note.audio);
}
export async function addPlannedMonth(db: ArchiveDatabase, id: string, month: string) {
  await db.runAsync("INSERT INTO month_plans (entry_id, month) VALUES (?, ?) ON CONFLICT DO NOTHING", id, month);
}
export async function addUpdates(db: ArchiveDatabase, id: string, updates: HistoryItem[]) {
  for (const update of updates) await db.runAsync("INSERT INTO activity_updates (id, entry_id, date, text) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO NOTHING", update.id, id, update.date, update.text);
}

/** Brings entries into another month. They stay the same records, with their history, and also stay in the earlier month. */
export async function carryForward(db: ArchiveDatabase, items: { id: string; update: HistoryItem }[], month: string): Promise<void> {
  await change(db, async () => {
    for (const { id, update } of items) {
      await addPlannedMonth(db, id, month);
      await addUpdates(db, id, [update]);
      await db.runAsync(`UPDATE entries SET updated_at = ?, sync_state = 'local_only', change_id = ${newChange} WHERE id = ?`, new Date().toISOString(), id);
    }
  });
}

export async function deleteEntry(db: ArchiveDatabase, id: string): Promise<void> {
  await change(db, async () => {
    // Remembers the deletion only when the entry may already be in the account, so other devices can be told.
    await db.runAsync(`INSERT INTO deleted_entries (id, server_version, change_id, sent_id) SELECT id, server_version, ${newChange}, sent_id FROM entries WHERE id = ? AND (server_version > 0 OR sent_id <> '')`, id);
    await db.runAsync("INSERT INTO deleted_voice (id, entry_id, with_entry) SELECT id, entry_id, 1 FROM voice_entries WHERE entry_id = ? AND uploaded > 0", id);
    await removeEntry(db, id);
  });
}
/** Takes an entry off this device without telling the account. */
export async function removeEntry(db: ArchiveDatabase, id: string): Promise<void> {
  await db.runAsync("DELETE FROM activity_updates WHERE entry_id = ?", id);
  await db.runAsync("DELETE FROM month_plans WHERE entry_id = ?", id);
  await db.runAsync("DELETE FROM voice_entries WHERE entry_id = ?", id);
  await db.runAsync("DELETE FROM entries WHERE id = ?", id);
}

/** Recordings and files that are known here but whose content has not arrived from the account yet. */
export async function countMissingAudio(db: ArchiveDatabase): Promise<number> {
  return (await db.getFirstAsync<{ n: number }>("SELECT count(*) AS n FROM voice_entries WHERE length(audio) = 0"))?.n ?? 0;
}
/** Recordings and files by the entry they belong to, without their content. A recording has no name. */
export async function listFiles(db: ArchiveDatabase): Promise<ReadonlyMap<string, KeptFile[]>> {
  const rows = await db.getAllAsync<KeptFile & { entry_id: string }>("SELECT entry_id, name, mime_type AS mimeType FROM voice_entries ORDER BY recorded_at");
  return groupBy(rows, row => row.entry_id, ({ name, mimeType }): KeptFile => ({ name, mimeType }));
}
/** How many recordings and files each entry has. */
export async function countFiles(db: ArchiveDatabase): Promise<ReadonlyMap<string, number>> {
  return new Map((await db.getAllAsync<{ id: string; n: number }>("SELECT entry_id AS id, count(*) AS n FROM voice_entries GROUP BY entry_id")).map(row => [row.id, row.n]));
}
export type EntryPhoto = VoiceNote & { entryId: string };
/** Every photo that is here, oldest first, without its content. */
export async function listPhotos(db: ArchiveDatabase): Promise<EntryPhoto[]> {
  return db.getAllAsync<EntryPhoto>("SELECT v.id, v.entry_id AS entryId, v.name, v.recorded_at AS recordedAt, v.duration_ms AS durationMs, v.mime_type AS mimeType FROM voice_entries v JOIN entries e ON e.id = v.entry_id WHERE v.mime_type LIKE 'image/%' AND length(v.audio) > 0 ORDER BY e.date, v.recorded_at");
}
/** Years in which something happened, finished or was reflected on. */
export async function listRecordYears(db: ArchiveDatabase): Promise<string[]> {
  const entries = `entries WHERE extra NOT LIKE '%"thread":true%' AND extra NOT LIKE '%"profile":true%'`;
  return (await db.getAllAsync<{ year: string }>(`SELECT substr(date, 1, 4) AS year FROM ${entries} UNION SELECT substr(completed_date, 1, 4) FROM ${entries} AND completed_date <> '' UNION SELECT substr(month, 1, 4) FROM monthly_reflections WHERE note <> ''`)).map(row => row.year);
}
/** Recordings and files kept with an entry, without their content, which can be large. */
export async function listVoiceNotes(db: ArchiveDatabase, entryId: string): Promise<VoiceNote[]> {
  return db.getAllAsync<VoiceNote>("SELECT id, name, recorded_at AS recordedAt, duration_ms AS durationMs, mime_type AS mimeType FROM voice_entries WHERE entry_id = ? ORDER BY recorded_at", entryId);
}
export async function getVoiceAudio(db: ArchiveDatabase, id: string): Promise<Uint8Array | null> {
  return (await db.getFirstAsync<{ audio: Uint8Array }>("SELECT audio FROM voice_entries WHERE id = ?", id))?.audio ?? null;
}

/** `basedOn` is the saved text the person started from. If another device's words arrived since, both are kept for them to choose. */
export async function saveMonthlyReflection(db: ArchiveDatabase, month: string, note: string, basedOn?: string): Promise<MonthlyReflection> {
  const now = new Date().toISOString();
  const reflection = { id: `reflection-${month}`, month, note: note.trim(), updatedAt: now };
  await change(db, async () => {
    const other = basedOn === undefined ? null : await readReflectionChange(db, month);
    if (other && other.note !== basedOn && other.note !== reflection.note && await isUnsent(db, "monthly_reflections", "month", month)) throw new ChangedElsewhereError(other.note);
    await writeReflection(db, reflection);
    if (other && other.version > 0 && other.note !== basedOn && other.note !== reflection.note) await db.runAsync("UPDATE monthly_reflections SET conflict = ? WHERE month = ?", JSON.stringify(other), month);
  });
  return reflection;
}
/** A reflection as it travels between devices. */
export async function readReflectionChange(db: ArchiveDatabase, month: string): Promise<ReflectionChange | null> {
  const row = await db.getFirstAsync<{ note: string; updated_at: string; server_version: number; change_id: string }>("SELECT note, updated_at, server_version, change_id FROM monthly_reflections WHERE month = ?", month);
  return row && { type: "reflection", id: month, version: row.server_version, changeId: row.change_id, deleted: false, note: row.note, updatedAt: row.updated_at };
}
async function writeReflection(db: ArchiveDatabase, { month, note, updatedAt }: Reflection) {
  await db.runAsync(
    `INSERT INTO monthly_reflections (id, month, note, updated_at, change_id) VALUES (?, ?, ?, ?, ${newChange})
     ON CONFLICT(month) DO UPDATE SET note=excluded.note, updated_at=excluded.updated_at, sync_state='local_only', change_id=excluded.change_id`,
    `reflection-${month}`, month, note, updatedAt,
  );
}

export async function listMonthlyReflections(db: ArchiveDatabase): Promise<MonthlyReflection[]> {
  return db.getAllAsync<MonthlyReflection>("SELECT id, month, note, updated_at AS updatedAt FROM monthly_reflections ORDER BY month");
}

export async function getMonthlyReflection(db: ArchiveDatabase, month: string): Promise<MonthlyReflection | null> {
  return db.getFirstAsync<MonthlyReflection>("SELECT id, month, note, updated_at AS updatedAt FROM monthly_reflections WHERE month = ?", month);
}

/** Reads the whole archive for a backup, as it was at one moment. The content of files follows when each is read, because together they can be large. */
export async function exportArchive(db: ArchiveDatabase): Promise<Backup> {
  return transaction(db, async () => {
    const entries = await listEntries(db);
    const reflections = (await listMonthlyReflections(db)).map(({ month, note, updatedAt }) => ({ month, note, updatedAt }));
    const voice = await db.getAllAsync<Omit<Backup["voice"][number], "read">>("SELECT id, entry_id AS entryId, name, recorded_at AS recordedAt, duration_ms AS durationMs, mime_type AS mimeType FROM voice_entries WHERE length(audio) > 0 ORDER BY recorded_at");
    return { entries, reflections, voice: voice.map(note => ({ ...note, read: () => getVoiceAudio(db, note.id) })) };
  });
}
/** Adds records that are not here yet, all or nothing. A record that exists is kept as it is, because it may be newer. */
export async function restoreArchive(db: ArchiveDatabase, backup: Backup): Promise<{ added: number; kept: number }> {
  const files = groupBy(backup.voice, note => note.entryId, note => note);
  let added = 0;
  // Looked up inside the same transaction, because a sync may bring one of these records in at any moment.
  await change(db, async () => {
    const existing = new Set((await db.getAllAsync<{ id: string }>("SELECT id FROM entries")).map(row => row.id));
    const months = new Set((await db.getAllAsync<{ month: string }>("SELECT month FROM monthly_reflections WHERE note <> ''")).map(row => row.month));
    for (const entry of backup.entries) {
      if (existing.has(entry.id)) continue;
      await writeEntry(db, entry, [...entry.history].reverse(), { added: [], removedIds: [] });
      for (const { read, ...note } of files.get(entry.id) ?? []) {
        const audio = await read();
        if (audio?.length) await addVoice(db, entry.id, { ...note, audio });
      }
      added++;
    }
    for (const item of backup.reflections) if (!months.has(item.month)) { await writeReflection(db, item); added++; }
  });
  return { added, kept: backup.entries.length + backup.reflections.length - added };
}

/** Reads a saved preference, laid over its default so new options get a value. Anything unreadable falls back to the default. */
export async function getSetting<T>(db: ArchiveDatabase, key: string, fallback: T): Promise<T> {
  const row = await db.getFirstAsync<{ value: string }>("SELECT value FROM settings WHERE key = ?", key);
  if (!row) return fallback;
  try {
    const value: unknown = JSON.parse(row.value);
    if (typeof value !== typeof fallback || value === null || Array.isArray(value) !== Array.isArray(fallback)) return fallback;
    return (typeof value === "object" && !Array.isArray(value) ? { ...fallback, ...value } : value) as T;
  } catch { return fallback; }
}
export async function setSetting(db: ArchiveDatabase, key: string, value: unknown): Promise<void> {
  await inTurn(() => writeSetting(db, key, value));
}
/** The same write, for use inside a transaction. */
export async function writeSetting(db: ArchiveDatabase, key: string, value: unknown): Promise<void> {
  await db.runAsync("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", key, JSON.stringify(value));
}

/** Empties every table on this device. */
export async function eraseEverything(db: ArchiveDatabase): Promise<void> {
  await transaction(db, async () => {
    for (const table of ["draft_pieces", "draft_files", "deleted_entries", "deleted_voice", "voice_entries", "month_plans", "activity_updates", "entries", "monthly_reflections", "settings"]) await db.runAsync(`DELETE FROM ${table}`);
  });
  // Rewrites the file, so erased words do not linger in its unused space.
  await inTurn(() => db.execAsync("PRAGMA wal_checkpoint(TRUNCATE); VACUUM; PRAGMA wal_checkpoint(TRUNCATE);"));
}
