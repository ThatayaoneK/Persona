import { Platform } from "react-native";
import { CryptoDigestAlgorithm, digest } from "expo-crypto";
import { Directory, File, Paths } from "expo-file-system";
import { ExpoSpeechRecognitionModule as system } from "expo-speech-recognition";
import { plainWav, speechSamples } from "@/features/voice/speechAudio";
import { openFile } from "@/services/files";
import { NoRoomError, NoSpeechError, StoppedError, type SpeechEngine, type SpeechJob } from "@/services/speech/engine";
import { hexOf, quiet, speechModel } from "@/services/speech/model";

/** The sound of a recording. Persona's own recordings are speech files, and an older one has to be read by the phone itself. */
function samplesOf(job: SpeechJob): Int16Array {
  const samples = speechSamples(job.audio);
  if (!samples) throw new Error("This recording is in a format that cannot be read here");
  if (quiet(samples, 32768)) throw new NoSpeechError();
  return samples;
}

/** The English that this phone can recognise without a connection: its own first, then any other. */
const english = (installed: string[]) => {
  const own = new Intl.DateTimeFormat().resolvedOptions().locale.replace("_", "-");
  return installed.find(item => item.replace("_", "-").toLowerCase() === own.toLowerCase() && /^en\b/i.test(item)) ?? installed.find(item => /^en[-_]/i.test(item));
};
const noPhoneSpeech = "This phone has no offline speech recogniser of its own.";
/** The recogniser that comes with the phone. It is only ever asked to work on the phone itself, never over the internet. */
const phone: SpeechEngine = {
  id: "system", place: "device", name: Platform.OS === "ios" ? "This iPhone’s own speech recogniser" : "This phone’s own speech recogniser",
  check: async () => {
    if (!system.supportsOnDeviceRecognition() || (Platform.OS === "android" && Number(Platform.Version) < 33)) return { state: "unavailable", why: noPhoneSpeech };
    if (Platform.OS === "ios") return (await system.getSpeechRecognizerPermissionsAsync()).canAskAgain === false && !(await system.getSpeechRecognizerPermissionsAsync()).granted ? { state: "unavailable", why: "Speech recognition is turned off for Persona in the phone’s settings." } : { state: "ready" };
    const { installedLocales, locales } = await system.getSupportedLocales({});
    if (english(installedLocales)) return { state: "ready" };
    return english(locales) ? { state: "download", bytes: 0 } : { state: "unavailable", why: "This phone’s own speech recogniser does not offer English offline." };
  },
  prepare: async onProgress => {
    onProgress(0);
    const { locales } = await system.getSupportedLocales({});
    const { status } = await system.androidTriggerOfflineModelDownload({ locale: english(locales) ?? "en-US" });
    return status === "download_success";
  },
  transcribe: async (job, on, signal) => {
    const samples = samplesOf(job);
    if (Platform.OS === "ios" && !(await system.requestSpeechRecognizerPermissionsAsync()).granted) throw new Error("Speech recognition is not allowed in the phone’s settings");
    const lang = Platform.OS === "ios" ? english([new Intl.DateTimeFormat().resolvedOptions().locale]) ?? "en-US" : english((await system.getSupportedLocales({})).installedLocales) ?? "en-US";
    const file = await openFile(`${Date.now()}`, "speech.wav", plainWav(samples), "audio/wav");
    const listeners: { remove: () => void }[] = [];
    let quietFor: ReturnType<typeof setTimeout> | undefined;
    try {
      return await new Promise<string>((resolve, reject) => {
        const parts: string[] = [];
        let latest = "", failed: Error | undefined;
        const giveUp = () => { failed = new Error("The phone’s recogniser stopped answering"); system.abort(); reject(failed); };
        const alive = () => { clearTimeout(quietFor); quietFor = setTimeout(giveUp, 30_000); };
        alive();
        listeners.push(
          system.addListener("result", ({ results, isFinal }) => {
            alive();
            latest = results[0]?.transcript ?? "";
            if (isFinal) { if (latest.trim()) parts.push(latest.trim()); latest = ""; }
            on.text([...parts, latest].join(" ").trim());
          }),
          system.addListener("error", ({ error, message }) => { failed = error === "no-speech" || error === "speech-timeout" ? new NoSpeechError() : new Error(message || error); }),
          system.addListener("end", () => {
            const text = [...parts, latest].join(" ").trim();
            // It may report silence after the last sentence, which takes nothing away from what was heard.
            if (text && (!failed || failed instanceof NoSpeechError)) resolve(text); else reject(failed ?? new NoSpeechError());
          }),
        );
        signal.addEventListener("abort", () => { system.abort(); reject(new StoppedError()); }, { once: true });
        system.start({
          lang, requiresOnDeviceRecognition: true, interimResults: true, continuous: true, maxAlternatives: 1, addsPunctuation: true, contextualStrings: job.names.slice(0, 100), iosTaskHint: "dictation",
          audioSource: { uri: file.uri, audioChannels: 1, audioEncoding: 2, sampleRate: 16_000 },
        });
      });
    } finally { clearTimeout(quietFor); for (const listener of listeners) listener.remove(); file.release(); }
  },
};

