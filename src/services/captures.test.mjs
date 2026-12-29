import test from "node:test";
import assert from "node:assert/strict";
import { beginRecording, clearDraftFiles, interruptedAfterMs, keepDraftFile, keepPiece, keepTranscript, listDraftFiles, listUnsavedDrafts, removeDraftFile } from "./captures.ts";
import { eraseEverything, exportArchive, getEntry, getSetting, getVoiceAudio, initializeDatabase, listVoiceNotes, saveEntry, setSetting } from "./database.ts";
import { finishSpeech, speechEncoder, speechSamples } from "../features/voice/speechAudio.ts";
import { openTestDatabase } from "./testDatabase.mjs";

const open = async () => { const db = openTestDatabase(); await initializeDatabase(db); return db; };
const at = "2026-12-29T08:00:00.000Z";
const file = (over = {}) => ({ id: "f", name: "", recordedAt: at, durationMs: 1000, mimeType: "audio/webm", audio: new Uint8Array([1, 2, 3]), transcript: "", keep: true, ...over });
const entry = (over = {}) => ({ id: "a", title: "A walk", note: "", area: "Personal", kind: "Activity", status: "Completed", progress: 100, date: "2026-12-29", updatedAt: at, history: [], startDate: "", targetDate: "", completedDate: "", plannedMonths: [], project: "", client: "", links: [], related: [], extra: {}, ...over });
const longAgo = new Date(Date.now() - interruptedAfterMs - 1000).toISOString();
const cutOff = db => db.raw.exec(`UPDATE draft_files SET live = '${longAgo}' WHERE live <> ''`);
const count = (db, table) => db.raw.prepare(`SELECT count(*) AS n FROM ${table}`).get().n;

test("a recording that was cut off comes back, up to its last piece", async () => {
  const db = await open();
  await beginRecording(db, "draft", { id: "r", recordedAt: at, mimeType: "audio/webm" });
  await keepPiece(db, "r", 0, new Uint8Array([1, 2]), 3000);
  await keepPiece(db, "r", 1, new Uint8Array([3]), 6000);
  // While it is being made, perhaps in another tab, nobody else takes it.
  assert.deepEqual(await listDraftFiles(db, "draft"), []); assert.deepEqual(await listUnsavedDrafts(db), []);
  cutOff(db);
  assert.deepEqual((await listUnsavedDrafts(db)).map(({ draft, recordings, files }) => ({ draft, recordings, files })), [{ draft: "draft", recordings: 1, files: 0 }]);
  const [found] = await listDraftFiles(db, "draft");
  assert.deepEqual([...found.audio], [1, 2, 3]); assert.equal(found.durationMs, 6000);
  assert.equal(count(db, "draft_pieces"), 0);
  assert.deepEqual([...(await listDraftFiles(db, "draft"))[0].audio], [1, 2, 3]);
});
test("a phone recording that was cut off can be played and read", async () => {
  const db = await open();
  const samples = Int16Array.from({ length: 16000 }, (_, i) => Math.round(8000 * Math.sin(i / 8)));
  await beginRecording(db, "draft", { id: "r", recordedAt: at, mimeType: "audio/wav" });
  await keepPiece(db, "r", 0, speechEncoder(16000)(samples).data, 1000);
  cutOff(db);
  assert.equal(speechSamples((await listDraftFiles(db, "draft"))[0].audio).length, 16000);
});
test("a recording that ended before its first piece leaves nothing behind", async () => {
  const db = await open();
  await beginRecording(db, "draft", { id: "r", recordedAt: at, mimeType: "audio/webm" }); cutOff(db);
  assert.deepEqual(await listDraftFiles(db, "draft"), []); assert.equal(count(db, "draft_files"), 0);
});
test("saving moves the files into the entry and clears the draft in one step", async () => {
  const db = await open();
  await setSetting(db, "words", "typed"); await keepDraftFile(db, "draft", file()); await keepDraftFile(db, "other", file({ id: "o" }));
  await keepTranscript(db, "f", "What I said", true);
  const [{ transcript, keep, ...note }] = await listDraftFiles(db, "draft");
  assert.equal(transcript, "What I said"); assert.equal(keep, true);
  const broken = entry({ title: null });
  await assert.rejects(saveEntry(db, broken, [], { added: [note], removedIds: [], draft: { words: "words", files: "draft" } }));
  assert.equal((await listDraftFiles(db, "draft")).length, 1); assert.equal(await getSetting(db, "words", ""), "typed");
  await saveEntry(db, entry({ extra: { transcript } }), [], { added: [note], removedIds: [], draft: { words: "words", files: "draft" } });
  assert.deepEqual(await listDraftFiles(db, "draft"), []); assert.equal(await getSetting(db, "words", "x"), "");
  assert.equal((await listDraftFiles(db, "other")).length, 1);
  assert.deepEqual([...await getVoiceAudio(db, "f")], [1, 2, 3]); assert.equal((await getEntry(db, "a")).extra.transcript, "What I said");
  assert.equal((await listVoiceNotes(db, "a")).length, 1);
});
test("unsaved files stay out of backups, and erasing removes them", async () => {
  const db = await open();
  await keepDraftFile(db, "draft", file());
  assert.deepEqual((await exportArchive(db)).voice, []);
  await eraseEverything(db); assert.equal(count(db, "draft_files"), 0);
});
test("a file that is let go does not come back with a late piece", async () => {
  const db = await open();
  await beginRecording(db, "draft", { id: "r", recordedAt: at, mimeType: "audio/webm" }); await removeDraftFile(db, "r");
  await keepPiece(db, "r", 0, new Uint8Array([1]), 3000); assert.equal(count(db, "draft_pieces"), 0);
  await keepDraftFile(db, "draft", file()); await clearDraftFiles(db, "draft"); assert.equal(count(db, "draft_files"), 0);
});
test("speech keeps its sound and length at any microphone rate", () => {
  for (const rate of [8000, 16000, 44100, 48000]) {
    const encoder = speechEncoder(rate); const pieces = [];
    const tone = Int16Array.from({ length: rate }, (_, i) => Math.round(10000 * Math.sin(2 * Math.PI * 300 * i / rate)));
    for (let i = 0; i < tone.length; i += 777) pieces.push(...encoder(tone.subarray(i, i + 777)).data);
    const heard = speechSamples(finishSpeech(Uint8Array.from(pieces)));
    assert.ok(Math.abs(heard.length - 16000) <= 2, `${rate}: ${heard.length}`);
    let crossings = 0; for (let i = 1; i < heard.length; i++) if (heard[i - 1] < 0 && heard[i] >= 0) crossings++;
    assert.ok(Math.abs(crossings - 300) <= 2, `${rate}: ${crossings}`); assert.ok(Math.max(...heard) > 9000 && Math.max(...heard) < 11000);
  }
  assert.equal(speechSamples(new Uint8Array(100)), null);
});
