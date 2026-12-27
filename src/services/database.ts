import type { SQLiteDatabase } from "expo-sqlite";
import type { Backup, Reflection } from "@/features/export/backup";
import type { ArchiveEntry, HistoryItem, VoiceNote, VoiceRecording } from "@/types/entry";

export type MonthlyReflection = { id: string; month: string; note: string; updatedAt: string };
type EntryRow = Omit<ArchiveEntry, "history" | "updatedAt" | "startDate" | "targetDate" | "completedDate" | "plannedMonths"> & { updated_at: string; start_date: string; target_date: string; completed_date: string };

/** Each step runs once, in order. Never edit a released step: add a new one, so existing archives upgrade in place. */
const migrations = [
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
];

export async function initializeDatabase(db: SQLiteDatabase) {
  await db.execAsync("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
  const version = (await db.getFirstAsync<{ user_version: number }>("PRAGMA user_version"))?.user_version ?? 0;
  for (let step = version; step < migrations.length; step++) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(migrations[step]);
      await db.execAsync(`PRAGMA user_version = ${step + 1}`);
    });
  }
}

const entryColumns = "id, title, note, area, kind, status, progress, date, updated_at, start_date, target_date, completed_date";
function toEntry({ updated_at, start_date, target_date, completed_date, ...row }: EntryRow, history: HistoryItem[], plannedMonths: string[]): ArchiveEntry {
  return { ...row, updatedAt: updated_at, startDate: start_date, targetDate: target_date, completedDate: completed_date, history, plannedMonths };
}
function groupBy<T, V>(items: T[], key: (item: T) => string, value: (item: T) => V): Map<string, V[]> {
  const groups = new Map<string, V[]>();
  for (const item of items) { const list = groups.get(key(item)); if (list) list.push(value(item)); else groups.set(key(item), [value(item)]); }
  return groups;
}

/** All entries, newest first, each with its history newest first. */
export async function listEntries(db: SQLiteDatabase): Promise<ArchiveEntry[]> {
  const rows = await db.getAllAsync<EntryRow>(`SELECT ${entryColumns} FROM entries ORDER BY date DESC, updated_at DESC`);
  const updates = await db.getAllAsync<HistoryItem & { entry_id: string }>("SELECT id, entry_id, date, text FROM activity_updates ORDER BY date DESC, rowid DESC");
  const plans = await db.getAllAsync<{ entry_id: string; month: string }>("SELECT entry_id, month FROM month_plans ORDER BY month");
  const histories = groupBy(updates, item => item.entry_id, ({ id, date, text }): HistoryItem => ({ id, date, text }));
  const months = groupBy(plans, item => item.entry_id, item => item.month);
  return rows.map(row => toEntry(row, histories.get(row.id) ?? [], months.get(row.id) ?? []));
}

export async function getEntry(db: SQLiteDatabase, id: string): Promise<ArchiveEntry | null> {
  const row = await db.getFirstAsync<EntryRow>(`SELECT ${entryColumns} FROM entries WHERE id = ?`, id);
  if (!row) return null;
  const history = await db.getAllAsync<HistoryItem>("SELECT id, date, text FROM activity_updates WHERE entry_id = ? ORDER BY date DESC, rowid DESC", id);
  const plans = await db.getAllAsync<{ month: string }>("SELECT month FROM month_plans WHERE entry_id = ? ORDER BY month", id);
  return toEntry(row, history, plans.map(item => item.month));
}

export type VoiceChanges = { added: VoiceRecording[]; removedIds: string[] };

