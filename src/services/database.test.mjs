import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { ChangedElsewhereError, NewerArchiveError, migrations, carryForward, deleteEntry, eraseEverything, exportArchive, getEntry, getMonthlyReflection, getSetting, getVoiceAudio, initializeDatabase, listEntries, listPhotos, listRecordYears, listVoiceNotes, restoreArchive, saveEntry, saveMonthlyReflection, setSetting } from "./database.ts";
import { openTestDatabase } from "./testDatabase.mjs";

const entry = (over = {}) => ({ id: "a", title: "A walk", note: "", area: "Personal", kind: "Activity", status: "Planned", progress: 0, date: "2026-03-04", updatedAt: "2026-03-04T10:00:00.000Z", history: [], startDate: "", targetDate: "", completedDate: "", plannedMonths: [], project: "", client: "", links: [], related: [], extra: {}, ...over });
const open = async () => { const db = openTestDatabase(); await initializeDatabase(db); return db; };

test("starts empty and can be initialised again without losing data", async () => {
  const db = await open();
  assert.deepEqual(await listEntries(db), []);
  await saveEntry(db, entry(), [{ id: "u1", date: "2026-03-04", text: "Added" }]);
  await initializeDatabase(db);
  assert.equal((await listEntries(db)).length, 1);
});

test("edits keep the id and append history, newest first", async () => {
  const db = await open();
  await saveEntry(db, entry(), [{ id: "u1", date: "2026-03-04", text: "Added" }]);
  await saveEntry(db, entry({ title: "A long walk" }), [{ id: "u2", date: "2026-03-04", text: "Title" }]);
  const [saved] = await listEntries(db);
  assert.equal(saved.title, "A long walk");
  assert.deepEqual(saved.history.map(item => item.id), ["u2", "u1"]);
  assert.deepEqual(await getEntry(db, "a"), saved);
});

test("a failed save changes nothing", async () => {
  const db = await open();
  await saveEntry(db, entry(), [{ id: "u1", date: "2026-03-04", text: "Added" }]);
  await assert.rejects(saveEntry(db, entry({ title: "Broken" }), [{ id: "u2", date: null, text: "x" }, { id: "u3", date: "2026-03-04", text: null }]));
  assert.equal((await getEntry(db, "a")).title, "A walk");
});

test("deleting removes the entry and only its history", async () => {
  const db = await open();
  await saveEntry(db, entry(), [{ id: "u1", date: "2026-03-04", text: "Added" }]);
  await saveEntry(db, entry({ id: "b" }), [{ id: "u2", date: "2026-03-04", text: "Added" }]);
  await deleteEntry(db, "a");
  assert.equal(await getEntry(db, "a"), null);
  assert.equal((await getEntry(db, "b")).history.length, 1);
});

test("each month has its own reflection", async () => {
  const db = await open();
  await saveMonthlyReflection(db, "2026-03", " March ");
  await saveMonthlyReflection(db, "2026-04", "April");
  await saveMonthlyReflection(db, "2026-03", "March, again");
  assert.equal((await getMonthlyReflection(db, "2026-03")).note, "March, again");
  assert.equal((await getMonthlyReflection(db, "2026-04")).note, "April");
  assert.equal(await getMonthlyReflection(db, "2026-05"), null);
});

test("upgrades an archive made by the first version and keeps its entries", async () => {
  const db = openTestDatabase();
  db.raw.exec(`CREATE TABLE entries (id TEXT PRIMARY KEY NOT NULL, title TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', area TEXT NOT NULL, kind TEXT NOT NULL, status TEXT NOT NULL, progress INTEGER NOT NULL DEFAULT 0, date TEXT NOT NULL, updated_at TEXT NOT NULL, sync_state TEXT NOT NULL DEFAULT 'local_only');
    CREATE TABLE activity_updates (id TEXT PRIMARY KEY NOT NULL, entry_id TEXT NOT NULL REFERENCES entries(id) ON DELETE CASCADE, date TEXT NOT NULL, text TEXT NOT NULL);
    INSERT INTO entries VALUES ('old', 'Kept', '', 'Work', 'Activity', 'Planned', 0, '2026-01-02', '2026-01-02', 'local_only');
    INSERT INTO activity_updates VALUES ('u', 'old', '2026-01-02', 'Added');`);
  await initializeDatabase(db);
  const [kept] = await listEntries(db);
  assert.equal(kept.title, "Kept");
  assert.equal(kept.targetDate, "");
  assert.equal(kept.history.length, 1);
});

