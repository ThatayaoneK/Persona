/** Why a recording ended by itself: the device took the microphone away, or never delivered any sound. */
export type StopReason = "taken" | "silent";
export type RecorderEvents = { /** A few seconds of sound, in order. */ onPiece: (data: Uint8Array, elapsedMs: number) => void; onStopped: (reason: StopReason) => void };
export type Recorder = {
  mimeType: string;
  elapsedMs: () => number;
  /** False while the microphone has delivered nothing but silence. */
  heardSomething: () => boolean;
  /** Ends it. Every piece has been handed over once this is done. */
  stop: () => Promise<void>;
};
export type MicrophoneProblem = "denied" | "missing" | "busy" | "unsupported";
export class MicrophoneError extends Error {
  problem: MicrophoneProblem;
  /** What the device said, when that could help. */
  reason: string;
  constructor(problem: MicrophoneProblem, reason = "") { super(problem); this.problem = problem; this.reason = reason; }
}
