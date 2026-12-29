// Speaks a real sentence into the exported website and lets the real Whisper write it down: node e2e/whisper.mjs [folder for pictures]
// This fetches the speech model (about 57 MB) from the address in src/services/speech/model.ts, as a person's browser would.
import { mkdtempSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { plainWav, speechSamples } from "../src/features/voice/speechAudio.ts";
import { speechModel } from "../src/services/speech/model.ts";

const pictures = process.argv[2];
const dist = fileURLToPath(new URL("../dist/", import.meta.url));
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".wasm": "application/wasm", ".png": "image/png", ".ttf": "font/ttf" };
const isFile = path => statSync(path, { throwIfNoEntry: false })?.isFile();
const server = createServer((request, response) => {
  const path = normalize(decodeURIComponent(new URL(request.url, "http://x").pathname));
  const file = [path, `${path}.html`, join(path, "index.html"), path.startsWith("/entry/") ? "/entry/[id].html" : "/+not-found.html"].map(item => join(dist, item)).find(isFile);
  response.writeHead(200, { "content-type": types[extname(file)] ?? "application/octet-stream" }).end(readFileSync(file));
});
await new Promise(resolve => server.listen(0, resolve));
const site = `http://localhost:${server.address().port}`;

// What the host says about the file, to compare with what the app expects of it.
const about = await fetch(speechModel.url, { method: "HEAD", redirect: "manual" });
console.log(`Expected: ${speechModel.bytes} bytes, ${speechModel.sha256}\nPublished: ${about.headers.get("x-linked-size")} bytes, ${about.headers.get("x-linked-etag")} (${about.status})`);

const work = mkdtempSync(join(tmpdir(), "persona-whisper-"));
writeFileSync(join(work, "speech.wav"), plainWav(speechSamples(readFileSync(new URL("speech.wav", import.meta.url)))));
const context = await chromium.launchPersistentContext(join(work, "profile"), { viewport: { width: 390, height: 844 }, args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", `--use-file-for-fake-audio-capture=${join(work, "speech.wav")}%noloop`] });
context.setDefaultTimeout(20_000);
const page = await context.newPage();
const press = name => page.getByRole("button", { name }).filter({ visible: true }).first().click();
try {
  await page.goto(site);
  await press("Start without an account");
  const go = page.getByRole("button", { name: "Continue without an account" }), open = page.getByRole("button", { name: "Open my archive" });
  await go.or(open).first().waitFor();
  if (await go.isVisible()) await go.click();
  await open.click();
  await press(/^Capture/); await press("Record");
  await page.getByRole("button", { name: /^Stop recording/ }).waitFor();
  await page.waitForTimeout(8500);
  await press(/^Stop recording/);
  await press(/^Download/);
  const fetching = Date.now();
  await page.getByText(/^Writing down what you said/).first().waitFor({ timeout: 180_000 });
  console.log(`Download: ${((Date.now() - fetching) / 1000).toFixed(1)} s`);
  const writing = Date.now();
  const heard = page.getByLabel("What Persona heard", { exact: true });
  await heard.waitFor({ timeout: 240_000 });
  console.log(`Writing down about 8 s of speech: ${((Date.now() - writing) / 1000).toFixed(1)} s`);
  const text = await heard.inputValue();
  console.log(`Heard: ${text}`);
  if (pictures) await page.screenshot({ path: join(pictures, "whisper heard.png"), fullPage: true });
  if (!/garden fence/i.test(text)) throw new Error("It did not hear the sentence");
  await press("Fill in the entry");
  await page.getByText("Filled in from what you said").waitFor();
  if (pictures) await page.screenshot({ path: join(pictures, "whisper filled in.png"), fullPage: true });
  await context.setOffline(true);
  await press("Change what was heard"); await press("Write it down again");
  await heard.waitFor({ timeout: 240_000 });
  console.log("It also works without a connection.");
} catch (error) {
  console.error(error.message, "\n", (await page.locator("body").innerText()).slice(0, 1500));
  process.exitCode = 1;
} finally { await context.close(); server.close(); }
