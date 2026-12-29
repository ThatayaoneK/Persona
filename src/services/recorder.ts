import { AudioModule } from "expo-audio";
import { AppState } from "react-native";
import { speechEncoder, speechType } from "@/features/voice/speechAudio";
import type { Recorder, RecorderEvents } from "@/services/recording";

/** How much is gathered before it is kept, so little is lost when a phone stops Persona. */
const pieceMs = 3000;
/** A microphone delivers ten times a second. This long without anything means the phone took it away. */
const silentMs = 6000;

/** Listens to the microphone itself, because Android's own recorder throws everything away when it cannot finish a file. */
export async function startRecorder({ onPiece, onStopped }: RecorderEvents): Promise<Recorder> {
  const stream = new AudioModule.AudioStream({ sampleRate: 16_000, channels: 1, encoding: "int16" });
  let encoder: ReturnType<typeof speechEncoder> | undefined;
  let waiting: Uint8Array[] = [], waitingSize = 0, total = 0, loudest = 0, last = Date.now(), over = false;
  const elapsedMs = () => Math.round(total / 16);
  const flush = () => {
    if (!waitingSize) return;
    const piece = new Uint8Array(waitingSize);
    let at = 0;
    for (const part of waiting) { piece.set(part, at); at += part.length; }
    waiting = []; waitingSize = 0;
    onPiece(piece, elapsedMs());
  };
  const listener = stream.addListener("audioStreamBuffer", ({ data, sampleRate, channels }) => {
    if (over) return;
    encoder ??= speechEncoder(sampleRate, channels);
    const heard = encoder(new Int16Array(data, 0, data.byteLength >> 1));
    last = Date.now(); loudest = Math.max(loudest, heard.loudest);
    waiting.push(heard.data); waitingSize += heard.data.length; total += heard.data.length;
    if (waitingSize >= pieceMs * 16) flush();
  });
  const release = () => { over = true; clearInterval(watch); listener.remove(); appState.remove(); try { stream.stop(); } catch { /* It had stopped. */ } try { stream.release(); } catch { /* Already released. */ } };
  const watch = setInterval(() => { if (!over && AppState.currentState === "active" && Date.now() - last > silentMs) { flush(); release(); onStopped(total ? "taken" : "silent"); } }, 1000);
  // A phone may stop Persona at any time once it is out of view.
  const appState = AppState.addEventListener("change", state => { if (state === "active") last = Date.now(); else flush(); });
  try { await stream.start(); } catch (problem) { release(); throw problem; }
  last = Date.now();
  return {
    mimeType: speechType, elapsedMs, heardSomething: () => loudest > 60,
    stop: async () => {
      if (over) return;
      // The last words may still be on their way.
      await new Promise(resolve => { setTimeout(resolve, 250); });
      flush(); release();
    },
  };
}
