import { Platform } from "react-native";
import * as DocumentPicker from "expo-document-picker";
import { Directory, File, FileMode, Paths } from "expo-file-system";
import * as ImagePicker from "expo-image-picker";
import * as Print from "expo-print";
import { isAvailableAsync, shareAsync } from "expo-sharing";
import type { ByteSource } from "@/features/export/zip";

async function handOver(uri: string, mimeType: string) {
  if (!await isAvailableAsync()) throw new Error("Sharing is not available");
  await shareAsync(uri, { mimeType });
}
/** Names come from other devices and apps, so anything that could point to another folder is taken out. */
const safeName = (name: string) => name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "-").replace(/^\.+/, "") || "file";
/** Readable copies that other apps need for a moment. */
const copies = () => new Directory(Paths.cache, "copies");
function newCopy(name: string): File {
  const folder = copies();
  folder.create({ intermediates: true, idempotent: true });
  return new File(folder, safeName(name));
}
/** Removes copies left from earlier, so nothing private stays outside the archive. Run it when Persona starts, when no other app is still reading them. */
export function clearCopies(): void {
  if (Platform.OS === "web") return;
  // The others are where the pickers, the recorder and the PDF maker leave what they hand over.
  for (const folder of [copies(), new Directory(Paths.document, "Audio"), new Directory(Paths.document, "ExpoAudio"), ...["DocumentPicker", "ImagePicker", "Audio", "ExpoAudio", "Print"].map(name => new Directory(Paths.cache, name))]) try { if (folder.exists) folder.delete(); } catch { /* Tried again next time. */ }
}
function download(name: string, content: Blob) {
  const url = URL.createObjectURL(content);
  const link = document.createElement("a");
  link.href = url; link.download = safeName(name); link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
/** Downloads a file on the web, or opens the phone's "save or send" sheet. */
export async function giveFile(name: string, bytes: Uint8Array, mimeType: string): Promise<void> {
  await giveLargeFile(name, mimeType, async write => { await write(bytes); });
}
/** The same, for a file that is made piece by piece because it may not fit in memory. */
export async function giveLargeFile(name: string, mimeType: string, make: (write: (piece: Uint8Array) => Promise<void>) => Promise<void>): Promise<void> {
  if (Platform.OS === "web") {
    // Browsers move large blobs to disk themselves.
    const pieces: Blob[] = [];
    await make(async piece => { pieces.push(new Blob([piece.slice()])); });
    download(name, new Blob(pieces, { type: mimeType }));
    return;
  }
  const file = newCopy(name);
  try {
    file.create({ overwrite: true });
    const handle = file.open(FileMode.Truncate);
    try { await make(piece => handle.writeBytes(piece)); } finally { handle.close(); }
  } catch (error) {
    try { file.delete(); } catch { /* It was never made. */ }
    throw error;
  }
  await handOver(file.uri, mimeType);
}
/** Makes a PDF on a phone. Browsers can only offer their print window, which has "Save as PDF". */
export async function givePdf(page: string): Promise<void> {
  if (Platform.OS !== "web") { await handOver((await Print.printToFileAsync({ html: page })).uri, "application/pdf"); return; }
  const frame = document.createElement("iframe");
  frame.title = "Print preview"; frame.setAttribute("aria-hidden", "true");
  frame.style.cssText = "position:fixed;width:0;height:0;border:0;visibility:hidden";
  frame.srcdoc = page;
  await new Promise<void>(resolve => { frame.onload = () => resolve(); document.body.append(frame); });
  const view = frame.contentWindow;
  if (!view) throw new Error("No print window");
  view.addEventListener("afterprint", () => setTimeout(() => frame.remove()));
  view.focus(); view.print();
}
export const maxFileSize = 20 * 1024 * 1024;
export const fileSize = (bytes: number) => `${Math.round(bytes / 1024 / 1024)} MB`;
export type PickedFile = { name: string; mimeType: string; data: Uint8Array };
type Choice = { uri: string; name: string; mimeType?: string; size?: number; file?: Blob };

async function readChoice({ uri, file }: Choice): Promise<Uint8Array> {
  if (Platform.OS === "web") return new Uint8Array(await (file ?? await (await fetch(uri)).blob()).arrayBuffer());
  return new File(uri).bytes();
}
/** Lets the person add photos or files. Ones that are too large are named and left out. */
export async function pickFiles(from: "photos" | "files"): Promise<{ picked: PickedFile[]; tooLarge: string[] }> {
  let choices: Choice[] = [];
  if (from === "photos") {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsMultipleSelection: true, quality: 1 });
    choices = (result.assets ?? []).map((asset, i) => ({ uri: asset.uri, name: asset.fileName ?? `Photo ${i + 1}.jpg`, mimeType: asset.mimeType ?? "image/jpeg", size: asset.fileSize, file: asset.file }));
  } else {
    const result = await DocumentPicker.getDocumentAsync({ type: "*/*", multiple: true, copyToCacheDirectory: true, base64: false });
    choices = result.assets ?? [];
  }
  const picked: PickedFile[] = [];
  const tooLarge: string[] = [];
  for (const choice of choices) {
    if ((choice.size ?? 0) > maxFileSize) { tooLarge.push(choice.name); continue; }
    const data = await readChoice(choice);
    if (data.length > maxFileSize) { tooLarge.push(choice.name); continue; }
    if (!data.length) throw new Error("Empty file");
    // The account refuses types it cannot read, so an unusual one is kept as plain bytes.
    picked.push({ name: choice.name.slice(-200) || "File", mimeType: /^[\w.+-]+\/[\w.+-]+$/.test(choice.mimeType ?? "") ? choice.mimeType! : "application/octet-stream", data });
  }
  return { picked, tooLarge };
}
/** Makes a stored file readable by the app itself. Call release when finished with it. */
export async function openFile(id: string, name: string, data: Uint8Array, mimeType: string): Promise<{ uri: string; release: () => void }> {
  if (Platform.OS === "web") {
    const uri = URL.createObjectURL(new Blob([data.slice()], { type: mimeType }));
    return { uri, release: () => URL.revokeObjectURL(uri) };
  }
  const file = newCopy(`${id}-${name}`);
  await file.write(data);
  return { uri: file.uri, release: () => { try { file.delete(); } catch { /* The system clears its cache folder. */ } } };
}
/** Lets the person choose a file, then reads it piece by piece with `use`. Resolves to null if they cancel. */
export async function readChosenFile<T>(type: string[], use: (source: ByteSource) => Promise<T>): Promise<T | null> {
  const result = await DocumentPicker.getDocumentAsync({ type, copyToCacheDirectory: true, base64: false });
  const choice = result.canceled ? undefined : result.assets[0];
  if (!choice) return null;
  if (Platform.OS === "web") {
    const blob = choice.file ?? await (await fetch(choice.uri)).blob();
    return use({ size: blob.size, read: async (start, length) => new Uint8Array(await blob.slice(start, start + length).arrayBuffer()) });
  }
  const file = new File(choice.uri);
  const handle = file.open(FileMode.ReadOnly);
  try { return await use({ size: handle.size ?? 0, read: (start, length) => { handle.offset = start; return handle.readBytes(length); } }); }
  finally {
    handle.close();
    try { file.delete(); } catch { /* Only a copy, which is cleared when Persona starts. */ }
  }
}