/** Everything about the shape of an archive, without the spacing of the statements that made it. */
const shape = db => db.raw.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all().map(({ name }) => [name, db.raw.prepare(`PRAGMA table_info(${name})`).all(), db.raw.prepare(`PRAGMA index_list(${name})`).all().map(index => index.name)]);

for (let version = 1; version < migrations.length; version++) test(`an archive from version ${version} upgrades with everything in it`, async () => {
  const db = openTestDatabase();
  await initializeDatabase(db, version);
  db.raw.exec(`INSERT INTO entries (id, title, note, area, kind, status, progress, date, updated_at) VALUES ('old', 'Kept', 'Words', 'Work', 'Activity', 'Paused', 40, '2026-01-02', 'then');
    INSERT INTO activity_updates VALUES ('u', 'old', '2026-01-02', 'Added');
    INSERT INTO monthly_reflections (id, month, note, updated_at) VALUES ('r', '2026-01', 'January', 'then');`);
  if (version >= 2) db.raw.exec("UPDATE entries SET target_date = '2026-02-01'; INSERT INTO month_plans VALUES ('old', '2026-01')");
  if (version >= 3) db.raw.exec("INSERT INTO voice_entries (id, entry_id, recorded_at, duration_ms, mime_type, audio) VALUES ('v', 'old', 'then', 5, 'audio/mp4', x'01ff')");
  if (version >= 4) await setSetting(db, "name", "Sam");
  if (version >= 5) db.raw.exec("UPDATE entries SET server_version = 7, conflict = 'c'; INSERT INTO deleted_entries VALUES ('gone', 3, 'x', '')");
  if (version >= 6) db.raw.exec("UPDATE voice_entries SET uploaded = 2; INSERT INTO deleted_voice VALUES ('gone', 'old', 0)");
  await initializeDatabase(db);
  const [kept] = await listEntries(db);
  assert.deepEqual(kept, entry({ id: "old", title: "Kept", note: "Words", area: "Work", status: "Paused", progress: 40, date: "2026-01-02", updatedAt: "then", targetDate: version >= 2 ? "2026-02-01" : "", plannedMonths: version >= 2 ? ["2026-01"] : [], history: [{ id: "u", date: "2026-01-02", text: "Added" }] }));
  assert.equal((await getMonthlyReflection(db, "2026-01")).note, "January");
  if (version >= 3) assert.deepEqual([...await getVoiceAudio(db, "v")], [1, 255]);
  if (version >= 4) assert.equal(await getSetting(db, "name", ""), "Sam");
  if (version >= 5) assert.deepEqual({ ...db.raw.prepare("SELECT server_version, conflict, (SELECT count(*) FROM deleted_entries) AS gone FROM entries").get() }, { server_version: 7, conflict: "c", gone: 1 });
  else assert.match(db.raw.prepare("SELECT change_id FROM entries").get().change_id, /^[0-9a-f]{32}$/);
  if (version >= 6) assert.equal(db.raw.prepare("SELECT uploaded FROM voice_entries").get().uploaded, 2);
  assert.deepEqual(shape(db), shape(await open()));
  assert.deepEqual(db.raw.prepare("PRAGMA foreign_key_check").all(), []);
});

test("an upgrade that is interrupted continues the next time", async () => {
  const db = openTestDatabase();
  await initializeDatabase(db, 1);
  await assert.rejects(initializeDatabase({ ...db, execAsync: async sql => { if (sql === "PRAGMA user_version = 4") throw new Error("the phone went off"); return db.execAsync(sql); } }), /went off/);
  assert.equal(db.raw.prepare("PRAGMA user_version").get().user_version, 3);
  await initializeDatabase(db);
  assert.deepEqual(shape(db), shape(await open()));
});

test("an archive used by a newer Persona is left alone", async () => {
  const db = await open();
  db.raw.exec(`PRAGMA user_version = ${migrations.length + 1}`);
  await assert.rejects(initializeDatabase(db), NewerArchiveError);
  assert.equal(db.raw.prepare("PRAGMA user_version").get().user_version, migrations.length + 1);
});

