import { Platform } from "react-native";
import * as DocumentPicker from "expo-document-picker";
import { File, Paths } from "expo-file-system";
import * as ImagePicker from "expo-image-picker";
import * as Print from "expo-print";
import { isAvailableAsync, shareAsync } from "expo-sharing";

async function handOver(uri: string, mimeType: string) {
  if (!await isAvailableAsync()) throw new Error("Sharing is not available");
  await shareAsync(uri, { mimeType });
}
/** Names come from other devices and apps, so anything that could point to another folder is taken out. */
const safeName = (name: string) => name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "-").replace(/^\.+/, "") || "file";
/** Downloads a file on the web, or opens the phone's "save or send" sheet. */
export async function giveFile(fileName: string, bytes: Uint8Array, mimeType: string): Promise<void> {
  const name = safeName(fileName);
  if (Platform.OS === "web") {
    const url = URL.createObjectURL(new Blob([bytes.slice()], { type: mimeType }));
    const link = document.createElement("a");
    link.href = url; link.download = name; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    return;
  }
  const file = new File(Paths.cache, name);
  await file.write(bytes);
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
  const file = new File(Paths.cache, `${id}-${safeName(name)}`);
  await file.write(data);
  return { uri: file.uri, release: () => { try { file.delete(); } catch { /* The system clears its cache folder. */ } } };
}
/** Lets the person choose a file. Resolves to null if they cancel. */
export async function pickFile(type: string[]): Promise<Uint8Array | null> {
  const result = await DocumentPicker.getDocumentAsync({ type, copyToCacheDirectory: true, base64: false });
  if (result.canceled || !result.assets[0]) return null;
  return readChoice(result.assets[0]);
}
