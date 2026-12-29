import { NoRoomError, NoSpeechError, StoppedError, type SpeechEngine, type SpeechJob } from "@/services/speech/engine";
import { hexOf, quiet, speechModel } from "@/services/speech/model";

const rate = 16_000;
/** Turns any recording this browser can play into the sound that recognisers expect. */
async function samplesOf(job: SpeechJob): Promise<AudioBuffer> {
  const decoder = new OfflineAudioContext(1, 1, rate);
  const sound = await decoder.decodeAudioData(job.audio.slice().buffer);
  const mixer = new OfflineAudioContext(1, Math.max(1, Math.ceil(sound.duration * rate)), rate);
  const source = mixer.createBufferSource();
  source.buffer = sound; source.connect(mixer.destination); source.start();
  const plain = await mixer.startRendering();
  if (quiet(plain.getChannelData(0), 1)) throw new NoSpeechError();
  return plain;
}

type Recognition = EventTarget & { lang: string; continuous: boolean; interimResults: boolean; processLocally: boolean; start: (track?: MediaStreamTrack) => void; stop: () => void; abort: () => void };
type Place = { langs: string[]; processLocally: true; quality?: "dictation" };
type RecognitionKind = { new(): Recognition; available?: (place: Place) => Promise<"unavailable" | "downloadable" | "downloading" | "available">; install?: (place: Place) => Promise<boolean> };
// The older webkitSpeechRecognition sends the sound to a company's servers, so its name is not even looked at.
// Only Google Chrome on a computer has the local kind. Other browsers made from the same source can show the same names
// without what is behind them, and there the whole page crashes as soon as one is asked.
const isDesktopChrome = () => { const { userAgentData } = navigator as unknown as { userAgentData?: { mobile: boolean; brands: { brand: string }[] } }; return !!userAgentData && !userAgentData.mobile && userAgentData.brands.some(({ brand }) => brand === "Google Chrome"); };
const recognition = () => typeof window === "undefined" || !isDesktopChrome() ? undefined : (window as unknown as { SpeechRecognition?: RecognitionKind }).SpeechRecognition;
const place = (): Place => ({ langs: [/^en-/i.test(navigator.language) ? navigator.language : "en-US"], processLocally: true, quality: "dictation" });
/** The place asked for first, and American English when a browser only offers that. */
async function localPlace(): Promise<{ place: Place; state: string } | null> {
  const kind = recognition();
  if (!kind?.available || !("processLocally" in kind.prototype)) return null;
  for (const item of [place(), { ...place(), langs: ["en-US"] }]) {
    const state = await kind.available(item);
    if (state !== "unavailable") return { place: item, state };
  }
  return null;
}
/** The browser's own recogniser, and only where the browser promises to work on the computer itself. */
const browser: SpeechEngine = {
  id: "browser", place: "device", name: "This browser’s own speech recogniser",
  check: async () => {
    const found = await localPlace();
    if (!found) return { state: "unavailable", why: "This browser cannot recognise speech without sending it to a company." };
    return found.state === "available" ? { state: "ready" } : { state: "download", bytes: 0 };
  },
  prepare: async onProgress => {
    onProgress(0);
    const found = await localPlace();
    if (!found || !await recognition()?.install?.(found.place)) throw new Error("The browser could not fetch its speech recogniser");
    return true;
  },
  transcribe: async (job, on, signal) => {
    const kind = recognition(), found = await localPlace();
    if (!kind || !found) throw new Error("The browser’s recogniser is no longer there");
    const sound = await samplesOf(job);
    const context = new AudioContext();
    let quietFor: ReturnType<typeof setTimeout> | undefined;
    try {
      await context.resume();
      return await new Promise<string>((resolve, reject) => {
        const speech = new kind();
        speech.lang = found.place.langs[0]; speech.continuous = true; speech.interimResults = true; speech.processLocally = true;
        if (speech.processLocally !== true) { reject(new Error("The browser would not work on this computer")); return; }
        let text = "", failed: Error | undefined;
        const alive = () => { clearTimeout(quietFor); quietFor = setTimeout(() => { failed = new Error("The browser’s recogniser stopped answering"); speech.abort(); reject(failed); }, job.durationMs + 30_000); };
        alive();
        speech.addEventListener("result", event => {
          alive();
          const { results } = event as unknown as { results: ArrayLike<ArrayLike<{ transcript: string }>> };
          text = Array.from(results, item => item[0].transcript.trim()).join(" ");
          on.text(text);
        });
        speech.addEventListener("error", event => { const { error, message } = event as unknown as { error: string; message: string }; failed = error === "no-speech" ? new NoSpeechError() : new Error(message || error); });
        speech.addEventListener("end", () => { if (text.trim() && (!failed || failed instanceof NoSpeechError)) resolve(text); else reject(failed ?? new NoSpeechError()); });
        signal.addEventListener("abort", () => { speech.abort(); reject(new StoppedError()); }, { once: true });
        // It listens to the recording being played to it, not to the room, so it takes as long as the recording.
        const heard = context.createMediaStreamDestination();
        const source = context.createBufferSource();
        source.buffer = sound; source.connect(heard);
        source.onended = () => { setTimeout(() => speech.stop(), 800); };
        const [track] = heard.stream.getAudioTracks();
        speech.start(track); source.start();
        const began = context.currentTime;
        const progress = setInterval(() => { on.progress(Math.min(1, (context.currentTime - began) / sound.duration)); if (context.state === "closed") clearInterval(progress); }, 500);
      });
    } finally { clearTimeout(quietFor); void context.close().catch(() => undefined); }
  },
};