/** Saves an entry and appends to its history, all or nothing. Existing history is never rewritten. */
export async function saveEntry(db: SQLiteDatabase, entry: ArchiveEntry, updates: HistoryItem[], voice: VoiceChanges = { added: [], removedIds: [] }) {
  await db.withTransactionAsync(() => writeEntry(db, entry, updates, voice));
}
async function writeEntry(db: SQLiteDatabase, entry: ArchiveEntry, updates: HistoryItem[], voice: VoiceChanges) {
  await db.runAsync(
    `INSERT INTO entries (${entryColumns}, sync_state)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'local_only')
     ON CONFLICT(id) DO UPDATE SET title=excluded.title, note=excluded.note, area=excluded.area,
     kind=excluded.kind, status=excluded.status, progress=excluded.progress, date=excluded.date,
     updated_at=excluded.updated_at, start_date=excluded.start_date, target_date=excluded.target_date,
     completed_date=excluded.completed_date, sync_state='local_only'`,
    entry.id, entry.title, entry.note, entry.area, entry.kind, entry.status,
    entry.progress, entry.date, entry.updatedAt, entry.startDate, entry.targetDate, entry.completedDate,
  );
  for (const month of entry.plannedMonths) await addPlannedMonth(db, entry.id, month);
  for (const note of voice.added) await db.runAsync("INSERT INTO voice_entries (id, entry_id, recorded_at, duration_ms, mime_type, audio) VALUES (?, ?, ?, ?, ?, ?)", note.id, entry.id, note.recordedAt, note.durationMs, note.mimeType, note.audio);
  for (const id of voice.removedIds) await db.runAsync("DELETE FROM voice_entries WHERE id = ? AND entry_id = ?", id, entry.id);
  await addUpdates(db, entry.id, updates);
}
async function addPlannedMonth(db: SQLiteDatabase, id: string, month: string) {
  await db.runAsync("INSERT INTO month_plans (entry_id, month) VALUES (?, ?) ON CONFLICT DO NOTHING", id, month);
}
async function addUpdates(db: SQLiteDatabase, id: string, updates: HistoryItem[]) {
  for (const update of updates) await db.runAsync("INSERT INTO activity_updates (id, entry_id, date, text) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO NOTHING", update.id, id, update.date, update.text);
}

/** Brings entries into another month. They stay the same records, with their history, and also stay in the earlier month. */
export async function carryForward(db: SQLiteDatabase, items: { id: string; update: HistoryItem }[], month: string): Promise<void> {
  await db.withTransactionAsync(async () => {
    for (const { id, update } of items) {
      await addPlannedMonth(db, id, month);
      await addUpdates(db, id, [update]);
      await db.runAsync("UPDATE entries SET updated_at = ?, sync_state = 'local_only' WHERE id = ?", new Date().toISOString(), id);
    }
  });
}

export async function deleteEntry(db: SQLiteDatabase, id: string): Promise<void> {
  await db.withTransactionAsync(async () => {
    await db.runAsync("DELETE FROM activity_updates WHERE entry_id = ?", id);
    await db.runAsync("DELETE FROM month_plans WHERE entry_id = ?", id);
    await db.runAsync("DELETE FROM voice_entries WHERE entry_id = ?", id);
    await db.runAsync("DELETE FROM entries WHERE id = ?", id);
  });
}

/** Recordings kept with an entry, without their audio, which can be large. */
export async function listVoiceNotes(db: SQLiteDatabase, entryId: string): Promise<VoiceNote[]> {
  return db.getAllAsync<VoiceNote>("SELECT id, recorded_at AS recordedAt, duration_ms AS durationMs, mime_type AS mimeType FROM voice_entries WHERE entry_id = ? ORDER BY recorded_at", entryId);
}
export async function getVoiceAudio(db: SQLiteDatabase, id: string): Promise<Uint8Array | null> {
  return (await db.getFirstAsync<{ audio: Uint8Array }>("SELECT audio FROM voice_entries WHERE id = ?", id))?.audio ?? null;
}

