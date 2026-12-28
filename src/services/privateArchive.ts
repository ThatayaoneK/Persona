import { File } from "expo-file-system";
import { getRandomBytes } from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import { defaultDatabaseDirectory, openDatabaseAsync, type SQLiteDatabase } from "expo-sqlite";
import { initializeDatabase } from "@/services/database";

/** Where phones kept the archive before it was encrypted, and still do when a phone cannot encrypt it. */
const plainName = "persona.db";
const privateName = "persona-private.db";
/** An encrypted copy that is still being made or checked. */
const draftName = "persona-draft.db";
const keyName = "persona-archive-key";

/** The archive is encrypted, and this phone no longer has the key. This happens when an archive was copied from another phone. */
export class LockedArchiveError extends Error {}

const folder = () => String(defaultDatabaseDirectory);
const fileUri = (path: string) => path.startsWith("file://") ? path : `file://${path}`;
const file = (name: string) => new File(`${fileUri(folder())}/${name}`);
/** SQLite keeps the newest changes in files next to the archive. */
function removeArchive(name: string) {
  for (const end of ["", "-wal", "-shm", "-journal"]) { const found = file(name + end); if (found.exists) found.delete(); }
}
/** A raw key, as SQLCipher writes it. It holds only hexadecimal digits, so it is safe inside a statement. */
const literal = (key: string) => `"x'${key}'"`;

async function open(name: string, key?: string): Promise<SQLiteDatabase> {
  const db = await openDatabaseAsync(name, { useNewConnection: true });
  try {
    if (key) await db.execAsync(`PRAGMA key = ${literal(key)}`);
    // The first read is what shows whether the key fits.
    await db.getFirstAsync("SELECT count(*) FROM sqlite_master");
    return db;
  } catch (error) { await db.closeAsync().catch(() => undefined); throw error; }
}
/** False in Expo Go, whose SQLite ignores a key without saying so. */
async function canEncrypt(): Promise<boolean> {
  const db = await openDatabaseAsync(":memory:", { useNewConnection: true });
  try { return !!(await db.getFirstAsync<{ cipher_version: string }>("PRAGMA cipher_version"))?.cipher_version; }
  finally { await db.closeAsync(); }
}
async function keepKey(): Promise<string> {
  const known = await SecureStore.getItemAsync(keyName);
  if (known) return known;
  const key = Array.from(getRandomBytes(32), byte => byte.toString(16).padStart(2, "0")).join("");
  await SecureStore.setItemAsync(keyName, key);
  // Nothing is encrypted with a key that did not stay.
  if (await SecureStore.getItemAsync(keyName) !== key) throw new Error("The key was not kept.");
  return key;
}
/** How many rows each table has, to compare two copies. */
async function contents(db: SQLiteDatabase): Promise<string> {
  const tables = await db.getAllAsync<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name");
  const counts: string[] = [];
  for (const { name } of tables) counts.push(`${name} ${(await db.getFirstAsync<{ n: number }>(`SELECT count(*) AS n FROM "${name}"`))?.n}`);
  return `${(await db.getFirstAsync<{ user_version: number }>("PRAGMA user_version"))?.user_version} ${counts.join()}`;
}
/** Makes an encrypted copy of the archive that is already here. The original goes only after the copy was opened and checked. */
async function encryptExisting(key: string): Promise<void> {
  const plain = await open(plainName);
  let before: string;
  try {
    const version = (await plain.getFirstAsync<{ user_version: number }>("PRAGMA user_version"))?.user_version ?? 0;
    before = await contents(plain);
    await plain.runAsync(`ATTACH DATABASE ? AS draft KEY ${literal(key)}`, `${folder().replace(/^file:\/\//, "")}/${draftName}`);
    await plain.getFirstAsync("SELECT sqlcipher_export('draft')");
    await plain.execAsync(`PRAGMA draft.user_version = ${version}; DETACH DATABASE draft;`);
  } finally { await plain.closeAsync(); }
  const draft = await open(draftName, key);
  try {
    if (await contents(draft) !== before) throw new Error("The encrypted copy is not complete.");
    if ((await draft.getAllAsync("PRAGMA cipher_integrity_check")).length) throw new Error("The encrypted copy is damaged.");
  } finally { await draft.closeAsync(); }
}

export type OpenArchive = { db: SQLiteDatabase; encrypted: boolean };
let opening: Promise<OpenArchive> | null = null;
/** Every caller gets the same open archive. One that failed is tried again. */
export function openPrivateArchive(): Promise<OpenArchive> {
  return opening ??= openOrEncrypt().catch(error => { opening = null; throw error; });
}
/**
 * Opens the archive on a phone, encrypted with a key that only this phone's secure storage holds.
 * An archive from before that is encrypted the first time. If that cannot be done, it stays as it was and is tried again next time.
 */
async function openOrEncrypt(): Promise<OpenArchive> {
  if (!file(privateName).exists) {
    try {
      if (!await canEncrypt()) throw new Error("This build cannot encrypt.");
      const key = await keepKey();
      removeArchive(draftName);
      if (file(plainName).exists) await encryptExisting(key);
      else await (await open(draftName, key)).closeAsync();
      if (file(draftName).exists) file(draftName).rename(privateName);
    } catch {
      removeArchive(draftName);
      const db = await open(plainName);
      await initializeDatabase(db);
      return { db, encrypted: false };
    }
  }
  const key = await SecureStore.getItemAsync(keyName);
  if (!key) throw new LockedArchiveError();
  const db = await open(privateName, key);
  await initializeDatabase(db);
  // Only reached once the encrypted one works, also when Persona was stopped half way the time before.
  removeArchive(plainName);
  return { db, encrypted: true };
}
/** Moves an archive that cannot be unlocked out of the way, without deleting it, so a new one can start. */
export function setLockedArchiveAside(): void {
  const name = `persona-locked-${Date.now()}.db`;
  for (const end of ["-wal", "-shm", ""]) { const found = file(privateName + end); if (found.exists) found.rename(name + end); }
}
