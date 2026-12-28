import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { open as openFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { readBackup, writeBackup } from "./backup.ts";
import { professionalDocument } from "./document.ts";
import { makeWorkbook, professionalSheets } from "./workbook.ts";
const make = (id, over) => ({ id, title: id, note: "", area: "Work", kind: "Activity", status: "Completed", progress: 100, date: "2026-03-04", updatedAt: "now", history: [{ id: `${id}-h`, date: "2026-03-04", text: "Added" }], startDate: "", targetDate: "", completedDate: "", plannedMonths: ["2026-03"], project: "", client: "", links: [], related: [], extra: {}, ...over });

/** The backup as one piece, and any bytes as a file that is read in parts. */
async function makeBackup(archive, exportedAt) { const pieces = []; await writeBackup(archive, exportedAt, piece => { pieces.push(piece.slice()); }); return new Uint8Array(Buffer.concat(pieces)); }
const source = bytes => ({ size: bytes.length, read: async (start, length) => bytes.slice(start, start + length) });
const open = bytes => readBackup(source(bytes));
/** With the content of each file read, so two backups can be compared. */
const whole = async archive => ({ ...archive, voice: await Promise.all(archive.voice.map(async ({ read, ...note }) => ({ ...note, audio: [...await read()] }))) });

test("the workbook has five sheets and holds each record once", () => {
  const kinds = ["Interest", "Intention", "Commitment", "Activity", "Achievement", "Reflection", "Learning"];
  const sheets = professionalSheets(kinds.map(kind => make(kind, { kind })), "2026-03-05");
  assert.deepEqual(sheets.map(sheet => sheet.name), ["Summary", "Achievements", "Activities", "Goals", "Learning and reflections"]);
  assert.deepEqual(sheets.slice(1).flatMap(sheet => sheet.rows.slice(1).map(row => row[0])).sort(), [...kinds].sort());
});
test("text in the workbook and document cannot break out as markup", () => {
  const nasty = make("a", { title: `=1+1 <b>&"\u0001`, note: "<script>x</script>" });
  const sheet = strFromU8(unzipSync(makeWorkbook(professionalSheets([nasty], "")))["xl/worksheets/sheet3.xml"]);
  assert.ok(sheet.includes("=1+1 &lt;b&gt;&amp;&quot;</t>"));
  assert.ok(!sheet.includes("<f>"));
  assert.ok(!professionalDocument([nasty], "2026-03-05").includes("<script>"));
});
const backup = { entries: [make("a", { title: "Café 🌿", note: 'one, "two"\nthree' })], reflections: [{ month: "2026-03", note: "March", updatedAt: "now" }], voice: [{ id: "v", entryId: "a", name: "", recordedAt: "now", durationMs: 5, mimeType: "audio/mp4", read: async () => new Uint8Array([1, 0, 255]) }, { id: "f", name: "../a:b.png", entryId: "a", recordedAt: "now", durationMs: 0, mimeType: "image/png", read: async () => new Uint8Array([7]) }] };
const refuses = async (bytes, reason) => assert.rejects(open(bytes), reason);
/** The same backup with something altered, and packed again without damage. */
async function altered(alter, from = backup) {
  const files = unzipSync(await makeBackup(from, "today"));
  const data = JSON.parse(strFromU8(files["archive.json"]));
  alter(data, files);
  files["archive.json"] = strToU8(JSON.stringify(data));
  return zipSync(files);
}
test("a backup reads back exactly, also when another app packed it again inside a folder", async () => {
  const bytes = await makeBackup(backup, "today");
  assert.deepEqual(await whole(await open(bytes)), await whole(backup));
  const again = zipSync({ "__MACOSX/x/._archive.json": strToU8("x"), "persona-archive": unzipSync(bytes) });
  assert.deepEqual(await whole(await open(again)), await whole(backup));
});
test("damaged or foreign files are refused whole", async () => {
  await refuses(new Uint8Array(), /not a Persona backup/);
  await refuses(new Uint8Array([1, 2, 3, 4, 5]), /not a Persona backup/);
  await refuses(zipSync({ "x.txt": strToU8("x") }), /not a Persona backup/);
  await refuses(await altered(data => { data.version = 3; }), /newer version/);
  await refuses(await altered(data => { data.entries[0].status = "Nope"; }), /damaged/);
  await refuses(await altered((_, files) => { delete files["voice-notes/v.m4a"]; }), /damaged/);
});
test("a record, month or file that appears twice is refused", async () => {
  for (const list of ["entries", "reflections", "voice"]) await refuses(await altered(data => { data[list].push(data[list][0]); }), /damaged/);
});
test("a backup cut short at any point is refused", async () => {
  const bytes = await makeBackup(backup, "today");
  for (let length = 4; length < bytes.length; length++) await refuses(bytes.slice(0, length), /damaged/);
});
test("one changed byte in any record or file is noticed", async () => {
  const bytes = await makeBackup(backup, "today");
  const expected = JSON.stringify(await whole(await open(bytes)));
  for (let i = 0; i < bytes.length; i++) {
    const changed = bytes.slice();
    changed[i] ^= 0x10;
    // Some bytes, such as the time a file was made, do not matter. The archive must then still be exactly the same.
    const read = await open(changed).then(whole, error => { assert.match(error.message, /damaged|not a Persona backup/); });
    if (read) assert.equal(JSON.stringify(read), expected, `byte ${i}`);
  }
});
test("a file removed while the backup is being made is left out of it", async () => {
  const [note, photo] = backup.voice;
  const read = await open(await makeBackup({ ...backup, voice: [{ ...note, read: async () => null }, photo] }, "today"));
  assert.deepEqual(read.voice.map(item => item.id), ["f"]);
});
test("a backup that cannot be written fails instead of pretending", async () => {
  await assert.rejects(writeBackup(backup, "today", async () => { throw new Error("disk full"); }), /disk full/);
});
test("a large archive is written and read with one file in memory at a time", async () => {
  const size = 5_000_000;
  const photo = i => { const bytes = new Uint8Array(size); bytes[i] = 1; return bytes; };
  const count = 40;
  const entries = Array.from({ length: 5000 }, (_, i) => make(`e${i}`));
  const voice = Array.from({ length: count }, (_, i) => ({ id: `p${i}`, name: "p.jpg", entryId: `e${i}`, recordedAt: "now", durationMs: 0, mimeType: "image/jpeg", read: async () => photo(i) }));
  const path = join(mkdtempSync(join(tmpdir(), "persona-")), "backup.zip");
  const file = await openFile(path, "w+");
  let largest = 0;
  const at = { value: 0 };
  assert.equal(await writeBackup({ entries, reflections: [], voice }, "today", async piece => { await file.write(piece); at.value += piece.length; largest = Math.max(largest, piece.length); }), count);
  assert.ok(at.value > count * size);
  let most = 0;
  const read = await readBackup({ size: at.value, read: async (start, length) => { most = Math.max(most, length); const bytes = new Uint8Array(length); await file.read(bytes, 0, length, start); return bytes; } });
  assert.equal(read.entries.length, 5000);
  assert.deepEqual(await read.voice[39].read(), photo(39));
  assert.ok(largest <= size && most <= size + 100, "nothing larger than one file was held");
  await file.close();
  rmSync(path);
});
test("a backup from before projects, links and files still opens", async () => {
  const old = { ...backup, voice: [backup.voice[0]] };
  const bytes = await altered(data => {
    data.version = 1;
    for (const key of ["project", "client", "links", "related"]) delete data.entries[0][key];
    delete data.voice[0].name;
  }, old);
  assert.deepEqual(await whole(await open(bytes)), await whole(old));
});
test("file names cannot leave the folder of a backup", async () => assert.ok(Object.keys(unzipSync(await makeBackup(backup, "today"))).includes("files/f-..-a-b.png")));
test("evidence is described as attached, never as confirmed", () => {
  const rows = professionalSheets([make("a", { links: ["https://example.com/"], project: "Atlas" }), make("b")], "", new Map([["a", 2]]))[2].rows;
  assert.deepEqual(rows.slice(1).map(row => row[rows[0].indexOf("Evidence")]), ["Self-reported, with 2 files and 1 link", "Self-reported"]);
  assert.equal(rows[1][rows[0].indexOf("Project")], "Atlas");
});
