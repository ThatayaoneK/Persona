import type { ArchiveDatabase } from "@/types/database";
import { isMoment, noDetails, tidyExtra, type ArchiveEntry, type VoiceRecording } from "../types/entry.ts";
import type { EntryChange, OutgoingChange, PushResult, ReflectionChange, RemoteChange, Transport, VoiceTransport } from "@/types/sync";
import { addPlannedMonth, addUpdates, getEntry, getSetting, newChange, onArchiveChange, readEntryChange, readReflectionChange, removeEntry, transaction, writeEntry, writeSetting } from "./database.ts";

export { onArchiveChange };
/** The account this archive belongs to, and how far it has read. Kept after signing out, so archives of two people never mix. */
export type AccountLink = { userId: string; email: string; cursor: number; lastSyncedAt: string; /** What the account could keep when it was last read. */ format?: number };
const noLink: AccountLink = { userId: "", email: "", cursor: 0, lastSyncedAt: "" };
export const getAccountLink = (db: ArchiveDatabase) => getSetting(db, "account", noLink);

type SyncRow = { sync_state: string; server_version: number; change_id: string; sent_id: string; conflict: string };
const syncColumns = "sync_state, server_version, change_id, sent_id, conflict";
/** Where each kind of record is kept, and the column that names it. */
const stores = { entry: { table: "entries", key: "id" }, reflection: { table: "monthly_reflections", key: "month" } } as const;
const syncRow = (db: ArchiveDatabase, type: RemoteChange["type"], id: string) =>
  db.getFirstAsync<SyncRow>(`SELECT ${syncColumns} FROM ${stores[type].table} WHERE ${stores[type].key} = ?`, id);

export class DifferentAccountError extends Error {}
/** The account does not know every field this app writes yet. Sending would lose some of them, so nothing is sent. */
export class AccountOutdatedError extends Error {}

/** Joins this archive to an account. Refused when it already belongs to another one. */
export async function linkAccount(db: ArchiveDatabase, userId: string, email: string): Promise<void> {
  await transaction(db, async () => {
    const link = await getAccountLink(db);
    if (link.userId && link.userId !== userId) throw new DifferentAccountError(link.email);
    await writeSetting(db, "account", { ...link, userId, email });
  });
}
/** Forgets the account and keeps every record, ready to be sent somewhere new. */
export async function unlinkAccount(db: ArchiveDatabase): Promise<void> {
  await transaction(db, async () => {
    for (const { table } of Object.values(stores)) await db.runAsync(`UPDATE ${table} SET sync_state = 'local_only', server_version = 0, sent_id = '', conflict = '', change_id = ${newChange}`);
    await db.runAsync("DELETE FROM deleted_entries");
    await db.runAsync("DELETE FROM deleted_voice");
    await db.runAsync("DELETE FROM voice_entries WHERE length(audio) = 0");
    await db.runAsync("UPDATE voice_entries SET uploaded = 0");
    await db.runAsync("DELETE FROM settings WHERE key = 'account'");
  });
}

const entryFields = ["title", "note", "area", "kind", "status", "progress", "date", "startDate", "targetDate", "completedDate", "project", "client", "links", "related", "extra"] as const satisfies readonly (keyof ArchiveEntry)[];
const sameEntry = (a: ArchiveEntry, b: ArchiveEntry) => entryFields.every(field => JSON.stringify(a[field]) === JSON.stringify(b[field]));

async function markSynced(db: ArchiveDatabase, change: RemoteChange) {
  const { table, key } = stores[change.type];
  await db.runAsync(`UPDATE ${table} SET sync_state = 'synced', server_version = ?, change_id = ?, sent_id = '', conflict = '' WHERE ${key} = ?`, change.version, change.changeId, change.id);
}
async function writeRemote(db: ArchiveDatabase, change: RemoteChange) {
  if (change.type === "entry") await writeEntry(db, change, change.history, { added: [], removedIds: [] });
  else await db.runAsync("INSERT INTO monthly_reflections (id, month, note, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(month) DO UPDATE SET note = excluded.note, updated_at = excluded.updated_at", `reflection-${change.id}`, change.id, change.note, change.updatedAt);
  await markSynced(db, change);
}

