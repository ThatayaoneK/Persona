import { strFromU8, strToU8, Zip, ZipDeflate, ZipPassThrough, type ZipInputFile } from "fflate";
import { isDateKey } from "../../lib/dates.ts";
import { entryKinds, entryStatuses, isMoment, noDetails, type ArchiveEntry, type VoiceNote } from "../../types/entry.ts";
import { DamagedZipError, openZip, type ByteSource } from "./zip.ts";

export type Reflection = { month: string; note: string; updatedAt: string };
/** A recording or file. Its content is read only when needed, and is null if it was removed in the meantime. */
export type BackupFile = VoiceNote & { entryId: string; read: () => Promise<Uint8Array | null> };
export type Backup = { entries: ArchiveEntry[]; reflections: Reflection[]; voice: BackupFile[] };
/** Where a recording or file goes in the ZIP. The id keeps two files with one name apart. */
const pathFor = (note: { id: string; name: string; mimeType: string }) => note.name ? `files/${note.id}-${note.name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "-")}` : `voice-notes/${note.id}.${extension(note.mimeType)}`;
const extension = (mimeType: string) => mimeType.includes("wav") ? "wav" : mimeType.includes("mp4") ? "m4a" : mimeType.includes("ogg") ? "ogg" : "webm";

function csv(entries: ArchiveEntry[]): string {
  // A leading quote stops spreadsheet apps from running text as a formula.
  const cell = (value: string | number) => `"${String(value).replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""')}"`;
  const rows = entries.filter(isMoment).map(entry => [entry.date, entry.title, entry.area, entry.extra.unsorted ? "" : entry.kind, entry.status, entry.progress, entry.startDate, entry.targetDate, entry.completedDate, entry.project, entry.client, entry.links.join(" "), entry.note]);
  return `\uFEFF${[["Date", "Title", "Workspace", "Type", "Status", "Progress", "Start date", "Target date", "Completed", "Project", "Client", "Links", "Notes"], ...rows].map(row => row.map(cell).join(",")).join("\r\n")}`;
}

/** The largest ZIP that every app can open. */
const maxSize = 4_000_000_000;
export class BackupTooLargeError extends Error {}

/**
 * Everything in the archive in one ZIP: readable files, plus archive.json, which can be restored.
 * Handed to `write` piece by piece, with one photo in memory at a time. Returns how many recordings and files it holds.
 */
export async function writeBackup({ entries, reflections, voice }: Backup, exportedAt: string, write: (piece: Uint8Array) => Promise<void> | void): Promise<number> {
  let pieces: Uint8Array[] = [];
  let failure: Error | null = null;
  let size = 0;
  const zip = new Zip((error, piece) => { if (error) failure = error; else pieces.push(piece); });
  const add = async (file: ZipInputFile & { push: (bytes: Uint8Array, last: boolean) => void }, content: Uint8Array) => {
    zip.add(file);
    file.push(content, true);
    await flush();
  };
  const flush = async () => {
    if (failure) throw failure;
    const ready = pieces;
    pieces = [];
    for (const piece of ready) {
      size += piece.length;
      if (size > maxSize) throw new BackupTooLargeError();
      if (piece.length) await write(piece);
    }
  };
  const files = [];
  for (const { read, ...note } of voice) {
    const content = await read();
    if (!content?.length) continue;
    const file = pathFor(note);
    // Photos and recordings are already compressed.
    await add(new ZipPassThrough(file), content);
    files.push({ ...note, file });
  }
  await add(new ZipDeflate("archive.json", { level: 6 }), strToU8(JSON.stringify({ format: "persona-archive", version: 2, exportedAt, entries, reflections, voice: files }, null, 2)));
  await add(new ZipDeflate("entries.csv", { level: 6 }), strToU8(csv(entries)));
  await add(new ZipDeflate("README.txt", { level: 6 }), strToU8(`Persona archive, exported ${exportedAt}\n\narchive.json  every entry with its history, plans and reflections. Persona can restore from this file.\nentries.csv   your entries, for a spreadsheet\nvoice-notes   your recordings\nfiles         your photos and files\n\nThis file is not encrypted. Keep it somewhere private.\n`));
  zip.end();
  await flush();
  return files.length;
}

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === "string";
const isId = (value: unknown): value is string => isText(value) && value.length > 0 && value.length <= 200;
const isMonth = (value: unknown): value is string => isText(value) && isDateKey(`${value}-01`);
const optionalDate = (value: unknown) => value === "" || (isText(value) && isDateKey(value));
const isTexts = (value: unknown): value is string[] => Array.isArray(value) && value.every(isText);
function isEntry(value: unknown): value is ArchiveEntry {
  return isObject(value) && isText(value.project) && isText(value.client) && isTexts(value.links) && isTexts(value.related) && isObject(value.extra) && isId(value.id) && isText(value.title) && !!value.title.trim() && isText(value.note) && isText(value.updatedAt)
    && (value.area === "Personal" || value.area === "Work") && entryKinds.some(kind => kind === value.kind) && entryStatuses.some(status => status === value.status)
    && typeof value.progress === "number" && value.progress >= 0 && value.progress <= 100 && isText(value.date) && isDateKey(value.date)
    && [value.startDate, value.targetDate, value.completedDate].every(optionalDate) && Array.isArray(value.plannedMonths) && value.plannedMonths.every(isMonth)
    && Array.isArray(value.history) && value.history.every(item => isObject(item) && isId(item.id) && isText(item.date) && isText(item.text));
}
export class BackupError extends Error {}

