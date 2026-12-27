import { Platform } from "react-native";
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, type RecordingOptions } from "expo-audio";
import { File, Paths } from "expo-file-system";

/** Speech does not need stereo, and smaller files keep the archive light. */
export const voiceRecording: RecordingOptions = { ...RecordingPresets.HIGH_QUALITY, numberOfChannels: 1, bitRate: 64000 };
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
  const audio = await file.bytes();
  try { file.delete(); } catch { /* The system clears its cache folder. */ }
  return { audio, mimeType: "audio/mp4" };
}

/** Makes stored audio playable. Call release when finished with it. */
export async function openAudio(id: string, audio: Uint8Array, mimeType: string): Promise<{ uri: string; release: () => void }> {
  if (Platform.OS === "web") {
    const uri = URL.createObjectURL(new Blob([audio.slice()], { type: mimeType }));
    return { uri, release: () => URL.revokeObjectURL(uri) };
  }
  const file = new File(Paths.cache, `voice-${id}.m4a`);
  await file.write(audio);
  return { uri: file.uri, release: () => { try { file.delete(); } catch { /* The system clears its cache folder. */ } } };
}