/** Brings in one version from the account. Unsent local work is never overwritten. Returns whether anything visible changed. */
async function applyRemote(db: ArchiveDatabase, received: RemoteChange): Promise<boolean> {
  // An account from before `extra` does not send it, so what is known here stays.
  const change: RemoteChange = received.type === "entry" && !received.deleted ? { ...received, extra: tidyExtra(received.extra ?? (await getEntry(db, received.id))?.extra ?? {}) } : received;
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
      // It was edited elsewhere after this device last saw it, so the newer words are brought back rather than lost, with its recordings.
      await db.runAsync("DELETE FROM deleted_voice WHERE entry_id = ? AND with_entry = 1", change.id);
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
    // A recording that never reached the account is only here, so it is not removed without asking.
    const voice = await db.getFirstAsync("SELECT 1 FROM voice_entries WHERE entry_id = ? AND uploaded < 2", change.id);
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
async function takeOutgoing(db: ArchiveDatabase, format = 0): Promise<OutgoingChange[]> {
  const outgoing: OutgoingChange[] = [];
  const waiting = (type: RemoteChange["type"]) => db.getAllAsync<{ id: string }>(`SELECT ${stores[type].key} AS id FROM ${stores[type].table} WHERE sync_state <> 'synced' AND conflict = ''`);
  for (const { id } of await waiting("entry")) {
    const change = await readEntryChange(db, id);
    // An older account would keep a life thread as an ordinary entry, so it waits.
    if (change && !isMoment(change) && format < 3) continue;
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
async function settle(db: ArchiveDatabase, sent: OutgoingChange, result: PushResult): Promise<boolean> {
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

type Linked = <T>(work: () => Promise<T>) => Promise<T>;
/** Gives recordings a new identity, so they can be sent again after the account was told they were removed. */
const renewVoice = (db: ArchiveDatabase, column: "id" | "entry_id", value: string) =>
  db.runAsync(`UPDATE voice_entries SET id = lower(hex(randomblob(16))), uploaded = 0 WHERE ${column} = ? AND length(audio) > 0`, value);

/** Matches recordings and files with the account. They never change once made, so each one is only ever added or removed. */
async function syncVoice(db: ArchiveDatabase, linked: Linked, voice: VoiceTransport): Promise<SyncOutcome> {
  let changed = false;
  let rejected = 0;
  const removed = (await db.getAllAsync<{ id: string }>("SELECT id FROM deleted_voice")).map(row => row.id);
  if (removed.length) {
    await voice.remove(removed);
    await linked(async () => { for (const id of removed) await db.runAsync("DELETE FROM deleted_voice WHERE id = ?", id); });
  }
  const remote = new Map((await voice.list()).map(note => [note.id, note]));
  await linked(async () => {
    const local = await db.getAllAsync<{ id: string; uploaded: number; conflict: string }>("SELECT v.id, v.uploaded, e.conflict FROM voice_entries v JOIN entries e ON e.id = v.entry_id");
    for (const note of local) {
      const known = remote.get(note.id);
      remote.delete(note.id);
      if (!known) { if (note.uploaded === 2) await db.runAsync("UPDATE voice_entries SET uploaded = 1 WHERE id = ?", note.id); }
      else if (!known.deleted) { if (note.uploaded !== 2) await db.runAsync("UPDATE voice_entries SET uploaded = 2 WHERE id = ?", note.id); }
      // While the person is choosing between two versions of the entry, its recordings stay.
      else if (!note.conflict) {
        // One restored from a backup is wanted again. One that was in the account was removed on another device.
        if (note.uploaded === 0) await renewVoice(db, "id", note.id);
        else { await db.runAsync("DELETE FROM voice_entries WHERE id = ?", note.id); changed = true; }
      }
    }
    for (const note of remote.values()) {
      if (note.deleted) continue;
      const { changes } = await db.runAsync(`INSERT INTO voice_entries (id, entry_id, name, recorded_at, duration_ms, mime_type, audio, uploaded)
        SELECT ?, id, ?, ?, ?, ?, x'', 2 FROM entries WHERE id = ? AND NOT EXISTS (SELECT 1 FROM deleted_voice WHERE id = ?)`, note.id, note.name, note.recordedAt, note.durationMs, note.mimeType, note.entryId, note.id);
      if (changes) changed = true;
    }
  });
  const waiting = await db.getAllAsync<{ id: string }>("SELECT v.id FROM voice_entries v JOIN entries e ON e.id = v.entry_id WHERE v.uploaded < 2 AND length(v.audio) > 0 AND e.conflict = ''");
  for (const { id } of waiting) {
    const note = await linked(async () => {
      // Marked first, so removing it during the upload still tells the account.
      await db.runAsync("UPDATE voice_entries SET uploaded = 1 WHERE id = ?", id);
      return db.getFirstAsync<VoiceRecording & { entryId: string }>("SELECT id, entry_id AS entryId, name, recorded_at AS recordedAt, duration_ms AS durationMs, mime_type AS mimeType, audio FROM voice_entries WHERE id = ?", id);
    });
    if (!note) continue;
    if (await voice.upload(note)) await linked(() => db.runAsync("UPDATE voice_entries SET uploaded = 2 WHERE id = ?", id));
    else rejected++;
  }
  for (const { id } of await db.getAllAsync<{ id: string }>("SELECT id FROM voice_entries WHERE length(audio) = 0")) {
    const audio = await voice.download(id);
    if (audio?.length) { await linked(() => db.runAsync("UPDATE voice_entries SET audio = ? WHERE id = ?", audio, id)); changed = true; }
  }
  return { changed, rejected };
}

export type SyncOutcome = { changed: boolean; rejected: number };
/** Reads what is new in the account, then sends what is new here. Safe to repeat after any failure. */
export async function syncArchive(db: ArchiveDatabase, userId: string, account: Transport): Promise<SyncOutcome> {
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
    if (!(page.format && page.format >= 2)) throw new AccountOutdatedError();
    const { format } = page;
    more = page.more && page.changes.length > 0;
    if ((await getAccountLink(db)).format !== format) await linked(async link => {
      // The account learned to keep `extra` after these entries were sent without it.
      if (format >= 3) await db.runAsync(`UPDATE entries SET sync_state = 'local_only', change_id = ${newChange} WHERE extra <> '{}' AND sync_state = 'synced'`);
      await writeSetting(db, "account", { ...link, format });
    });
    if (page.changes.length) await linked(async link => {
      for (const change of page.changes) changed = await applyRemote(db, change) || changed;
      await writeSetting(db, "account", { ...link, cursor: page.changes[page.changes.length - 1].version });
    });
  }
  for (const batch of inBatches(await linked(link => takeOutgoing(db, link.format)))) {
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
  const voice = await syncVoice(db, work => linked(() => work()), account.voice);
  changed ||= voice.changed;
  rejected += voice.rejected;
  await linked(link => writeSetting(db, "account", { ...link, lastSyncedAt: new Date().toISOString() }));
  return { changed, rejected };
}

export type SyncCounts = { waiting: number; conflicts: number };
export async function countUnsynced(db: ArchiveDatabase): Promise<SyncCounts> {
  const row = await db.getFirstAsync<SyncCounts>(`SELECT
    (SELECT count(*) FROM entries WHERE sync_state <> 'synced' AND conflict = '') + (SELECT count(*) FROM monthly_reflections WHERE sync_state <> 'synced' AND conflict = '') + (SELECT count(*) FROM deleted_entries) + (SELECT count(*) FROM deleted_voice)
    + (SELECT count(*) FROM voice_entries v JOIN entries e ON e.id = v.entry_id WHERE v.uploaded < 2 AND length(v.audio) > 0 AND e.conflict = '') AS waiting,
    (SELECT count(*) FROM entries WHERE conflict <> '') + (SELECT count(*) FROM monthly_reflections WHERE conflict <> '') AS conflicts`);
  return row ?? { waiting: 0, conflicts: 0 };
}

export type EntrySync = { changeId: string; state: "waiting" | "synced" | "conflict" };
export async function getEntrySync(db: ArchiveDatabase, id: string): Promise<EntrySync> {
  const row = await syncRow(db, "entry", id);
  return { changeId: row?.change_id ?? "", state: row?.conflict ? "conflict" : row?.sync_state === "synced" ? "synced" : "waiting" };
}

export type Conflict = { type: "entry"; mine: EntryChange; theirs: EntryChange } | { type: "reflection"; mine: ReflectionChange; theirs: ReflectionChange };
/** Records changed in two places, with both versions. */
export async function listConflicts(db: ArchiveDatabase): Promise<Conflict[]> {
  const found: Conflict[] = [];
  for (const { id, conflict } of await db.getAllAsync<{ id: string; conflict: string }>("SELECT id, conflict FROM entries WHERE conflict <> '' ORDER BY date DESC")) {
    const mine = await readEntryChange(db, id);
    if (mine) found.push({ type: "entry", mine, theirs: { ...noDetails, ...JSON.parse(conflict) as EntryChange } });
  }
  for (const { id, conflict } of await db.getAllAsync<{ id: string; conflict: string }>("SELECT month AS id, conflict FROM monthly_reflections WHERE conflict <> '' ORDER BY month DESC")) {
    const mine = await readReflectionChange(db, id);
    if (mine) found.push({ type: "reflection", mine, theirs: JSON.parse(conflict) as ReflectionChange });
  }
  return found;
}
/** Settles a conflict the way the person chose. History from both sides stays either way. */
export async function resolveConflict(db: ArchiveDatabase, { type, mine, theirs }: Conflict, keep: "mine" | "theirs"): Promise<void> {
  const { table, key } = stores[type];
  await transaction(db, async () => {
    // A newer version may have arrived while the choice was on screen. The person has not seen that one.
    const row = await syncRow(db, type, mine.id);
    if (!row?.conflict || (JSON.parse(row.conflict) as RemoteChange).changeId !== theirs.changeId) throw new Error("This record changed again.");
    if (keep === "theirs" && theirs.deleted) { await removeEntry(db, mine.id); return; }
    if (keep === "theirs") await writeRemote(db, theirs);
    // The other device also removed the recordings from the account, so the ones kept here are sent as new.
    else if (theirs.deleted) await renewVoice(db, "entry_id", mine.id);
    // Sent again either way, so the account also gets the history written here.
    await db.runAsync(`UPDATE ${table} SET server_version = ?, conflict = '', sync_state = 'local_only', change_id = ${newChange}, sent_id = '' WHERE ${key} = ?`, theirs.version, mine.id);
  });
}
