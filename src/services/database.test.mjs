import test from "node:test";
import assert from "node:assert/strict";
import { deleteEntry, getEntry, getMonthlyReflection, initializeDatabase, listEntries, saveEntry, saveMonthlyReflection } from "./database.ts";
import { openTestDatabase } from "./testDatabase.mjs";

const entry = (over = {}) => ({ id: "a", title: "A walk", note: "", area: "Personal", kind: "Activity", status: "Planned", progress: 0, date: "2026-03-04", updatedAt: "2026-03-04T10:00:00.000Z", history: [], ...over });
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