const folder = () => new Directory(Paths.document, "speech");
const modelFile = () => new File(folder(), speechModel.file);
/** Whisper, running on the phone. The model is fetched once, after the person agreed. */
const whisper: SpeechEngine = {
  id: "whisper", place: "device", name: "Whisper, on this phone",
  check: async () => modelFile().exists && modelFile().size === speechModel.bytes ? { state: "ready" } : { state: "download", bytes: speechModel.bytes },
  prepare: async (onProgress, signal) => {
    if (Paths.availableDiskSpace < speechModel.bytes * 1.5) throw new NoRoomError();
    folder().create({ intermediates: true, idempotent: true });
    // Fetched under another name, so half a file is never taken for the model.
    const part = new File(folder(), "arriving");
    if (part.exists) part.delete();
    try {
      await File.createDownloadTask(speechModel.url, part, { signal, onProgress: ({ bytesWritten }) => onProgress(Math.min(1, bytesWritten / speechModel.bytes)) }).downloadAsync();
      if (hexOf(await digest(CryptoDigestAlgorithm.SHA256, await part.bytes())) !== speechModel.sha256) throw new Error("The download was damaged");
      if (modelFile().exists) modelFile().delete();
      await part.move(modelFile());
      return true;
    } catch (problem) {
      try { new File(folder(), "arriving").delete(); } catch { /* It was never made. */ }
      throw signal.aborted ? new StoppedError() : problem;
    }
  },
  remove: async () => { if (folder().exists) folder().delete(); },
  transcribe: async (job, on, signal) => {
    const samples = samplesOf(job);
    const { initWhisper } = await import("@/services/speech/whisper");
    // Opened for each recording and closed after it, because it takes a lot of memory.
    const context = await initWhisper({ filePath: modelFile().uri, useGpu: Platform.OS === "ios", useCoreMLIos: false });
    try {
      if (signal.aborted) throw new StoppedError();
      const { stop, promise } = context.transcribeData(samples.buffer as ArrayBuffer, { language: "en", onProgress: percent => on.progress(percent / 100) });
      const abort = () => void stop();
      signal.addEventListener("abort", abort, { once: true });
      const { result, isAborted } = await promise;
      signal.removeEventListener("abort", abort);
      if (isAborted) throw new StoppedError();
      return result;
    } finally { await context.release().catch(() => undefined); }
  },
};
export const speechEngines: SpeechEngine[] = [phone, whisper];
/** Persona's recordings can be read, and so can nothing else on a phone. */
export const canTranscribe = (mimeType: string) => mimeType === "audio/wav";
