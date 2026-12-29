export type WhisperContext = {
  /** Plain 16-bit samples, one channel, 16,000 a second. */
  transcribeData: (samples: ArrayBuffer, options: { language: string; onProgress?: (percent: number) => void }) => { stop: () => Promise<void>; promise: Promise<{ result: string; isAborted: boolean }> };
  release: () => Promise<void>;
};
export function initWhisper(options: { filePath: string; useGpu: boolean; useCoreMLIos: boolean }): Promise<WhisperContext>;
