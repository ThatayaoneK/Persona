import test from "node:test";
import assert from "node:assert/strict";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { makeBackup, readBackup } from "./backup.ts";
import { professionalDocument } from "./document.ts";
import { makeWorkbook, professionalSheets } from "./workbook.ts";
const make = (id, over) => ({ id, title: id, note: "", area: "Work", kind: "Activity", status: "Completed", progress: 100, date: "2026-03-04", updatedAt: "now", history: [{ id: `${id}-h`, date: "2026-03-04", text: "Added" }], startDate: "", targetDate: "", completedDate: "", plannedMonths: ["2026-03"], ...over });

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
const backup = { entries: [make("a", { title: "Café 🌿", note: 'one, "two"\nthree' })], reflections: [{ month: "2026-03", note: "March", updatedAt: "now" }], voice: [{ id: "v", entryId: "a", recordedAt: "now", durationMs: 5, mimeType: "audio/mp4", audio: new Uint8Array([1, 0, 255]) }] };
test("a backup reads back exactly", () => assert.deepEqual(readBackup(makeBackup(backup, "today")), backup));
test("damaged or foreign files are refused whole", () => {
  const altered = change => { const files = unzipSync(makeBackup(backup, "today")); const data = JSON.parse(strFromU8(files["archive.json"])); change(data, files); files["archive.json"] = strToU8(JSON.stringify(data)); return zipSync(files); };
  assert.throws(() => readBackup(new Uint8Array([1, 2, 3])), /not a Persona backup/);
  assert.throws(() => readBackup(zipSync({ "x.txt": strToU8("x") })), /not a Persona backup/);
  assert.throws(() => readBackup(altered(data => { data.version = 2; })), /newer version/);
  assert.throws(() => readBackup(altered(data => { data.entries[0].status = "Nope"; })), /damaged/);
  assert.throws(() => readBackup(altered((_, files) => { delete files["voice-notes/v.m4a"]; })), /damaged/);
});
