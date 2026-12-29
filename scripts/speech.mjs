// Run before `expo export --platform web`. Copies the speech recogniser out of its package, so the website serves it itself.
// Its files are only fetched by someone who chose to use them, so scripts/offline.mjs leaves them out of the offline copy.
import { cpSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const from = dirname(fileURLToPath(import.meta.resolve("@fugood/node-whisper-wasm")));
const to = fileURLToPath(new URL("../public/speech/", import.meta.url));
rmSync(to, { recursive: true, force: true });
mkdirSync(to, { recursive: true });
for (const item of ["index.js", "worker.js", "wasm"]) cpSync(join(from, item), join(to, item), { recursive: true });
