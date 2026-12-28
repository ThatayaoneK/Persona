import test, { after, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { deleteEntry, eraseEverything, exportArchive, getEntry, getMonthlyReflection, getVoiceAudio, initializeDatabase, listEntries, listVoiceNotes, restoreArchive, saveEntry, saveMonthlyReflection } from "./database.ts";
import { countUnsynced, getEntrySync, linkAccount, listConflicts, resolveConflict, syncArchive, unlinkAccount, AccountOutdatedError } from "./sync.ts";
import { openTestAccounts } from "./testAccount.mjs";
import { keepBackup, openTestDatabase } from "./testDatabase.mjs";

const sam = "00000000-0000-4000-8000-000000000001";
const alex = "00000000-0000-4000-8000-000000000002";
const entry = (over = {}) => ({ id: "a", title: "A walk", note: "", area: "Personal", kind: "Activity", status: "Planned", progress: 0, date: "2026-03-04", updatedAt: "2026-03-04T10:00:00.000Z", history: [], startDate: "", targetDate: "", completedDate: "", plannedMonths: [], project: "", client: "", links: [], related: [], extra: {}, ...over });
const added = id => [{ id, date: "2026-03-04", text: `Update ${id}` }];
const voice = (id = "v") => ({ id, name: "", recordedAt: "2026-03-04T10:00:00.000Z", durationMs: 1200, mimeType: "audio/webm", audio: new Uint8Array([1, 2, 3]) });
const none = { added: [], removedIds: [] };

let accounts;
before(async () => { accounts = await openTestAccounts(); });
after(() => accounts.pg.close());
beforeEach(async () => {
  await accounts.pg.exec("DELETE FROM auth.users; DELETE FROM storage.objects");
  await accounts.addUser(sam); await accounts.addUser(alex);
});
async function device(userId = sam) {
  const db = openTestDatabase();
  await initializeDatabase(db);
  await linkAccount(db, userId, `${userId}@example.com`);
  return { db, sync: (account = accounts.transport(userId)) => syncArchive(db, userId, account) };
}
/** Two devices of one account that both hold entry "a". */
async function pair(over) {
  const phone = await device(); const laptop = await device();
  await saveEntry(phone.db, entry(over), added("u1"));
  await phone.sync(); await laptop.sync();
  return { phone, laptop };
}

test("a record reaches another device exactly as it was, with its history in order", async () => {
  const { phone, laptop } = await pair({ note: "Line one\nline “two” 🌿", startDate: "2026-03-01", targetDate: "2026-04-01", plannedMonths: ["2026-03", "2026-04"] });
  await saveEntry(phone.db, entry({ title: "Longer walk", status: "Paused", progress: 40 }), added("u2"));
  await saveMonthlyReflection(phone.db, "2026-03", "Quiet month");
  await phone.sync(); await laptop.sync();
  assert.deepEqual(await listEntries(laptop.db), await listEntries(phone.db));
  assert.equal((await getMonthlyReflection(laptop.db, "2026-03")).note, "Quiet month");
  assert.deepEqual(await countUnsynced(phone.db), { waiting: 0, conflicts: 0 });
  assert.equal((await laptop.sync()).changed, false);
});

test("everything arrives when there is more than one page", async () => {
  const phone = await device(); const laptop = await device();
  for (let i = 0; i < 230; i++) await saveEntry(phone.db, entry({ id: `e${i}` }), added(`h${i}`));
  await phone.sync(); await laptop.sync();
  assert.equal((await listEntries(laptop.db)).length, 230);
});

test("a lost confirmation neither repeats the change nor looks like a conflict", async () => {
  const phone = await device();
  const real = accounts.transport(sam);
  const lossy = { ...real, push: async changes => { await real.push(changes); throw new Error("offline"); } };
  await saveEntry(phone.db, entry(), added("u1"));
  await assert.rejects(phone.sync(lossy), /offline/);
  assert.equal((await countUnsynced(phone.db)).waiting, 1);
  await saveEntry(phone.db, entry({ title: "Edited after" }), added("u2"));
  await phone.sync();
  assert.deepEqual(await countUnsynced(phone.db), { waiting: 0, conflicts: 0 });
  const laptop = await device(); await laptop.sync();
  assert.equal((await getEntry(laptop.db, "a")).title, "Edited after");
  assert.equal((await getEntry(laptop.db, "a")).history.length, 2);
});

test("an edit made while a change is being sent is still sent next time", async () => {
  const phone = await device();
  const real = accounts.transport(sam);
  await saveEntry(phone.db, entry(), added("u1"));
  await phone.sync({ ...real, push: async changes => { const answer = await real.push(changes); await saveEntry(phone.db, entry({ title: "Newer" }), added("u2")); return answer; } });
  assert.equal((await countUnsynced(phone.db)).waiting, 1);
  await phone.sync();
  const laptop = await device(); await laptop.sync();
  assert.equal((await getEntry(laptop.db, "a")).title, "Newer");
});

for (const keep of ["mine", "theirs"]) test(`edits on two devices wait for the person, who keeps ${keep}`, async () => {
  const { phone, laptop } = await pair();
  await saveEntry(phone.db, entry({ title: "From the phone" }), added("u2"));
  await saveEntry(laptop.db, entry({ title: "From the laptop" }), added("u3"));
  await phone.sync(); await laptop.sync();
  assert.equal((await getEntry(laptop.db, "a")).title, "From the laptop");
  const [conflict] = await listConflicts(laptop.db);
  assert.equal(conflict.theirs.title, "From the phone");
  await phone.sync();
  assert.equal((await getEntry(phone.db, "a")).title, "From the phone");
  await resolveConflict(laptop.db, conflict, keep);
  await laptop.sync(); await phone.sync();
  for (const { db } of [phone, laptop]) {
    const now = await getEntry(db, "a");
    assert.equal(now.title, keep === "mine" ? "From the laptop" : "From the phone");
    assert.deepEqual(now.history.map(item => item.id).sort(), ["u1", "u2", "u3"]);
    assert.deepEqual(await countUnsynced(db), { waiting: 0, conflicts: 0 });
  }
});

test("a race between two devices is caught by the account itself", async () => {
  const { phone, laptop } = await pair();
  await saveEntry(phone.db, entry({ title: "First" }), added("u2"));
  await saveEntry(laptop.db, entry({ title: "Second" }), added("u3"));
  const real = accounts.transport(sam);
  await laptop.sync({ ...real, pull: async since => { const page = await real.pull(since); await phone.sync(); return page; } });
  assert.equal((await listConflicts(laptop.db))[0].theirs.title, "First");
});

test("saving over a version that arrived while the form was open keeps both", async () => {
  const { phone, laptop } = await pair();
  const { changeId } = await getEntrySync(laptop.db, "a");
  await saveEntry(phone.db, entry({ title: "From the phone" }), added("u2"));
  await phone.sync(); await laptop.sync();
  await saveEntry(laptop.db, entry({ title: "Typed on the laptop" }), added("u3"), none, changeId);
  assert.equal((await listConflicts(laptop.db))[0].theirs.title, "From the phone");
});

test("being confirmed while the form is open is not a conflict", async () => {
  const phone = await device();
  await saveEntry(phone.db, entry(), added("u1"));
  const { changeId } = await getEntrySync(phone.db, "a");
  await phone.sync();
  await saveEntry(phone.db, entry({ title: "Again" }), added("u2"), none, changeId);
  await phone.sync();
  assert.deepEqual(await countUnsynced(phone.db), { waiting: 0, conflicts: 0 });
});

test("a deletion reaches other devices and leaves no words behind", async () => {
  const { phone, laptop } = await pair({ note: "Private words" });
  await deleteEntry(phone.db, "a");
  await phone.sync(); await laptop.sync();
  assert.deepEqual(await listEntries(laptop.db), []);
  assert.deepEqual((await accounts.pg.query("SELECT title, note, deleted FROM public.entries")).rows, [{ title: "", note: "", deleted: true }]);
  assert.equal((await accounts.pg.query("SELECT 1 FROM public.activity_updates")).rows.length, 0);
  assert.equal((await countUnsynced(phone.db)).waiting, 0);
});

test("a deletion never removes newer words or a voice note without asking", async () => {
  const { phone, laptop } = await pair();
  await saveEntry(laptop.db, entry({ title: "Edited here" }), added("u2"));
  await laptop.sync();
  await deleteEntry(phone.db, "a"); await phone.sync();
  assert.equal((await getEntry(phone.db, "a")).title, "Edited here");
  await saveEntry(laptop.db, entry({ title: "Edited here" }), [], { added: [{ id: "v", name: "", recordedAt: "2026-03-04T10:00:00.000Z", durationMs: 1, mimeType: "audio/webm", audio: new Uint8Array([1]) }], removedIds: [] });
  const real = accounts.transport(sam);
  const noVoice = { ...real, voice: { ...real.voice, upload: async () => false } };
  await laptop.sync(noVoice); await phone.sync();
  await deleteEntry(phone.db, "a"); await phone.sync(); await laptop.sync(noVoice);
  const [conflict] = await listConflicts(laptop.db);
  assert.equal(conflict.theirs.deleted, true);
  await resolveConflict(laptop.db, conflict, "mine");
  await laptop.sync(); await phone.sync();
  assert.equal((await getEntry(phone.db, "a")).title, "Edited here");
  assert.equal((await getEntry(phone.db, "a")).history.length, 2);
});

test("an entry restored from a backup after deletion comes back everywhere", async () => {
  const { phone, laptop } = await pair();
  const [copy] = await listEntries(phone.db);
  await deleteEntry(phone.db, "a"); await phone.sync(); await laptop.sync();
  await restoreArchive(laptop.db, { entries: [copy], reflections: [], voice: [] });
  await laptop.sync();
  for (const conflict of await listConflicts(laptop.db)) await resolveConflict(laptop.db, conflict, "mine");
  await laptop.sync(); await phone.sync();
  assert.equal((await getEntry(phone.db, "a")).title, "A walk");
});

test("reflections written on two devices are both kept until one is chosen", async () => {
  const phone = await device(); const laptop = await device();
  await saveMonthlyReflection(phone.db, "2026-03", "Phone"); await saveMonthlyReflection(laptop.db, "2026-03", "Laptop");
  await phone.sync(); await laptop.sync();
  const [conflict] = await listConflicts(laptop.db);
  assert.deepEqual([conflict.mine.note, conflict.theirs.note], ["Laptop", "Phone"]);
  await resolveConflict(laptop.db, conflict, "theirs"); await laptop.sync();
  assert.equal((await getMonthlyReflection(laptop.db, "2026-03")).note, "Phone");
});

test("one record the account refuses does not hold up the rest", async () => {
  const phone = await device();
  await saveEntry(phone.db, entry({ title: "x".repeat(1001) }), added("u1"));
  await saveEntry(phone.db, entry({ id: "b" }), added("u2"));
  assert.equal((await phone.sync()).rejected, 1);
  assert.equal((await countUnsynced(phone.db)).waiting, 1);
  assert.ok(await getEntry(phone.db, "a"));
});

test("an archive stays with one account until it is erased or unlinked", async () => {
  const { phone } = await pair();
  await assert.rejects(linkAccount(phone.db, alex, "alex@example.com"));
  await assert.rejects(syncArchive(phone.db, alex, accounts.transport(alex)));
  await unlinkAccount(phone.db);
  await linkAccount(phone.db, alex, "alex@example.com");
  await syncArchive(phone.db, alex, accounts.transport(alex));
  const other = await device(alex); await other.sync();
  assert.equal((await listEntries(other.db)).length, 1);
});

test("erasing during a sync does not let records back in", async () => {
  const { laptop } = await pair();
  const fresh = await device();
  const real = accounts.transport(sam);
  await assert.rejects(fresh.sync({ ...real, pull: async since => { const page = await real.pull(since); await eraseEverything(fresh.db); return page; } }));
  assert.deepEqual(await listEntries(fresh.db), []);
  assert.equal((await listEntries(laptop.db)).length, 1);
});

test("the account refuses strangers and keeps people apart", async () => {
  await pair();
  const { as } = accounts;
  const tables = ["sync_heads", "entries", "activity_updates", "month_plans", "monthly_reflections"];
  for (const table of tables) {
    await assert.rejects(as(null, `SELECT * FROM public.${table}`), /permission denied/);
    assert.equal((await as(alex, `SELECT * FROM public.${table}`)).length, 0);
  }
  for (const call of ["push_changes('[]')", "pull_changes(0)", "delete_account()"]) await assert.rejects(as(null, `SELECT public.${call}`), /permission denied/);
  await assert.rejects(as(alex, "INSERT INTO public.sync_heads (owner_id) VALUES ($1)", [sam]), /row-level security/);
  assert.equal((await as(alex, "UPDATE public.entries SET title = 'Taken' RETURNING id")).length, 0);
  await assert.rejects(as(sam, "UPDATE public.activity_updates SET text = 'Rewritten'"), /permission denied/);
  await assert.rejects(as(sam, "DELETE FROM public.entries"), /permission denied/);
  // The same record id belongs to each person separately.
  const theirs = await device(alex);
  await saveEntry(theirs.db, entry({ title: "Alex’s walk" }), added("u1"));
  await theirs.sync();
  assert.deepEqual(await countUnsynced(theirs.db), { waiting: 0, conflicts: 0 });
});

test("deleting an account removes that person's records only", async () => {
  await pair();
  const theirs = await device(alex);
  await saveEntry(theirs.db, entry(), added("u1")); await theirs.sync();
  await accounts.as(sam, "SELECT public.delete_account()");
  assert.deepEqual((await accounts.pg.query("SELECT DISTINCT owner_id FROM public.entries")).rows, [{ owner_id: alex }]);
  assert.equal((await accounts.pg.query("SELECT 1 FROM auth.users")).rows.length, 1);
});

test("a voice note reaches another device with its audio", async () => {
  const { phone, laptop } = await pair();
  await saveEntry(phone.db, entry(), added("u2"), { added: [voice()], removedIds: [] });
  assert.equal((await countUnsynced(phone.db)).waiting, 2);
  await phone.sync(); await laptop.sync();
  assert.deepEqual(await listVoiceNotes(laptop.db, "a"), await listVoiceNotes(phone.db, "a"));
  assert.deepEqual([...await getVoiceAudio(laptop.db, "v")], [1, 2, 3]);
  assert.deepEqual(await countUnsynced(phone.db), { waiting: 0, conflicts: 0 });
  assert.equal((await laptop.sync()).changed, false);
});

test("audio that has not arrived is left out of backups and fetched next time", async () => {
  const { phone, laptop } = await pair();
  await saveEntry(phone.db, entry(), added("u2"), { added: [voice()], removedIds: [] });
  await phone.sync();
  const real = accounts.transport(sam);
  await assert.rejects(laptop.sync({ ...real, voice: { ...real.voice, download: async () => { throw new Error("offline"); } } }), /offline/);
  assert.equal((await getVoiceAudio(laptop.db, "v")).length, 0);
  assert.equal((await exportArchive(laptop.db)).voice.length, 0);
  await laptop.sync();
  assert.equal((await getVoiceAudio(laptop.db, "v")).length, 3);
});

test("removing a voice note removes its file and the copy on other devices", async () => {
  const { phone, laptop } = await pair();
  await saveEntry(phone.db, entry(), added("u2"), { added: [voice(), voice("w")], removedIds: [] });
  await phone.sync(); await laptop.sync();
  await saveEntry(laptop.db, entry(), added("u3"), { added: [], removedIds: ["v"] });
  await laptop.sync(); await phone.sync();
  assert.deepEqual((await listVoiceNotes(phone.db, "a")).map(note => note.id), ["w"]);
  await deleteEntry(phone.db, "a"); await phone.sync(); await laptop.sync();
  assert.deepEqual(await listEntries(laptop.db), []);
  assert.equal((await accounts.pg.query("SELECT 1 FROM storage.objects")).rows.length, 0);
});

test("removing a voice note while it is being sent still removes it from the account", async () => {
  const { phone, laptop } = await pair();
  await saveEntry(phone.db, entry(), added("u2"), { added: [voice()], removedIds: [] });
  const real = accounts.transport(sam);
  await phone.sync({ ...real, voice: { ...real.voice, upload: async note => { await real.voice.upload(note); await saveEntry(phone.db, entry(), added("u3"), { added: [], removedIds: ["v"] }); return true; } } });
  await phone.sync(); await laptop.sync();
  assert.deepEqual(await listVoiceNotes(laptop.db, "a"), []);
  assert.deepEqual(await listVoiceNotes(phone.db, "a"), []);
});

test("an entry saved by newer words keeps its voice note", async () => {
  const { phone, laptop } = await pair();
  await saveEntry(phone.db, entry(), added("u2"), { added: [voice()], removedIds: [] });
  await phone.sync(); await laptop.sync();
  await saveEntry(laptop.db, entry({ title: "Newer" }), added("u3")); await laptop.sync();
  await deleteEntry(phone.db, "a"); await phone.sync(); await laptop.sync();
  for (const { db } of [phone, laptop]) assert.equal((await getVoiceAudio(db, "v"))?.length, 3);
});

test("keeping an entry that was deleted elsewhere keeps its voice note everywhere", async () => {
  const { phone, laptop } = await pair();
  await saveEntry(phone.db, entry(), added("u2"), { added: [voice()], removedIds: [] });
  await phone.sync(); await laptop.sync();
  await deleteEntry(phone.db, "a"); await phone.sync();
  await saveEntry(laptop.db, entry({ title: "Newer" }), added("u3")); await laptop.sync();
  assert.equal((await listVoiceNotes(laptop.db, "a")).length, 1);
  await resolveConflict(laptop.db, (await listConflicts(laptop.db))[0], "mine");
  await laptop.sync(); await phone.sync();
  const [note] = await listVoiceNotes(phone.db, "a");
  assert.equal((await getVoiceAudio(phone.db, note.id)).length, 3);
});

test("a voice note restored from a backup after removal is sent again", async () => {
  const { phone, laptop } = await pair();
  await saveEntry(phone.db, entry(), added("u2"), { added: [voice()], removedIds: [] });
  await phone.sync();
  const copy = await keepBackup(await exportArchive(phone.db));
  await deleteEntry(phone.db, "a"); await phone.sync();
  await restoreArchive(phone.db, copy);
  await phone.sync();
  await resolveConflict(phone.db, (await listConflicts(phone.db))[0], "mine");
  await phone.sync(); await laptop.sync();
  assert.equal((await listVoiceNotes(laptop.db, "a")).length, 1);
});

test("people cannot reach each other's recordings", async () => {
  const { phone } = await pair();
  await saveEntry(phone.db, entry(), added("u2"), { added: [voice()], removedIds: [] });
  await phone.sync();
  assert.equal((await accounts.as(alex, "SELECT * FROM public.voice_notes")).length, 0);
  assert.equal((await accounts.as(alex, "SELECT * FROM storage.objects")).length, 0);
  assert.equal((await accounts.as(alex, "DELETE FROM storage.objects RETURNING name")).length, 0);
  await assert.rejects(accounts.as(alex, "INSERT INTO storage.objects VALUES ('voice-notes', $1)", [`${sam}/x`]), /row-level security/);
  await assert.rejects(accounts.as(null, "SELECT * FROM public.voice_notes"), /permission denied/);
  await assert.rejects(accounts.as(sam, "UPDATE public.voice_notes SET entry_id = 'b'"), /permission denied/);
});
const details = { project: "Atlas", client: "Northwind", links: ["https://example.com/a"], related: ["b"] };
test("projects, clients, links and linked entries reach another device", async () => {
  const { laptop } = await pair(details);
  const { project, client, links, related } = await getEntry(laptop.db, "a");
  assert.deepEqual({ project, client, links, related }, details);
});
test("an older app that does not send the new fields leaves them alone", async () => {
  const { phone } = await pair(details);
  const [{ answer }] = await accounts.as(sam, "SELECT public.pull_changes(0) AS answer");
  const { project, client, links, related, version, ...old } = answer.changes[0];
  const [{ results }] = await accounts.as(sam, "SELECT public.push_changes($1) AS results", [JSON.stringify([{ ...old, title: "Renamed", changeId: "old-app", baseVersion: version }])]);
  assert.equal(results[0].status, "applied");
  await phone.sync();
  const saved = await getEntry(phone.db, "a");
  assert.deepEqual([saved.title, saved.project, saved.links], ["Renamed", "Atlas", details.links]);
});
test("nothing is sent to an account that would drop the new fields", async () => {
  const phone = await device();
  await saveEntry(phone.db, entry(details), added("u1"));
  const real = accounts.transport(sam);
  await assert.rejects(phone.sync({ ...real, pull: async since => { const { format, ...page } = await real.pull(since); return page; } }), AccountOutdatedError);
  assert.equal((await countUnsynced(phone.db)).waiting, 1);
  await phone.sync();
  assert.equal((await countUnsynced(phone.db)).waiting, 0);
});
test("different links on two devices wait for a choice, and deleting leaves no details behind", async () => {
  const { phone, laptop } = await pair(details);
  await saveEntry(phone.db, entry({ ...details, links: ["https://example.com/b"] }), added("u2"));
  await saveEntry(laptop.db, entry({ ...details, links: [] }), added("u3"));
  await phone.sync(); await laptop.sync();
  const [conflict] = await listConflicts(laptop.db);
  assert.deepEqual(conflict.theirs.links, ["https://example.com/b"]);
  await resolveConflict(laptop.db, conflict, "theirs");
  assert.deepEqual((await getEntry(laptop.db, "a")).links, ["https://example.com/b"]);
  await laptop.sync(); await deleteEntry(laptop.db, "a"); await laptop.sync();
  const { rows: [row] } = await accounts.pg.query("SELECT project, client, links, related, extra FROM public.entries");
  assert.deepEqual(row, { project: "", client: "", links: [], related: [], extra: {} });
});
test("a file keeps its name on another device", async () => {
  const { phone, laptop } = await pair();
  await saveEntry(phone.db, entry(), added("u2"), { added: [{ ...voice("p"), name: "Photo.jpg", mimeType: "image/jpeg", durationMs: 0 }], removedIds: [] });
  await phone.sync(); await laptop.sync();
  const [file] = await listVoiceNotes(laptop.db, "a");
  assert.deepEqual([file.name, file.mimeType], ["Photo.jpg", "image/jpeg"]);
  assert.deepEqual([...await getVoiceAudio(laptop.db, "p")], [1, 2, 3]);
});
