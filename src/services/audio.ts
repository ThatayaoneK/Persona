import { Platform } from "react-native";
import { requestRecordingPermissionsAsync, setAudioModeAsync } from "expo-audio";
import { openFile } from "@/services/files";

export const maxRecordingMs = 30 * 60 * 1000;

export async function startMicrophone(): Promise<boolean> {
  // A browser asks by itself when the microphone is opened, and says then why it could not be.
  if (Platform.OS === "web") return true;
  const { granted } = await requestRecordingPermissionsAsync();
  if (granted) await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
  return granted;
}
/** iOS plays through the quiet earpiece while recording is allowed. */
export const stopMicrophone = () => setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });

/** Makes stored audio playable. Some players go by the name, so it fits the kind of sound. Call release when finished with it. */
export const openAudio = (id: string, audio: Uint8Array, mimeType: string) => openFile(id, mimeType === "audio/wav" ? "voice.wav" : mimeType === "audio/webm" ? "voice.webm" : mimeType === "audio/ogg" ? "voice.ogg" : "voice.m4a", audio, mimeType);
