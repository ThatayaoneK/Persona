/**
 * Speech as phones keep it: one channel, 16,000 samples a second, in a WAV file with G.711 µ-law, which every phone and
 * browser can play. It takes about 1 MB a minute. Each sample stands on its own, so a recording that is cut off is still
 * whole up to that point.
 */
export const speechRate = 16_000;
export const speechType = "audio/wav";
const headerSize = 58;

function encode(sample: number): number {
  const sign = sample < 0 ? 0x80 : 0;
  const size = Math.min(Math.abs(sample), 32635) + 132;
  const exponent = 24 - Math.clz32(size);
  return ~(sign | (exponent << 4) | ((size >> (exponent + 3)) & 15)) & 255;
}
const decoded = Int16Array.from({ length: 256 }, (_, i) => {
  const code = ~i & 255;
  const size = ((((code & 15) << 3) + 132) << ((code >> 4) & 7)) - 132;
  return code & 0x80 ? -size : size;
});

/** Turns what a microphone delivers into µ-law at 16,000 samples a second, piece by piece, without a gap between pieces. */
export function speechEncoder(rate: number, channels = 1) {
  const step = rate / speechRate;
  // Each new sample is the average of the ones it stands for, or lies between two of them when there are fewer.
  let position = 0, sum = 0, weight = 0, last = 0;
  return (samples: Int16Array): { data: Uint8Array; loudest: number } => {
    const frames = Math.floor(samples.length / channels);
    const out: number[] = [];
    let loudest = 0;
    for (let i = 0; i < frames; i++) {
      let value = 0;
      for (let c = 0; c < channels; c++) value += samples[i * channels + c];
      value /= channels;
      loudest = Math.max(loudest, Math.abs(value));
      if (step === 1) { out.push(encode(Math.round(value))); continue; }
      if (step > 1) {
        let left = 1;
        while (position + left >= step) { const part = step - position; sum += value * part; weight += part; out.push(encode(Math.round(sum / weight))); left -= part; position = sum = weight = 0; }
        sum += value * left; weight += left; position += left;
      } else {
        while (position < 1) { out.push(encode(Math.round(last + (value - last) * position))); position += step; }
        position -= 1;
      }
      last = value;
    }
    return { data: Uint8Array.from(out), loudest };
  };
}
const ascii = (view: DataView, at: number, word: string) => { for (let i = 0; i < word.length; i++) view.setUint8(at + i, word.charCodeAt(i)); };
/** Puts the start of a WAV file before µ-law speech. */
export function finishSpeech(data: Uint8Array): Uint8Array {
  const file = new Uint8Array(headerSize + data.length + data.length % 2);
  const view = new DataView(file.buffer);
  ascii(view, 0, "RIFF"); view.setUint32(4, file.length - 8, true); ascii(view, 8, "WAVEfmt ");
  view.setUint32(16, 18, true); view.setUint16(20, 7, true); view.setUint16(22, 1, true); view.setUint32(24, speechRate, true); view.setUint32(28, speechRate, true); view.setUint16(32, 1, true); view.setUint16(34, 8, true); view.setUint16(36, 0, true);
  ascii(view, 38, "fact"); view.setUint32(42, 4, true); view.setUint32(46, data.length, true); ascii(view, 50, "data"); view.setUint32(54, data.length, true);
  file.set(data, headerSize);
  return file;
}
/** The samples of a recording made by `finishSpeech`, or null for any other kind of audio. */
export function speechSamples(file: Uint8Array): Int16Array | null {
  if (file.length < headerSize) return null;
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
  const word = (at: number) => String.fromCharCode(...file.subarray(at, at + 4));
  if (word(0) !== "RIFF" || word(8) !== "WAVE" || view.getUint16(20, true) !== 7 || view.getUint16(22, true) !== 1 || view.getUint32(24, true) !== speechRate || word(50) !== "data") return null;
  const data = file.subarray(headerSize, headerSize + Math.min(view.getUint32(54, true), file.length - headerSize));
  const samples = new Int16Array(data.length);
  for (let i = 0; i < data.length; i++) samples[i] = decoded[data[i]];
  return samples;
}
/** The same samples as a plain 16-bit WAV file, for recognisers that want one. */
export function plainWav(samples: Int16Array): Uint8Array {
  const file = new Uint8Array(44 + samples.length * 2);
  const view = new DataView(file.buffer);
  ascii(view, 0, "RIFF"); view.setUint32(4, file.length - 8, true); ascii(view, 8, "WAVEfmt ");
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true); view.setUint32(24, speechRate, true); view.setUint32(28, speechRate * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  ascii(view, 36, "data"); view.setUint32(40, samples.length * 2, true);
  new Int16Array(file.buffer, 44).set(samples);
  return file;
}