test("released upgrade steps have not been edited", () => {
  // Archives out there already ran these. Add a line here with each new step, and never change one.
  assert.deepEqual(migrations.map(step => createHash("sha256").update(step).digest("hex").slice(0, 12)), ["619a9253eb4c", "4615098c668c", "b687394312ef", "3415933efdf2", "6c32207ae3dd", "3c8287d7d732", "396846e9beda", "88229cb655c0", "061b035bc674"]);
});

test("carrying forward keeps one record with its history, in both months", async () => {
  const db = await open();
  await saveEntry(db, entry({ kind: "Intention", plannedMonths: ["2026-03"] }), [{ id: "u1", date: "2026-03-04", text: "Added" }]);
  await carryForward(db, [{ id: "a", update: { id: "u2", date: "2026-04-01", text: "Carried" } }], "2026-04");
  const all = await listEntries(db);
  assert.equal(all.length, 1);
  assert.deepEqual(all[0].plannedMonths, ["2026-03", "2026-04"]);
  assert.deepEqual(all[0].history.map(item => item.id), ["u2", "u1"]);
});

test("recordings are kept exactly, and go when removed or when their entry is deleted", async () => {
  const db = await open();
  const note = id => ({ id, name: "", recordedAt: "2026-03-04T10:00:00.000Z", durationMs: 1500, mimeType: "audio/mp4", audio: new Uint8Array([0, 255, 7]) });
  await saveEntry(db, entry(), [], { added: [note("v1"), note("v2")], removedIds: [] });
  assert.deepEqual([...await getVoiceAudio(db, "v1")], [0, 255, 7]);
  await saveEntry(db, entry(), [], { added: [], removedIds: ["v1"] });
  assert.deepEqual((await listVoiceNotes(db, "a")).map(item => item.id), ["v2"]);
  await deleteEntry(db, "a");
  assert.equal(await getVoiceAudio(db, "v2"), null);
});

test("settings keep their defaults for anything missing or unreadable", async () => {
  const db = await open();
  assert.deepEqual(await getSetting(db, "r", { a: 1, b: 2 }), { a: 1, b: 2 });
  await setSetting(db, "r", { a: 5 });
  assert.deepEqual(await getSetting(db, "r", { a: 1, b: 2 }), { a: 5, b: 2 });
  db.raw.exec("UPDATE settings SET value = '{bad'");
  assert.deepEqual(await getSetting(db, "r", { a: 1 }), { a: 1 });
});

const whole = async archive => ({ ...archive, voice: await Promise.all(archive.voice.map(async ({ read, ...note }) => ({ ...note, audio: [...await read()] }))) });
const photo = (id, byte) => ({ id, name: "", recordedAt: "2026-03-04T10:00:00.000Z", durationMs: 9, mimeType: "audio/mp4", audio: new Uint8Array([byte]) });

test("a restored archive matches the original, and existing records are never overwritten", async () => {
  const from = await open();
  await saveEntry(from, entry({ plannedMonths: ["2026-03"] }), [{ id: "u1", date: "2026-03-04", text: "Added" }], { added: [photo("v1", 4)], removedIds: [] });
  await saveEntry(from, entry(), [{ id: "u2", date: "2026-03-04", text: "Edited" }]);
  await saveMonthlyReflection(from, "2026-03", "March");
  const backup = await exportArchive(from);
  const to = await open();
  assert.deepEqual(await restoreArchive(to, backup), { added: 2, kept: 0 });
  assert.deepEqual(await whole(await exportArchive(to)), await whole(backup));
  await saveEntry(to, entry({ title: "Newer" }), []);
  assert.deepEqual(await restoreArchive(to, backup), { added: 0, kept: 2 });
  assert.equal((await getEntry(to, "a")).title, "Newer");
});

