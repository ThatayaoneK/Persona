import type { SQLiteDatabase } from "expo-sqlite";
import type { ArchiveEntry, EntryKind, EntryStatus, HistoryItem, Workspace } from "@/types/entry";

export type EntryFilters = { query?: string; area?: Workspace | "All"; kind?: EntryKind | "All"; status?: EntryStatus | "All" };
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

export async function listEntries(db: SQLiteDatabase, filters: EntryFilters = {}): Promise<ArchiveEntry[]> {
  const where: string[] = [];
  const args: (string | number)[] = [];
  if (filters.area && filters.area !== "All") { where.push("area = ?"); args.push(filters.area); }
  if (filters.kind && filters.kind !== "All") { where.push("kind = ?"); args.push(filters.kind); }
  if (filters.status && filters.status !== "All") { where.push("status = ?"); args.push(filters.status); }
  const query = filters.query?.trim();
  if (query) { where.push("(title LIKE ? ESCAPE '\\' OR note LIKE ? ESCAPE '\\')"); const escaped = `%${query.replace(/[\\%_]/g, "\\$&")}%`; args.push(escaped, escaped); }
  const sql = `SELECT id, title, note, area, kind, status, progress, date, updated_at FROM entries${where.length ? ` WHERE ${where.join(" AND ")}` : ""} ORDER BY date DESC, updated_at DESC`;
  const rows = await db.getAllAsync<EntryRow>(sql, ...args);
  const histories = await db.getAllAsync<HistoryItem>("SELECT id, entry_id AS entryId, date, text FROM activity_updates ORDER BY date DESC, rowid DESC");
  return rows.map(row => ({
    id: row.id, title: row.title, note: row.note, area: row.area, kind: row.kind,
    status: row.status, progress: row.progress, date: row.date, updatedAt: row.updated_at,
    history: histories.filter(item => (item as HistoryItem & { entryId: string }).entryId === row.id),
  }));
}

export async function saveEntry(db: SQLiteDatabase, entry: ArchiveEntry, updates: HistoryItem[] = entry.history) {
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
      await db.runAsync("INSERT OR IGNORE INTO activity_updates (id, entry_id, date, text) VALUES (?, ?, ?, ?)", update.id, entry.id, update.date, update.text);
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
