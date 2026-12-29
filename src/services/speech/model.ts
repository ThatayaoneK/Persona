/**
 * The speech model that Whisper uses on phones and in browsers: OpenAI's "base.en" in the compact form of whisper.cpp.
 * It is English only. It comes from the project's own page, at one fixed version, and is checked before it is used.
 */
export const speechModel = {
  file: "ggml-base.en-q5_1.bin",
  url: "https://huggingface.co/ggerganov/whisper.cpp/resolve/5359861c739e955e79d9a303bcbc70fb988958b1/ggml-base.en-q5_1.bin",
  bytes: 59_721_011,
  sha256: "4baf70dd0d7c4247ba2b81fafd9c01005ac77c2f9ef064e00dcf195d0e2fdd2f",
};
export const hexOf = (hash: ArrayBuffer) => [...new Uint8Array(hash)].map(byte => byte.toString(16).padStart(2, "0")).join("");
/** Below this, there is nothing that could be a voice. */
export const quiet = (samples: ArrayLike<number>, full: number) => { let most = 0; for (let i = 0; i < samples.length; i++) most = Math.max(most, Math.abs(samples[i])); return most < full * 0.004; };