const foreign = "This is not a Persona backup. Choose the ZIP file that Persona exported.";
const damaged = () => new BackupError("This backup is incomplete or damaged, so nothing was restored.");

/** Reads a backup and checks every record and file first, so a damaged one is refused instead of partly restored. */
export async function readBackup(source: ByteSource): Promise<Backup> {
  try { return await checkBackup(source); }
  catch (error) { throw error instanceof DamagedZipError ? damaged() : error; }
}
async function checkBackup(source: ByteSource): Promise<Backup> {
  const files = await openZip(source);
  // A computer may have unpacked the backup, and packing it again can add a folder around everything.
  const main = files?.get("archive.json") ?? [...files?.values() ?? []].find(file => file.name.endsWith("/archive.json"));
  if (!files || !main) throw new BackupError(foreign);
  const folder = main.name.slice(0, -"archive.json".length);
  let data: unknown;
  const words = strFromU8(await main.read());
  try { data = JSON.parse(words); } catch { throw new BackupError(foreign); }
  if (!isObject(data) || data.format !== "persona-archive") throw new BackupError(foreign);
  if (data.version !== 1 && data.version !== 2) throw new BackupError("This backup was made by a newer version of Persona. Update Persona, then try again.");
  const { reflections, voice } = data;
  // The first version had no projects, clients, links or linked entries. The second got `extra` later.
  const entries: unknown = Array.isArray(data.entries) ? data.entries.map((entry: unknown) => isObject(entry) ? { ...(data.version === 1 ? noDetails : { extra: {} }), ...entry } : entry) : data.entries;
  if (!Array.isArray(entries) || !entries.every(isEntry) || !Array.isArray(reflections) || !Array.isArray(voice)) throw damaged();
  if (!reflections.every((item): item is Reflection => isObject(item) && isMonth(item.month) && isText(item.note) && isText(item.updatedAt))) throw damaged();
  const ids = new Set(entries.map(entry => entry.id));
  if (ids.size !== entries.length || new Set(reflections.map(item => item.month)).size !== reflections.length) throw damaged();
  const found: BackupFile[] = [];
  for (const item of voice as unknown[]) {
    if (!isObject(item) || !isId(item.id) || !isId(item.entryId) || !ids.has(item.entryId) || !isText(item.recordedAt) || typeof item.durationMs !== "number" || !isText(item.mimeType) || !isText(item.file)) throw damaged();
    const name = item.name ?? "";
    const file = files.get(folder + item.file);
    if (!isText(name) || !file) throw damaged();
    // Read once now, only to know that it is whole.
    await file.read();
    found.push({ id: item.id, name, entryId: item.entryId, recordedAt: item.recordedAt, durationMs: item.durationMs, mimeType: item.mimeType, read: file.read });
  }
  if (new Set(found.map(note => note.id)).size !== found.length) throw damaged();
  return { entries, reflections: reflections.map(({ month, note, updatedAt }) => ({ month, note, updatedAt })), voice: found };
}
