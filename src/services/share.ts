import { Platform, Share } from "react-native";

/** The phone's share sheet, or the clipboard on the web. Resolves to what happened, or null if it was cancelled. */
export async function shareMessage(message: string): Promise<"shared" | "copied" | null> {
  if (Platform.OS === "web") { await navigator.clipboard.writeText(message); return "copied"; }
  const result = await Share.share({ message });
  return result.action === Share.sharedAction ? "shared" : null;
}
