import { MicrophoneError, type Recorder, type RecorderEvents } from "@/services/recording";

const pieceMs = 3000;
/** The first one a browser can both record and play. Safari only knows the last. */
const formats = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/webm", "audio/mp4"];

/** Records in pieces, so what was said is safe while the person is still speaking. */
export async function startRecorder({ onPiece, onStopped }: RecorderEvents): Promise<Recorder> {
  if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) throw new MicrophoneError("unsupported");
  let stream: MediaStream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
  catch (problem) { throw new MicrophoneError(problem instanceof DOMException && problem.name === "NotAllowedError" ? "denied" : problem instanceof DOMException && problem.name === "NotFoundError" ? "missing" : "busy", problem instanceof Error ? `${problem.name}: ${problem.message}` : ""); }
  const free = () => { for (const track of stream.getTracks()) track.stop(); };
  let recorder: MediaRecorder;
  try { recorder = new MediaRecorder(stream, { mimeType: formats.find(type => MediaRecorder.isTypeSupported(type)), audioBitsPerSecond: 64000 }); }
  catch { free(); throw new MicrophoneError("unsupported"); }
  let started = Date.now(), ended = 0, asked = false, size = 0, loudest = 0;
  const elapsedMs = () => (ended || Date.now()) - started;
  // Measures only whether there is any sound. It is not needed for the recording itself.
  let context: AudioContext | undefined;
  let meter: ReturnType<typeof setInterval> | undefined;
  try {
    context = new AudioContext();
    const analyser = context.createAnalyser();
    context.createMediaStreamSource(stream).connect(analyser);
    const levels = new Float32Array(analyser.fftSize);
    meter = setInterval(() => { analyser.getFloatTimeDomainData(levels); for (const level of levels) loudest = Math.max(loudest, Math.abs(level)); }, 200);
  } catch { loudest = 1; }
  // Pieces are read one after another, so they keep their order.
  let reading: Promise<unknown> = Promise.resolve();
  recorder.ondataavailable = ({ data }) => {
    if (!data.size) return;
    size += data.size;
    const at = elapsedMs();
    reading = reading.then(async () => onPiece(new Uint8Array(await data.arrayBuffer()), at));
  };
  const over = new Promise<void>(resolve => {
    recorder.onstop = () => { ended ||= Date.now(); clearInterval(meter); void context?.close().catch(() => undefined); free(); void reading.then(() => { resolve(); if (!asked) onStopped(size ? "taken" : "silent"); }); };
  });
  const end = () => { if (recorder.state !== "inactive") { ended = Date.now(); recorder.stop(); } };
  // For example when a headset is unplugged, or the permission is taken back.
  for (const track of stream.getTracks()) track.onended = end;
  recorder.onerror = end;
  recorder.start(pieceMs); started = Date.now();
  // The part after the first semicolon names the codec, which the account does not need.
  return { mimeType: recorder.mimeType.split(";")[0] || "audio/webm", elapsedMs, heardSomething: () => loudest > 0.002, stop: async () => { asked = true; end(); await over; } };
}
