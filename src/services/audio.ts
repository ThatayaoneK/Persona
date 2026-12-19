import { AudioModule, RecordingPresets, setAudioModeAsync, useAudioRecorder } from "expo-audio";

export async function requestMicrophonePermission() {
  const result = await AudioModule.requestRecordingPermissionsAsync();
  return result.granted;
}

export async function prepareRecording() {
  await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
}

export function usePersonaRecorder() {
  return useAudioRecorder(RecordingPresets.HIGH_QUALITY);
}
