// Records, corrects, fills in and saves with a pretend microphone in Chromium: node e2e/voice.mjs [folder for pictures]
// The browser's own recogniser is a stand-in that always hears the same words, because no test browser has a real one.
import { mkdtempSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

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
const said = "Yesterday I finished the Riverside report for work. It took three weeks and I practised technical writing. I felt proud, and last week was hard.";

/** What it hears, or an error, is read from window.hears, so a step can change it. */
const standIn = said => {
  Object.defineProperty(navigator, "userAgentData", { value: { mobile: false, brands: [{ brand: "Google Chrome" }] } });
  window.hears = localStorage.getItem("hears") ?? said;
  window.SpeechRecognition = class extends EventTarget {
    static available = async () => localStorage.getItem("hears") === "nothing here" ? "unavailable" : "available";
    static install = async () => true;
    #local = false;
    get processLocally() { return this.#local; } set processLocally(on) { this.#local = on; }
    start(track) { if (!this.#local || track?.kind !== "audio") throw new Error("Not on this computer"); }
    stop() {
      if (window.hears === "error") this.dispatchEvent(Object.assign(new Event("error"), { error: "audio-capture", message: "Pretend failure" }));
      else this.dispatchEvent(Object.assign(new Event("result"), { results: [Object.assign([{ transcript: window.hears }], { isFinal: true })] }));
      this.dispatchEvent(new Event("end"));
    }
    abort() { this.dispatchEvent(new Event("end")); }
  };
};
const start = async (allowed, width = 390) => {
  const context = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), "persona-voice-")), { viewport: { width, height: 844 }, args: ["--use-fake-device-for-media-stream", `--use-fake-ui-for-media-stream${allowed ? "" : "=deny"}`] });
  context.setDefaultTimeout(15_000);
  await context.addInitScript(standIn, said);
  return context;
};
const shown = (page, role, name) => page.getByRole(role, typeof name === "string" ? { name, exact: true } : { name }).filter({ visible: true }).first();
const words = (page, text) => page.getByText(text).filter({ visible: true }).first();
const press = (page, name) => shown(page, "button", name).click();
const begin = async page => {
  await page.goto(site);
  await press(page, "Start without an account");
  const go = shown(page, "button", "Continue without an account"), open = shown(page, "button", "Open my archive");
  await go.or(open).first().waitFor();
  if (await go.isVisible()) await go.click();
  await open.click();
  await shown(page, "button", /^Capture/).waitFor();
};
const record = async (page, ms = 3500) => { await press(page, "Record"); await shown(page, "button", /^Stop recording/).waitFor(); await page.waitForTimeout(ms); };
const picture = async (page, name) => { if (pictures) await page.screenshot({ path: join(pictures, `${name}.png`), fullPage: true }); };
const problems = [];
let step = "opening", page, context;
const watch = made => { made.on("pageerror", error => problems.push(`${step}: ${error.message}`)); return made; };
try {
  context = await start(true);
  page = watch(await context.newPage());
  await begin(page);

  step = "writing down a recording and filling in the entry";
  await press(page, /^Capture/);
  await page.getByLabel("What would you like to remember?").fill("Typed first.");
  await record(page); await picture(page, "1 recording");
  await press(page, /^Stop recording/);
  const heardBox = () => page.getByLabel("What Persona heard", { exact: true });
  await heardBox().waitFor(); await picture(page, "2 heard");
  await heardBox().fill(said.replace("three weeks", "two weeks"));
  await press(page, "Fill in the entry");
  await words(page, "Filled in from what you said").waitFor(); await picture(page, "3 filled in");
  const note = await page.getByLabel("What would you like to remember?").inputValue();
  if (!note.startsWith("Typed first.\n\n") || !note.includes("two weeks")) throw new Error(`The note is: ${note}`);
  await press(page, /^Take out Workspace: Work/);
  if (await shown(page, "button", /^Take out Workspace/).isVisible()) throw new Error("The workspace is still filled in");
  await press(page, "Save"); await press(page, "Open it to add details");
  await words(page, "Read what was said").click();
  await words(page, /It took two weeks and I practised/).waitFor();
  await shown(page, "button", /^Play/).waitFor(); await picture(page, "4 saved");
  await press(page, "Back"); await shown(page, "button", /^Capture/).waitFor();

  step = "keeping a recording that could not be written down";
  await page.evaluate(() => { localStorage.setItem("hears", "error"); });
  await page.reload(); await press(page, /^Capture/);
  await record(page, 1500); await press(page, /^Stop recording/);
  await words(page, /could not be written down\. It is still here/).waitFor();
  await page.evaluate(text => { localStorage.removeItem("hears"); window.hears = text; }, said);
  await press(page, "Try again"); await heardBox().waitFor();
  await press(page, "Use only the words");
  await words(page, "Your words are in the entry").waitFor(); await page.waitForTimeout(600);

  step = "coming back to a form that was closed";
  await page.close(); page = watch(await context.newPage());
  await page.goto(site); await press(page, "Open the recording");
  await words(page, /recorded or added earlier and did not save/).waitFor(); await heardBox().waitFor();
  await shown(page, "switch", "Keep the recording too").click();
  await press(page, "Save"); await press(page, "Open it to add details");
  await words(page, "Edit").waitFor();
  if (await shown(page, "button", /^Play/).isVisible()) throw new Error("The recording was kept");
  await press(page, "Back"); await shown(page, "button", /^Capture/).waitFor();

  step = "coming back to a recording that was cut off";
  await press(page, /^Capture/); await record(page, 7000);
  await page.close(); page = watch(await context.newPage());
  await page.goto(`${site}/entry/new`);
  // It looks as if someone is still speaking until nothing arrived for a while.
  await shown(page, "button", "Write down what I said").waitFor({ timeout: 40_000 });
  await press(page, "Write down what I said"); await heardBox().waitFor();

  step = "letting go while recording";
  await record(page, 1500);
  await shown(page, "button", "Cancel").click(); await press(page, "Discard");
  await page.waitForURL(url => !url.pathname.startsWith("/entry/"));
  await page.waitForTimeout(1500); await page.reload();
  await shown(page, "button", /^Capture/).waitFor(); await page.waitForTimeout(1000);
  if (await words(page, /not part of your archive yet/).isVisible()) throw new Error("A recording that was let go is still there");

  step = "offering the download when the browser has no recogniser";
  await page.evaluate(() => localStorage.setItem("hears", "nothing here"));
  await page.route("https://huggingface.co/**", route => route.abort());
  await page.reload(); await press(page, /^Capture/);
  await record(page, 1500); await press(page, /^Stop recording/);
  await words(page, "Turn this recording into words?").waitFor(); await picture(page, "5 offer");
  await press(page, /^Download \(\d+ MB\)/);
  await words(page, /The download did not finish\. Your recording is kept/).waitFor();
  await press(page, "Save"); await words(page, /^Voice note, /).waitFor(); await press(page, "Done"); await page.waitForURL(url => !url.pathname.startsWith("/entry/"));

  step = "the Voice page";
  await page.goto(`${site}/voice`); await words(page, "Not set up.", { exact: false }).waitFor(); await words(page, /^Not on this device yet/).waitFor(); await picture(page, "6 voice page");
  await context.close();

  step = "explaining a refused microphone";
  context = await start(false, 1280);
  page = watch(await context.newPage());
  await begin(page); await press(page, /^Capture/); await press(page, "Record");
  await words(page, /can’t use the microphone\. Allow it/).waitFor(); await picture(page, "7 refused");
  await page.getByLabel("What would you like to remember?").fill("Written instead"); await press(page, "Save"); await press(page, "Done"); await page.waitForURL(url => !url.pathname.startsWith("/entry/"));
  if (problems.length) throw new Error(problems.join("\n"));
  console.log("Voice capture: every step passed.");
} catch (error) {
  console.error(`Failed while ${step}: ${error.message}`);
  await picture(page, "failed").catch(() => undefined);
  console.error((await page?.locator("body").innerText().catch(() => ""))?.slice(-1500));
  process.exitCode = 1;
} finally { await context?.close().catch(() => undefined); server.close(); }
