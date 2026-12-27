import type { SQLiteDatabase } from "expo-sqlite";
import type { ArchiveEntry } from "@/types/entry";
import type { EntryChange, OutgoingChange, PushResult, ReflectionChange, RemoteChange, Transport } from "@/types/sync";
import { addPlannedMonth, addUpdates, getEntry, getSetting, newChange, onArchiveChange, readEntryChange, readReflectionChange, removeEntry, transaction, writeEntry, writeSetting } from "./database.ts";

export { onArchiveChange };
/** The account this archive belongs to, and how far it has read. Kept after signing out, so archives of two people never mix. */
export type AccountLink = { userId: string; email: string; cursor: number; lastSyncedAt: string };
const noLink: AccountLink = { userId: "", email: "", cursor: 0, lastSyncedAt: "" };
export const getAccountLink = (db: SQLiteDatabase) => getSetting(db, "account", noLink);

type SyncRow = { sync_state: string; server_version: number; change_id: string; sent_id: string; conflict: string };
const syncColumns = "sync_state, server_version, change_id, sent_id, conflict";
/** Where each kind of record is kept, and the column that names it. */
const stores = { entry: { table: "entries", key: "id" }, reflection: { table: "monthly_reflections", key: "month" } } as const;
const syncRow = (db: SQLiteDatabase, type: RemoteChange["type"], id: string) =>
  db.getFirstAsync<SyncRow>(`SELECT ${syncColumns} FROM ${stores[type].table} WHERE ${stores[type].key} = ?`, id);

export class DifferentAccountError extends Error {}

/** Joins this archive to an account. Refused when it already belongs to another one. */
export async function linkAccount(db: SQLiteDatabase, userId: string, email: string): Promise<void> {
  await transaction(db, async () => {
    const link = await getAccountLink(db);
    if (link.userId && link.userId !== userId) throw new DifferentAccountError(link.email);
    await writeSetting(db, "account", { ...link, userId, email });
  });
}
/** Forgets the account and keeps every record, ready to be sent somewhere new. */
export async function unlinkAccount(db: SQLiteDatabase): Promise<void> {
  await transaction(db, async () => {
    for (const { table } of Object.values(stores)) await db.runAsync(`UPDATE ${table} SET sync_state = 'local_only', server_version = 0, sent_id = '', conflict = '', change_id = ${newChange}`);
    await db.runAsync("DELETE FROM deleted_entries");
    await db.runAsync("DELETE FROM settings WHERE key = 'account'");
  });
}

const entryFields = ["title", "note", "area", "kind", "status", "progress", "date", "startDate", "targetDate", "completedDate"] as const satisfies readonly (keyof ArchiveEntry)[];
const sameEntry = (a: ArchiveEntry, b: ArchiveEntry) => entryFields.every(field => a[field] === b[field]);

async function markSynced(db: SQLiteDatabase, change: RemoteChange) {
  const { table, key } = stores[change.type];
  await db.runAsync(`UPDATE ${table} SET sync_state = 'synced', server_version = ?, change_id = ?, sent_id = '', conflict = '' WHERE ${key} = ?`, change.version, change.changeId, change.id);
}
async function writeRemote(db: SQLiteDatabase, change: RemoteChange) {
  if (change.type === "entry") await writeEntry(db, change, change.history, { added: [], removedIds: [] });
  else await db.runAsync("INSERT INTO monthly_reflections (id, month, note, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(month) DO UPDATE SET note = excluded.note, updated_at = excluded.updated_at", `reflection-${change.id}`, change.id, change.note, change.updatedAt);
  await markSynced(db, change);
}

