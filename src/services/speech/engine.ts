/** Turns speech into text. Capture only knows this shape, so one can be added or replaced without touching any screen. */
export type SpeechJob = { audio: Uint8Array; mimeType: string; durationMs: number; /** Names the archive uses, to recognise them. */ names: string[] };
export type EngineState =
  | { state: "ready" }
  /** Works once something was downloaded, which only happens after the person agrees. `bytes` is 0 when the size is not known. */
  | { state: "download"; bytes: number }
  | { state: "unavailable"; why: string };
export type SpeechEngine = {
  id: "system" | "browser" | "whisper" | "cloud";
  /** Where the sound goes. Persona never moves on to a cloud engine by itself. */
  place: "device" | "cloud";
  /** What it is, as it is shown to the person. */
  name: string;
  check: () => Promise<EngineState>;
  /** Fetches what it needs. Resolves to false when the system will finish that later. */
  prepare?: (onProgress: (part: number) => void, signal: AbortSignal) => Promise<boolean>;
  /** Frees what `prepare` fetched. */
  remove?: () => Promise<void>;
  transcribe: (job: SpeechJob, on: { text: (soFar: string) => void; progress: (part: number) => void }, signal: AbortSignal) => Promise<string>;
};
/** Nobody spoke, or it was too quiet. Another engine would hear the same. */
export class NoSpeechError extends Error { constructor() { super("No speech was heard"); } }
export class StoppedError extends Error { constructor() { super("Stopped"); } }
/** There is no room for a download. */
export class NoRoomError extends Error { constructor() { super("Not enough storage"); } }

/** Recognisers describe sounds in brackets and sometimes repeat a phrase over silence. Neither was said. */
export function tidyTranscript(text: string): string {
  const plain = text.replace(/\[[^\]]*\]|\((?:[a-z ]*(?:music|silence|noise|applause|laugh\w*|cough\w*|sigh\w*|breath\w*|wind|static|inaudible|speaking|audio)[a-z ]*)\)|[♪♫]+/gi, " ").replace(/\s+/g, " ").trim();
  const once: string[] = [];
  for (const part of plain.split(/(?<=[.!?…])\s+/)) if (!(once.at(-1) === part && once.at(-2) === part)) once.push(part);
  return once.join(" ").replace(/\s+([.,!?])/g, "$1").replace(/^[.,\s]+$/, "").trim();
}
export type Choice = { ready: SpeechEngine[]; offers: { engine: SpeechEngine; bytes: number }[]; reasons: string[] };
/** What can be used right now on this device, what could be after a download, and why the rest cannot. In order of preference. */
export async function chooseEngine(engines: SpeechEngine[]): Promise<Choice> {
  const choice: Choice = { ready: [], offers: [], reasons: [] };
  for (const engine of engines) {
    if (engine.place !== "device") continue;
    const found = await engine.check().catch((): EngineState => ({ state: "unavailable", why: `${engine.name} did not answer.` }));
    if (found.state === "ready") choice.ready.push(engine);
    else if (found.state === "download") choice.offers.push({ engine, bytes: found.bytes });
    else choice.reasons.push(found.why);
  }
  return choice;
}
/** Tries the engines one after another. The recording is only read, so it can always be tried again. */
export async function transcribe(engines: SpeechEngine[], job: SpeechJob, on: Parameters<SpeechEngine["transcribe"]>[1], signal: AbortSignal): Promise<{ text: string; engine: SpeechEngine }> {
  let problem: unknown = new Error("Nothing on this device can write this down");
  for (const engine of engines) {
    if (engine.place !== "device") continue;
    try {
      on.text(""); on.progress(0);
      const text = tidyTranscript(await engine.transcribe(job, on, signal));
      if (signal.aborted) throw new StoppedError();
      if (!text) throw new NoSpeechError();
      return { text, engine };
    } catch (error) {
      if (signal.aborted || error instanceof StoppedError) throw new StoppedError();
      // A real "nothing was said" is kept, in case a later engine fails for another reason.
      if (!(problem instanceof NoSpeechError)) problem = error;
    }
  }
  throw problem;
}
