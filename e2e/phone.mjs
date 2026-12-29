// Checks on an Android emulator what only a phone build can show: that the archive is encrypted, and that nothing is lost on the way there.
// Usage: node --experimental-strip-types e2e/phone.mjs path/to/app.apk
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { keepDraftFile } from "../src/services/captures.ts";
import { initializeDatabase, saveEntry, saveMonthlyReflection, setSetting } from "../src/services/database.ts";
import { openTestDatabase } from "../src/services/testDatabase.mjs";

const app = "com.persona.archive";
const data = `/data/data/${app}/files/SQLite`;
const work = mkdtempSync(join(tmpdir(), "persona-phone-"));
const title = "Walk along the river";
const adb = (...args) => execFileSync("adb", args, { maxBuffer: 1 << 28 }).toString();
const shell = command => adb("shell", command);
const pause = ms => new Promise(resolve => { setTimeout(resolve, ms); });

function screen() {
  shell("uiautomator dump /sdcard/screen.xml >/dev/null 2>&1; true");
  return shell("cat /sdcard/screen.xml 2>/dev/null; true");
}
async function waitFor(words, seconds = 90) {
  const until = Date.now() + seconds * 1000;
  let seen = "";
  while (Date.now() < until) { seen = screen(); if (seen.includes(words)) return seen; await pause(1000); }
  const shot = join(process.env.PHONE_SHOTS ?? work, "failed.png");
  writeFileSync(shot, execFileSync("adb", ["exec-out", "screencap", "-p"], { maxBuffer: 1 << 28 }));
  console.log([...seen.matchAll(/(?:text|content-desc)="([^"]+)"/g)].map(match => match[1]).join(" | "));
  console.log(adb("logcat", "-d", "-t", "150", "*:W").slice(-6000));
  console.log(adb("logcat", "-d", "-s", "ReactNativeJS", "MediaRecorder", "MPEG4Writer", "AudioRecord").slice(-6000));
  throw new Error(`"${words}" did not appear.`);
}
/** Taps and says where, because a screen that keeps changing cannot be read. */
async function tap(words, press = true) {
  const seen = await waitFor(words);
  const node = [...seen.matchAll(/<node[^>]*>/g)].map(match => match[0]).filter(item => item.includes(words)).at(-1);
  const [left, top, right, bottom] = node.match(/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/).slice(1).map(Number);
  const place = `${(left + right) >> 1} ${(top + bottom) >> 1}`;
  if (press) shell(`input tap ${place}`);
  return place;
}
const start = () => shell(`monkey -p ${app} -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1`);
const stop = () => shell(`am force-stop ${app}`);
const files = () => shell(`ls ${data} 2>/dev/null; true`).split(/\s+/).filter(Boolean);
function put(from, name) {
  adb("push", from, `/data/local/tmp/${name}`);
  const owner = shell(`stat -c %u /data/data/${app}`).trim();
  shell(`mkdir -p ${data} && cp /data/local/tmp/${name} ${data}/${name} && rm /data/local/tmp/${name} && chown -R ${owner}:${owner} /data/data/${app}/files && restorecon -R /data/data/${app}/files`);
}
/** Fails if any file of the app holds the words of an entry, or if an archive has the header every unencrypted SQLite file starts with. */
function checkUnreadable() {
  const found = shell(`grep -rl "${title}" /data/data/${app} 2>/dev/null; true`).trim();
  if (found) throw new Error(`The entry can be read in ${found}`);
  adb("pull", `${data}/persona-private.db`, join(work, "pulled.db"));
  if (readFileSync(join(work, "pulled.db")).subarray(0, 15).toString() === "SQLite format 3") throw new Error("The archive is not encrypted.");
}
async function step(name, run) { await run(); console.log(`ok  ${name}`); }

/** An archive as the app kept it before encryption. */
const plain = join(work, "persona.db");
const before = openTestDatabase(plain);
await initializeDatabase(before);
await setSetting(before, "preferences", { welcomed: true });
const today = new Date().toISOString();
await saveEntry(before, { id: "a", title, note: "", area: "Personal", kind: "Activity", status: "Completed", progress: 100, date: today.slice(0, 10), updatedAt: today, startDate: "", targetDate: "", completedDate: "", plannedMonths: [], project: "", client: "", links: [], related: [], extra: {} }, [{ id: "u", date: today.slice(0, 10), text: "Added" }], { added: [{ id: "f", name: "p.bin", recordedAt: today, durationMs: 0, mimeType: "application/octet-stream", audio: new Uint8Array(3_000_000).fill(7) }], removedIds: [] });
await saveMonthlyReflection(before, today.slice(0, 7), "A good month");
before.raw.exec("PRAGMA wal_checkpoint(TRUNCATE)");
before.raw.close();

/** An archive with a recording that was never saved. It holds a real sentence, because an emulator has nothing to listen to. */
const spoken = join(work, "spoken.db");
const unsaved = openTestDatabase(spoken);
await initializeDatabase(unsaved);
await setSetting(unsaved, "preferences", { welcomed: true });
await keepDraftFile(unsaved, "draft:::", { id: "r", name: "", recordedAt: today, durationMs: 7840, mimeType: "audio/wav", audio: readFileSync(new URL("speech.wav", import.meta.url)), transcript: "", keep: true });
unsaved.raw.exec("PRAGMA wal_checkpoint(TRUNCATE)");
unsaved.raw.close();

adb("root"); await pause(3000); adb("wait-for-device");
// Tall enough to show a whole screen at once, so a check never depends on what is above the fold.
shell("wm size 360x1500 && wm density 160");
adb("install", "-r", process.argv[2]);

await step("a new archive is encrypted from the start", async () => {
  start(); await waitFor("Start without an account");
  if (!files().includes("persona-private.db") || files().includes("persona.db")) throw new Error(files().join());
  checkUnreadable();
});
await step("an archive from before is encrypted, and shows the same entry", async () => {
  stop(); shell(`pm clear ${app}`); put(plain, "persona.db");
  start(); await waitFor(title);
  if (files().some(name => name.startsWith("persona.db") || name.startsWith("persona-draft"))) throw new Error(`Left behind: ${files().join()}`);
  checkUnreadable();
});
await step("it opens again after Persona was closed", async () => { stop(); start(); await waitFor(title); });
await step("recordings are kept, also a very short one, and leave no readable file behind", async () => {
  await tap("Capture"); await waitFor("Write as much or as little");
  let place = await tap("Record");
  await tap("WHILE USING THE APP");
  // The clock on the button changes all the time, so the screen cannot be read. The button stays in its place.
  await pause(6000); shell(`input tap ${place}`);
  await waitFor("Play voice note", 30);
  // A second one, stopped almost at once, and nothing left outside the archive.
  place = await tap("Record", false);
  shell(`input tap ${place}; sleep 0.6; input tap ${place}`); await pause(5000);
  const kept = (screen().match(/Play voice note/g) ?? []).length;
  if (kept !== 2) throw new Error(`${kept} recordings were kept.`);
  const left = shell(`ls /data/data/${app}/files/Audio /data/data/${app}/cache/Audio 2>/dev/null | grep m4a; true`).trim();
  if (left) throw new Error(`Left behind: ${left}`);
});
await step("a recording that was not saved comes back, and is written down on the phone itself", async () => {
  stop(); shell(`pm clear ${app}`); put(spoken, "persona.db");
  start(); await tap("Open the recording"); await tap("Write down what I said");
  await tap("Download (");
  await waitFor("What Persona heard", 400);
  const heard = [...screen().matchAll(/text="([^"]*garden fence[^"]*)"/g)][0]?.[1];
  if (!heard) throw new Error("It did not hear the sentence.");
  console.log(`    Heard: ${heard}`);
  await tap("Fill in the entry"); await waitFor("Filled in from what you said", 20);
  await tap('"Save"'); await waitFor("Open it to add details", 20);
});
await step("a half-made copy from an interrupted start is made again", async () => {
  stop(); shell(`pm clear ${app}`); put(plain, "persona.db"); writeFileSync(join(work, "junk"), "half"); put(join(work, "junk"), "persona-draft.db");
  start(); await waitFor(title); checkUnreadable();
});
await step("an unencrypted original that was not removed in time goes at the next start", async () => {
  stop(); put(plain, "persona.db"); start(); await waitFor(title); await pause(2000);
  if (files().includes("persona.db")) throw new Error("The original is still there.");
});
await step("Settings says that this copy is encrypted", async () => {
  shell(`am start -a android.intent.action.VIEW -d persona:///settings ${app} >/dev/null`);
  await waitFor("Your archive");
  for (let i = 0; i < 6 && !screen().includes("is encrypted, and its key"); i++) { shell("input swipe 160 500 160 200 300"); await pause(700); }
  await waitFor("is encrypted, and its key", 5);
});
await step("without its key the archive is kept aside, and a new one can start", async () => {
  stop(); shell(`rm -f /data/data/${app}/shared_prefs/*ecure*tore*`);
  start(); await waitFor("This phone cannot unlock your archive");
  await tap("Start a new archive"); await waitFor("Start without an account");
  if (!files().some(name => name.startsWith("persona-locked-"))) throw new Error(files().join());
});
rmSync(work, { recursive: true });