test("a restore that fails part way leaves the archive as it was, and works when tried again", async () => {
  const from = await open();
  for (const [i, id] of ["a", "b", "c"].entries()) await saveEntry(from, entry({ id }), [{ id: `u${id}`, date: "2026-03-04", text: "Added" }], { added: [photo(`v${id}`, i + 1)], removedIds: [] });
  await saveMonthlyReflection(from, "2026-03", "March");
  const backup = await exportArchive(from);
  const to = await open();
  await saveEntry(to, entry({ id: "mine", title: "Mine" }), []);
  const before = await whole(await exportArchive(to));
  const broken = { ...backup, voice: backup.voice.map(note => note.id === "vc" ? { ...note, read: async () => { throw new Error("the file went away"); } } : note) };
  await assert.rejects(restoreArchive(to, broken), /went away/);
  assert.deepEqual(await whole(await exportArchive(to)), before);
  assert.deepEqual(await restoreArchive(to, backup), { added: 4, kept: 0 });
  assert.equal((await exportArchive(to)).voice.length, 3);
});

test("a record that arrives while a backup is being restored is not replaced by the older one", async () => {
  const from = await open();
  await saveEntry(from, entry({ title: "Old" }), []);
  const backup = await exportArchive(from);
  const to = await open();
  const arriving = saveEntry(to, entry({ title: "Newer" }), []);
  assert.deepEqual(await restoreArchive(to, backup), { added: 0, kept: 1 });
  await arriving;
  assert.equal((await getEntry(to, "a")).title, "Newer");
});

test("a backup shows one moment, even while entries are being saved", async () => {
  const db = await open();
  await saveEntry(db, entry(), []);
  const [backup] = await Promise.all([exportArchive(db), saveEntry(db, entry({ id: "b" }), [], { added: [photo("v", 1)], removedIds: [] })]);
  assert.ok(backup.voice.every(note => backup.entries.some(item => item.id === note.entryId)));
});

test("erasing leaves nothing in any table", async () => {
  const db = await open();
  await saveEntry(db, entry({ plannedMonths: ["2026-03"] }), [{ id: "u1", date: "2026-03-04", text: "Added" }], { added: [{ id: "v", name: "", recordedAt: "", durationMs: 1, mimeType: "", audio: new Uint8Array([1]) }], removedIds: [] });
  await saveMonthlyReflection(db, "2026-03", "March");
  await setSetting(db, "name", "Sam");
  await eraseEverything(db);
  const tables = db.raw.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all();
  assert.equal(tables.length, 10);
  for (const { name } of tables) assert.equal(db.raw.prepare(`SELECT count(*) AS n FROM ${name}`).get().n, 0, name);
});

test("an entry or reflection changed in another tab is reported before anything is replaced", async () => {
  const db = await open();
  await saveEntry(db, entry(), []);
  const { change_id: opened } = await db.getFirstAsync("SELECT change_id FROM entries");
  await saveEntry(db, entry({ title: "From the other tab" }), [], undefined, opened);
  let now;
  await assert.rejects(saveEntry(db, entry({ title: "From this tab" }), [], undefined, opened), problem => { now = problem.now; return problem instanceof ChangedElsewhereError; });
  assert.equal((await getEntry(db, "a")).title, "From the other tab");
  await saveEntry(db, entry({ title: "From this tab" }), [], undefined, now);
  assert.equal((await getEntry(db, "a")).title, "From this tab");

  await saveMonthlyReflection(db, "2026-03", "One", "");
  await assert.rejects(saveMonthlyReflection(db, "2026-03", "Two", ""), ChangedElsewhereError);
  assert.equal((await getMonthlyReflection(db, "2026-03")).note, "One");
  await saveMonthlyReflection(db, "2026-03", "Two", "One");
  assert.equal((await getMonthlyReflection(db, "2026-03")).note, "Two");
});

test("years and photos are found for looking back", async () => {
  const db = await open();
  const file = (id, mimeType, audio = new Uint8Array([1])) => ({ id, name: id, recordedAt: "2026-03-04T10:00:00.000Z", durationMs: 0, mimeType, audio });
  await saveEntry(db, entry({ date: "2025-12-30", completedDate: "2026-01-02" }), [], { added: [file("p", "image/png"), file("d", "application/pdf"), file("missing", "image/png", new Uint8Array())], removedIds: [] });
  await saveMonthlyReflection(db, "2024-05", "Quiet");
  await saveMonthlyReflection(db, "2023-05", "");
  assert.deepEqual((await listRecordYears(db)).sort(), ["2024", "2025", "2026"]);
  assert.deepEqual((await listPhotos(db)).map(photo => [photo.id, photo.entryId]), [["p", "a"]]);
});
