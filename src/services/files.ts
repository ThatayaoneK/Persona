import { Platform } from "react-native";
import * as DocumentPicker from "expo-document-picker";
import { File, Paths } from "expo-file-system";
import * as Print from "expo-print";
import { isAvailableAsync, shareAsync } from "expo-sharing";

async function handOver(uri: string, mimeType: string) {
  if (!await isAvailableAsync()) throw new Error("Sharing is not available");
  await shareAsync(uri, { mimeType });
}
/** Downloads a file on the web, or opens the phone's "save or send" sheet. */
export async function giveFile(name: string, bytes: Uint8Array, mimeType: string): Promise<void> {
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
/** Lets the person choose a file. Resolves to null if they cancel. */
export async function pickFile(type: string[]): Promise<Uint8Array | null> {
  const result = await DocumentPicker.getDocumentAsync({ type, copyToCacheDirectory: true, base64: false });
  if (result.canceled || !result.assets[0]) return null;
  const { uri, file } = result.assets[0];
  if (Platform.OS === "web") return new Uint8Array(await (file ?? await (await fetch(uri)).blob()).arrayBuffer());
  return new File(uri).bytes();
}