type Whisper = typeof import("@fugood/node-whisper-wasm");
/** Not one of the caches that the offline copy of the website looks after and clears. */
const cacheName = "speech-model";
const engineFiles = ["index.js", "worker.js", ...["", ".threads"].flatMap(kind => [`wasm/whisper-node${kind}.js`, `wasm/whisper-node${kind}.wasm`])].map(file => `/speech/${file}`);
const threaded = () => window.crossOriginIsolated === true && typeof SharedArrayBuffer !== "undefined";
/** Only the kind this browser can run is kept. */
const wanted = () => engineFiles.filter(file => !file.includes("whisper-node") || file.includes(".threads") === threaded());
const storage = () => typeof caches === "undefined" ? undefined : caches;
let loading: Promise<Whisper> | undefined;
/** Loaded from Persona's own website, only when it is used. It is a file of its own, which the app's bundle must not swallow. */
const load = () => loading ??= (new Function("file", "return import(file)")("/speech/index.js") as Promise<Whisper>).then(whisper => { whisper.configureWasm({ workerPath: "/speech/worker.js" }); return whisper; }).catch(problem => { loading = undefined; throw problem; });

async function readAll(response: Response, onProgress: (bytes: number) => void): Promise<Uint8Array<ArrayBuffer>> {
  const all = new Uint8Array(speechModel.bytes);
  const reader = response.body!.getReader();
  let at = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (at + value.length > all.length) throw new Error("The download was damaged");
    all.set(value, at); at += value.length; onProgress(at);
  }
  return all;
}
/** Whisper, running inside the page. It works in every current browser, and more slowly than on a phone. */
const whisper: SpeechEngine = {
  id: "whisper", place: "device", name: "Whisper, in this browser",
  check: async () => {
    if (typeof WebAssembly === "undefined" || typeof Worker === "undefined" || !storage()) return { state: "unavailable", why: "This browser cannot run a speech recogniser itself." };
    const cache = await storage()!.open(cacheName);
    return await cache.match(speechModel.url) ? { state: "ready" } : { state: "download", bytes: speechModel.bytes };
  },
  prepare: async (onProgress, signal) => {
    const { quota = 0, usage = 0 } = await navigator.storage?.estimate?.().catch(() => ({} as StorageEstimate)) ?? {};
    if (quota && quota - usage < speechModel.bytes * 1.5) throw new NoRoomError();
    try {
      const cache = await storage()!.open(cacheName);
      await cache.addAll(wanted());
      const response = await fetch(speechModel.url, { signal, credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store" });
      if (!response.ok || !response.body) throw new Error(`The download was refused (${response.status})`);
      const model = await readAll(response, bytes => onProgress(bytes / speechModel.bytes));
      if (hexOf(await crypto.subtle.digest("SHA-256", model)) !== speechModel.sha256) throw new Error("The download was damaged");
      await cache.put(speechModel.url, new Response(new Blob([model])));
      return true;
    } catch (problem) {
      if (signal.aborted) throw new StoppedError();
      throw problem instanceof DOMException && problem.name === "QuotaExceededError" ? new NoRoomError() : problem;
    }
  },
  remove: async () => { await storage()?.delete(cacheName); },
  transcribe: async (job, on, signal) => {
    const sound = await samplesOf(job);
    const kept = await (await storage()!.open(cacheName)).match(speechModel.url);
    if (!kept) throw new Error("The speech model is no longer in this browser");
    const { initWhisper } = await load();
    const model = URL.createObjectURL(await kept.blob());
    try {
      const context = await initWhisper({ filePath: model, useGpu: false, cacheModel: false });
      try {
        if (signal.aborted) throw new StoppedError();
        const { stop, promise } = context.transcribeData(sound.getChannelData(0).slice(), { language: "en", onProgress: percent => on.progress(percent / 100), onNewSegments: ({ segments }) => on.text(segments.map(item => item.text).join(" ")) });
        signal.addEventListener("abort", () => void stop(), { once: true });
        const { result, isAborted } = await promise;
        if (isAborted) throw new StoppedError();
        return result;
      } finally { await context.release().catch(() => undefined); }
    } finally { URL.revokeObjectURL(model); }
  },
};
export const speechEngines: SpeechEngine[] = [browser, whisper];
/** A browser reads every recording that it can play. */
export const canTranscribe = (mimeType: string) => mimeType.startsWith("audio/");