/** Brings in one version from the account. Unsent local work is never overwritten. Returns whether anything visible changed. */
async function applyRemote(db: SQLiteDatabase, change: RemoteChange): Promise<boolean> {
  const { table, key } = stores[change.type];
  if (change.type === "entry") {
    const deleted = await db.getFirstAsync<{ server_version: number; sent_id: string }>("SELECT server_version, sent_id FROM deleted_entries WHERE id = ?", change.id);
    if (deleted) {
      if (change.version <= deleted.server_version) return false;
      if (!change.deleted && change.changeId === deleted.sent_id) {
        await db.runAsync("UPDATE deleted_entries SET server_version = ? WHERE id = ?", change.version, change.id);
        return false;
      }
      await db.runAsync("DELETE FROM deleted_entries WHERE id = ?", change.id);
      if (change.deleted) return false;
      // It was edited elsewhere after this device last saw it, so the newer words are brought back rather than lost.
    }
  }
  const row = await syncRow(db, change.type, change.id);
  if (!row) {
    if (!change.deleted) await writeRemote(db, change);
    return !change.deleted;
  }
  if (change.version <= row.server_version) return false;
  if (change.changeId === row.sent_id) {
    // Our own change, whose confirmation never arrived.
    await db.runAsync(`UPDATE ${table} SET server_version = ?, sync_state = CASE WHEN change_id = sent_id THEN 'synced' ELSE sync_state END WHERE ${key} = ?`, change.version, change.id);
    return false;
  }
  const clean = row.sync_state === "synced" && !row.conflict;
  let same = false;
  if (change.type === "reflection") same = (await readReflectionChange(db, change.id))?.note === change.note;
  else if (change.deleted) {
    // Voice notes are only on this device, so they are not removed without asking.
    const voice = await db.getFirstAsync("SELECT 1 FROM voice_entries WHERE entry_id = ?", change.id);
    if (clean && !voice) { await removeEntry(db, change.id); return true; }
  } else {
    // History and planned months only ever grow, so both sides' are kept.
    await addUpdates(db, change.id, change.history);
    for (const month of change.plannedMonths) await addPlannedMonth(db, change.id, month);
    const local = await getEntry(db, change.id);
    same = !!local && sameEntry(local, change);
  }
  if (clean && !change.deleted) await writeRemote(db, change);
  else if (same) await db.runAsync(`UPDATE ${table} SET server_version = ?, conflict = '' WHERE ${key} = ?`, change.version, change.id);
  else await db.runAsync(`UPDATE ${table} SET conflict = ? WHERE ${key} = ?`, JSON.stringify(change), change.id);
  return true;
}

/** Everything waiting to be sent. Records that need the person's choice wait for it. */
async function takeOutgoing(db: SQLiteDatabase): Promise<OutgoingChange[]> {
  const outgoing: OutgoingChange[] = [];
  const waiting = (type: RemoteChange["type"]) => db.getAllAsync<{ id: string }>(`SELECT ${stores[type].key} AS id FROM ${stores[type].table} WHERE sync_state <> 'synced' AND conflict = ''`);
  for (const { id } of await waiting("entry")) {
    const change = await readEntryChange(db, id);
    if (change) { const { version, ...rest } = change; outgoing.push({ ...rest, baseVersion: version }); }
  }
  for (const { id } of await waiting("reflection")) {
    const change = await readReflectionChange(db, id);
    if (change) { const { version, ...rest } = change; outgoing.push({ ...rest, baseVersion: version }); }
  }
  for (const row of await db.getAllAsync<{ id: string; server_version: number; change_id: string }>("SELECT id, server_version, change_id FROM deleted_entries")) outgoing.push({ type: "entry", id: row.id, changeId: row.change_id, deleted: true, baseVersion: row.server_version });
  return outgoing;
}
function inBatches(changes: OutgoingChange[]): OutgoingChange[][] {
  const batches: OutgoingChange[][] = [];
  let size = 0;
  for (const change of changes) {
    const length = JSON.stringify(change).length;
    const last = batches.at(-1);
    if (!last || last.length >= 50 || size + length > 500_000) { batches.push([change]); size = length; }
    else { last.push(change); size += length; }
  }
  return batches;
}
async function settle(db: SQLiteDatabase, sent: OutgoingChange, result: PushResult): Promise<boolean> {
  if (result.status === "conflict") return applyRemote(db, result.current);
  if (result.status !== "applied") return false;
  const { table, key } = stores[sent.type];
  // Anything changed again while this was on its way stays waiting.
  await db.runAsync(`UPDATE ${table} SET server_version = ?, sync_state = CASE WHEN change_id = sent_id THEN 'synced' ELSE sync_state END WHERE ${key} = ? AND sent_id = ?`, result.version, sent.id, sent.changeId);
  if (sent.type === "entry") {
    await db.runAsync("DELETE FROM deleted_entries WHERE id = ? AND change_id = ?", sent.id, sent.changeId);
    await db.runAsync("UPDATE deleted_entries SET server_version = ? WHERE id = ? AND sent_id = ?", result.version, sent.id, sent.changeId);
  }
  return false;
}