export async function saveMonthlyReflection(db: SQLiteDatabase, month: string, note: string): Promise<MonthlyReflection> {
  const now = new Date().toISOString();
  const reflection = { id: `reflection-${month}`, month, note: note.trim(), updatedAt: now };
  await writeReflection(db, reflection);
  return reflection;
}
async function writeReflection(db: SQLiteDatabase, { month, note, updatedAt }: Reflection) {
  await db.runAsync(
    `INSERT INTO monthly_reflections (id, month, note, updated_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(month) DO UPDATE SET note=excluded.note, updated_at=excluded.updated_at`,
    `reflection-${month}`, month, note, updatedAt,
  );
}

export async function listMonthlyReflections(db: SQLiteDatabase): Promise<MonthlyReflection[]> {
  return db.getAllAsync<MonthlyReflection>("SELECT id, month, note, updated_at AS updatedAt FROM monthly_reflections ORDER BY month");
}

export async function getMonthlyReflection(db: SQLiteDatabase, month: string): Promise<MonthlyReflection | null> {
  return db.getFirstAsync<MonthlyReflection>("SELECT id, month, note, updated_at AS updatedAt FROM monthly_reflections WHERE month = ?", month);
}

/** Reads the whole archive for a backup. */
export async function exportArchive(db: SQLiteDatabase): Promise<Backup> {
  const entries = await listEntries(db);
  const reflections = (await listMonthlyReflections(db)).map(({ month, note, updatedAt }) => ({ month, note, updatedAt }));
  const voice = await db.getAllAsync<Backup["voice"][number]>("SELECT id, entry_id AS entryId, recorded_at AS recordedAt, duration_ms AS durationMs, mime_type AS mimeType, audio FROM voice_entries ORDER BY recorded_at");
  return { entries, reflections, voice };
}
/** Adds records that are not here yet, all or nothing. A record that exists is kept as it is, because it may be newer. */
export async function restoreArchive(db: SQLiteDatabase, backup: Backup): Promise<{ added: number; kept: number }> {
  const existing = new Set((await db.getAllAsync<{ id: string }>("SELECT id FROM entries")).map(row => row.id));
  const months = new Set((await db.getAllAsync<{ month: string }>("SELECT month FROM monthly_reflections WHERE note <> ''")).map(row => row.month));
  const entries = backup.entries.filter(entry => !existing.has(entry.id));
  const reflections = backup.reflections.filter(item => !months.has(item.month));
  await db.withTransactionAsync(async () => {
    for (const entry of entries) await writeEntry(db, entry, [...entry.history].reverse(), { added: backup.voice.filter(note => note.entryId === entry.id), removedIds: [] });
    for (const item of reflections) await writeReflection(db, item);
  });
  return { added: entries.length + reflections.length, kept: backup.entries.length - entries.length + backup.reflections.length - reflections.length };
}

/** Reads a saved preference, laid over its default so new options get a value. Anything unreadable falls back to the default. */
export async function getSetting<T>(db: SQLiteDatabase, key: string, fallback: T): Promise<T> {
  const row = await db.getFirstAsync<{ value: string }>("SELECT value FROM settings WHERE key = ?", key);
  if (!row) return fallback;
  try {
    const value: unknown = JSON.parse(row.value);
    if (typeof value !== typeof fallback || value === null || Array.isArray(value) !== Array.isArray(fallback)) return fallback;
    return (typeof value === "object" && !Array.isArray(value) ? { ...fallback, ...value } : value) as T;
  } catch { return fallback; }
}
export async function setSetting(db: SQLiteDatabase, key: string, value: unknown): Promise<void> {
  await db.runAsync("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", key, JSON.stringify(value));
}

/** Empties every table on this device. */
export async function eraseEverything(db: SQLiteDatabase): Promise<void> {
  await db.withTransactionAsync(async () => {
    for (const table of ["voice_entries", "month_plans", "activity_updates", "entries", "monthly_reflections", "settings"]) await db.runAsync(`DELETE FROM ${table}`);
  });
  // Rewrites the file, so erased words do not linger in its unused space.
  await db.execAsync("PRAGMA wal_checkpoint(TRUNCATE); VACUUM; PRAGMA wal_checkpoint(TRUNCATE);");
}
