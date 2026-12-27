import type { SQLiteDatabase } from "expo-sqlite";
import type { ArchiveEntry, HistoryItem } from "@/types/entry";

export type MonthlyReflection = { id: string; month: string; note: string; updatedAt: string };
type EntryRow = Omit<ArchiveEntry, "history" | "updatedAt"> & { updated_at: string };

export async function initializeDatabase(db: SQLiteDatabase) {
  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS entries (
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
    );
  `);
}

const entryColumns = "id, title, note, area, kind, status, progress, date, updated_at";
function toEntry({ updated_at, ...row }: EntryRow, history: HistoryItem[]): ArchiveEntry {
  return { ...row, updatedAt: updated_at, history };
}

/** All entries, newest first, each with its history newest first. */
export async function listEntries(db: SQLiteDatabase): Promise<ArchiveEntry[]> {
  const rows = await db.getAllAsync<EntryRow>(`SELECT ${entryColumns} FROM entries ORDER BY date DESC, updated_at DESC`);
  const updates = await db.getAllAsync<HistoryItem & { entry_id: string }>("SELECT id, entry_id, date, text FROM activity_updates ORDER BY date DESC, rowid DESC");
  const histories = new Map<string, HistoryItem[]>();
  for (const { entry_id, ...item } of updates) histories.set(entry_id, [...(histories.get(entry_id) ?? []), item]);
  return rows.map(row => toEntry(row, histories.get(row.id) ?? []));
}

export async function getEntry(db: SQLiteDatabase, id: string): Promise<ArchiveEntry | null> {
  const row = await db.getFirstAsync<EntryRow>(`SELECT ${entryColumns} FROM entries WHERE id = ?`, id);
  if (!row) return null;
  return toEntry(row, await db.getAllAsync<HistoryItem>("SELECT id, date, text FROM activity_updates WHERE entry_id = ? ORDER BY date DESC, rowid DESC", id));
}

/** Saves an entry and appends to its history. Existing history is never rewritten. */
export async function saveEntry(db: SQLiteDatabase, entry: ArchiveEntry, updates: HistoryItem[]) {
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT INTO entries (id, title, note, area, kind, status, progress, date, updated_at, sync_state)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'local_only')
       ON CONFLICT(id) DO UPDATE SET title=excluded.title, note=excluded.note, area=excluded.area,
       kind=excluded.kind, status=excluded.status, progress=excluded.progress, date=excluded.date,
       updated_at=excluded.updated_at, sync_state='local_only'`,
      entry.id, entry.title, entry.note, entry.area, entry.kind, entry.status,
      entry.progress, entry.date, entry.updatedAt,
    );
    for (const update of updates) {
      await db.runAsync("INSERT INTO activity_updates (id, entry_id, date, text) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO NOTHING", update.id, entry.id, update.date, update.text);
    }
  });
}

export async function deleteEntry(db: SQLiteDatabase, id: string): Promise<void> {
  await db.withTransactionAsync(async () => {
    await db.runAsync("DELETE FROM activity_updates WHERE entry_id = ?", id);
    await db.runAsync("DELETE FROM entries WHERE id = ?", id);
  });
}

export async function saveMonthlyReflection(db: SQLiteDatabase, month: string, note: string): Promise<MonthlyReflection> {
  const now = new Date().toISOString();
  const reflection = { id: `reflection-${month}`, month, note: note.trim(), updatedAt: now };
  await db.runAsync(
    `INSERT INTO monthly_reflections (id, month, note, updated_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(month) DO UPDATE SET note=excluded.note, updated_at=excluded.updated_at`,
    reflection.id, reflection.month, reflection.note, reflection.updatedAt,
  );
  return reflection;
}

export async function getMonthlyReflection(db: SQLiteDatabase, month: string): Promise<MonthlyReflection | null> {
  return db.getFirstAsync<MonthlyReflection>("SELECT id, month, note, updated_at AS updatedAt FROM monthly_reflections WHERE month = ?", month);
}