export type SyncOutcome = { changed: boolean; rejected: number };
/** Reads what is new in the account, then sends what is new here. Safe to repeat after any failure. */
export async function syncArchive(db: SQLiteDatabase, userId: string, account: Transport): Promise<SyncOutcome> {
  let changed = false;
  let rejected = 0;
  // Checked with every write, because the archive may be erased or unlinked while a request is on its way.
  const linked = <T>(work: (link: AccountLink) => Promise<T>) => transaction(db, async () => {
    const link = await getAccountLink(db);
    if (link.userId !== userId) throw new DifferentAccountError(link.email);
    return work(link);
  });
  for (let more = true; more;) {
    const page = await account.pull((await getAccountLink(db)).cursor);
    more = page.more && page.changes.length > 0;
    if (page.changes.length) await linked(async link => {
      for (const change of page.changes) changed = await applyRemote(db, change) || changed;
      await writeSetting(db, "account", { ...link, cursor: page.changes[page.changes.length - 1].version });
    });
  }
  for (const batch of inBatches(await linked(() => takeOutgoing(db)))) {
    const current = await linked(async () => {
      // Skips anything changed since the list was made. The next sync sends its newer version.
      const ready: OutgoingChange[] = [];
      for (const change of batch) {
        const gone = "title" in change || change.type === "reflection" ? stores[change.type] : { table: "deleted_entries", key: "id" };
        const { changes } = await db.runAsync(`UPDATE ${gone.table} SET sent_id = change_id WHERE ${gone.key} = ? AND change_id = ?`, change.id, change.changeId);
        if (changes) ready.push(change);
      }
      return ready;
    });
    if (!current.length) continue;
    const results = await account.push(current);
    await linked(async () => {
      for (const [i, change] of current.entries()) {
        const result = results[i];
        if (!result || result.id !== change.id) throw new Error("The account sent an unexpected answer.");
        if (result.status === "rejected") rejected++;
        changed = await settle(db, change, result) || changed;
      }
    });
  }
  await linked(link => writeSetting(db, "account", { ...link, lastSyncedAt: new Date().toISOString() }));
  return { changed, rejected };
}

export type SyncCounts = { waiting: number; conflicts: number };
export async function countUnsynced(db: SQLiteDatabase): Promise<SyncCounts> {
  const row = await db.getFirstAsync<SyncCounts>(`SELECT
    (SELECT count(*) FROM entries WHERE sync_state <> 'synced' AND conflict = '') + (SELECT count(*) FROM monthly_reflections WHERE sync_state <> 'synced' AND conflict = '') + (SELECT count(*) FROM deleted_entries) AS waiting,
    (SELECT count(*) FROM entries WHERE conflict <> '') + (SELECT count(*) FROM monthly_reflections WHERE conflict <> '') AS conflicts`);
  return row ?? { waiting: 0, conflicts: 0 };
}

export type EntrySync = { changeId: string; state: "waiting" | "synced" | "conflict" };
export async function getEntrySync(db: SQLiteDatabase, id: string): Promise<EntrySync> {
  const row = await syncRow(db, "entry", id);
  return { changeId: row?.change_id ?? "", state: row?.conflict ? "conflict" : row?.sync_state === "synced" ? "synced" : "waiting" };
}

export type Conflict = { type: "entry"; mine: EntryChange; theirs: EntryChange } | { type: "reflection"; mine: ReflectionChange; theirs: ReflectionChange };
/** Records changed in two places, with both versions. */
export async function listConflicts(db: SQLiteDatabase): Promise<Conflict[]> {
  const found: Conflict[] = [];
  for (const { id, conflict } of await db.getAllAsync<{ id: string; conflict: string }>("SELECT id, conflict FROM entries WHERE conflict <> '' ORDER BY date DESC")) {
    const mine = await readEntryChange(db, id);
    if (mine) found.push({ type: "entry", mine, theirs: JSON.parse(conflict) as EntryChange });
  }
  for (const { id, conflict } of await db.getAllAsync<{ id: string; conflict: string }>("SELECT month AS id, conflict FROM monthly_reflections WHERE conflict <> '' ORDER BY month DESC")) {
    const mine = await readReflectionChange(db, id);
    if (mine) found.push({ type: "reflection", mine, theirs: JSON.parse(conflict) as ReflectionChange });
  }
  return found;
}
/** Settles a conflict the way the person chose. History from both sides stays either way. */
export async function resolveConflict(db: SQLiteDatabase, { type, mine, theirs }: Conflict, keep: "mine" | "theirs"): Promise<void> {
  const { table, key } = stores[type];
  await transaction(db, async () => {
    // A newer version may have arrived while the choice was on screen. The person has not seen that one.
    const row = await syncRow(db, type, mine.id);
    if (row?.conflict !== JSON.stringify(theirs)) throw new Error("This record changed again.");
    if (keep === "theirs" && theirs.deleted) { await removeEntry(db, mine.id); return; }
    if (keep === "theirs") await writeRemote(db, theirs);
    // Sent again either way, so the account also gets the history written here.
    await db.runAsync(`UPDATE ${table} SET server_version = ?, conflict = '', sync_state = 'local_only', change_id = ${newChange}, sent_id = '' WHERE ${key} = ?`, theirs.version, mine.id);
  });
}
