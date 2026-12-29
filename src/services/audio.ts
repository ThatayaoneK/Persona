import { Platform } from "react-native";
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, type RecordingOptions } from "expo-audio";
import { File } from "expo-file-system";
import { openFile } from "@/services/files";

/** Speech does not need stereo, and smaller files keep the archive light. Phones may empty the cache folder at any time, even while recording, so it goes to the app's own folder. */
export const voiceRecording: RecordingOptions = { ...RecordingPresets.HIGH_QUALITY, numberOfChannels: 1, bitRate: 64000, directory: "document" };
export const maxRecordingMs = 30 * 60 * 1000;

export async function startMicrophone(): Promise<boolean> {
  const { granted } = await requestRecordingPermissionsAsync();
  if (granted) await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
  return granted;
}
/** iOS plays through the quiet earpiece while recording is allowed. */
export const stopMicrophone = () => setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });

/** Reads a finished recording, then removes the temporary copy. */
export async function readRecording(uri: string): Promise<{ audio: Uint8Array; mimeType: string }> {
  if (Platform.OS === "web") {
    const blob = await (await fetch(uri)).blob();
    URL.revokeObjectURL(uri);
    return { audio: new Uint8Array(await blob.arrayBuffer()), mimeType: blob.type || "audio/webm" };
  }
  const file = new File(uri);
  let audio: Uint8Array;
  try { audio = await file.bytes(); } catch (problem) {
    // Some phones finish writing a moment after the recorder says it stopped.
    await new Promise(resolve => { setTimeout(resolve, 600); });
    if (!file.exists) throw problem;
    audio = await file.bytes();
  }
  try { file.delete(); } catch { /* Removed when Persona next starts. */ }
  return { audio, mimeType: "audio/mp4" };
}

/** Makes stored audio playable. Call release when finished with it. */
export const openAudio = (id: string, audio: Uint8Array, mimeType: string) => openFile(id, "voice.m4a", audio, mimeType);
