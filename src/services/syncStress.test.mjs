import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { deleteEntry, exportArchive, getVoiceAudio, initializeDatabase, listEntries, listMonthlyReflections, listVoiceNotes, restoreArchive, saveEntry, saveMonthlyReflection, carryForward } from "./database.ts";
import { eraseEverything } from "./database.ts";
import { countUnsynced, linkAccount, listConflicts, resolveConflict, syncArchive, unlinkAccount, DifferentAccountError } from "./sync.ts";
import { openTestAccounts } from "./testAccount.mjs";
import { keepBackup, openTestDatabase } from "./testDatabase.mjs";

const person = n => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const entry = (over = {}) => ({ id: "a", title: "A walk", note: "", area: "Personal", kind: "Activity", status: "Planned", progress: 0, date: "2026-03-04", updatedAt: "2026-03-04T10:00:00.000Z", history: [], startDate: "", targetDate: "", completedDate: "", plannedMonths: [], project: "", client: "", links: [], related: [], extra: {}, ...over });
const file = id => ({ id, name: `${id}.jpg`, recordedAt: "2026-03-04T10:00:00.000Z", durationMs: 0, mimeType: "image/jpeg", audio: new TextEncoder().encode(`content of ${id}`) });
const history = id => [{ id, date: "2026-03-04", text: `Update ${id}` }];

let accounts;
let people = 0;
before(async () => { accounts = await openTestAccounts(); });
after(() => accounts.pg.close());
async function newPerson() { const id = person(++people); await accounts.addUser(id); return id; }
async function device(userId) {
  const db = openTestDatabase();
  await initializeDatabase(db);
  if (userId) await linkAccount(db, userId, "someone@example.com");
  return db;
}
/** What a person would see, without the order in which things arrived. */
async function seen(db) {
  const entries = await listEntries(db);
  const files = Object.fromEntries(await Promise.all(entries.map(async item => [item.id, await Promise.all((await listVoiceNotes(db, item.id)).map(async note => [note.name, new TextDecoder().decode(await getVoiceAudio(db, note.id))]))])));
  for (const list of Object.values(files)) list.sort();
  return {
    entries: entries.map(({ updatedAt: _at, history: items, ...item }) => ({ ...item, history: items.map(update => update.id).sort() })).sort((a, b) => a.id.localeCompare(b.id)),
    reflections: (await listMonthlyReflections(db)).map(({ month, note }) => ({ month, note })), files,
  };
}
/** The same numbers every time for one seed, so a failure can be repeated. */
function dice(seed) {
  let state = seed;
  const next = () => { state = (state + 0x6d2b79f5) | 0; let t = Math.imul(state ^ (state >>> 15), 1 | state); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return { chance: p => next() < p, pick: list => list[Math.floor(next() * list.length)] };
}
/** An account behind a connection that can break before a request arrives, or after, when only the answer is lost. */
function shaky(account, { chance }) {
  const wrap = work => async (...args) => {
    if (chance(0.15)) throw new Error("connection lost");
    const answer = await work(...args);
    if (chance(0.15)) throw new Error("connection lost");
    return answer;
  };
  return { pull: wrap(account.pull), push: wrap(account.push), voice: Object.fromEntries(Object.entries(account.voice).map(([name, work]) => [name, wrap(work)])) };
}

for (let seed = 1; seed <= 24; seed++) test(`three devices with a poor connection end up the same (${seed})`, async () => {
  const userId = await newPerson();
  const account = accounts.transport(userId);
  const random = dice(seed);
  const devices = [await device(userId), await device(userId), await device(userId)];
  const log = [];
  let count = 0;
  /** Titles written, and files added, that nobody removed on purpose. */
  const wanted = new Set();
  const backups = [];
  for (let turn = 0; turn < 60; turn++) {
    const at = random.pick([0, 1, 2]);
    const db = devices[at];
    const known = await listEntries(db);
    const some = known.length ? random.pick(known) : null;
    const id = `${seed}-${++count}`;
    const act = random.pick(["add", "edit", "edit", "unsort", "file", "unfile", "delete", "reflect", "carry", "backup", "restore", "choose", "sync", "sync", "sync", "sync"]);
    log.push(`${at}:${act}:${some?.id ?? "-"}`);
    if (act === "add") { wanted.add(id); await saveEntry(db, entry({ id, title: id }), history(`h${id}`)); }
    else if (act === "edit" && some) await saveEntry(db, { ...some, note: `edit ${id}`, history: [] }, history(`h${id}`));
    else if (act === "unsort" && some) await saveEntry(db, { ...some, extra: random.pick([{}, { unsorted: true }, { milestone: true, skills: ["Maps", id] }, { threads: ["story"], quiet: true }]), status: random.pick(["Paused", "Abandoned", "Completed"]), completedDate: random.pick(["", "2026-04-01"]), history: [] }, history(`h${id}`));
    else if (act === "file" && some) await saveEntry(db, some, history(`h${id}`), { added: [file(id)], removedIds: [] });
    else if (act === "unfile" && some) { const [note] = await listVoiceNotes(db, some.id); if (note) await saveEntry(db, some, history(`h${id}`), { added: [], removedIds: [note.id] }); }
    else if (act === "delete" && some) { wanted.delete(some.id); await deleteEntry(db, some.id); }
    else if (act === "reflect") await saveMonthlyReflection(db, random.pick(["2026-01", "2026-02"]), `words ${id}`);
    else if (act === "carry" && some) await carryForward(db, [{ id: some.id, update: history(`h${id}`)[0] }], "2026-05");
    else if (act === "backup") backups.push(await keepBackup(await exportArchive(db)));
    else if (act === "restore" && backups.length) { const copy = random.pick(backups); await restoreArchive(db, copy); }
    else if (act === "choose") for (const conflict of await listConflicts(db)) { const keep = random.pick(["mine", "theirs"]); if ((conflict[keep]).deleted) wanted.delete(conflict.mine.id); await resolveConflict(db, conflict, keep); }
    else if (act === "sync") await syncArchive(db, userId, shaky(account, random)).catch(error => { if (!/connection lost/.test(error.message)) throw error; });
  }
  // The connection comes back, and every open question is answered with what is on the device that asks.
  for (let round = 0; round < 12; round++) for (const db of devices) {
    await syncArchive(db, userId, account);
    for (const conflict of await listConflicts(db)) await resolveConflict(db, conflict, "mine");
  }
  const views = await Promise.all(devices.map(seen));
  for (const db of devices) assert.deepEqual(await countUnsynced(db), { waiting: 0, conflicts: 0 }, log.join(" "));
  assert.deepEqual(views[1], views[0], log.join(" "));
  assert.deepEqual(views[2], views[0], log.join(" "));
  for (const id of wanted) assert.ok(views[0].entries.some(item => item.id === id), `${id} was lost: ${log.join(" ")}`);
});

test("signing out during a sync, then someone else joining, mixes nothing", async () => {
  const [sam, alex] = [await newPerson(), await newPerson()];
  const other = await device(alex);
  await saveEntry(other, entry({ id: "theirs", title: "Alex's" }), []);
  await syncArchive(other, alex, accounts.transport(alex));
  // Leaves the account after each of the first requests in turn, so every pause in a sync is tried.
  for (const stopAt of [1, 2, 3, 4, 5]) {
    const db = await device(sam);
    await saveEntry(db, entry({ id: `mine${stopAt}`, title: "Sam's" }), [], { added: [file(`f${stopAt}`)], removedIds: [] });
    let requests = 0;
    const real = accounts.transport(sam);
    const leaving = work => async (...args) => { const answer = await work(...args); if (++requests === stopAt) await unlinkAccount(db); return answer; };
    const account = { pull: leaving(real.pull), push: leaving(real.push), voice: Object.fromEntries(Object.entries(real.voice).map(([name, work]) => [name, leaving(work)])) };
    await assert.rejects(syncArchive(db, sam, account), DifferentAccountError);
    assert.ok((await seen(db)).entries.some(item => item.id === `mine${stopAt}`), "nothing on the device was lost");
    assert.equal(await getVoiceAudio(db, `f${stopAt}`).then(bytes => new TextDecoder().decode(bytes)), `content of f${stopAt}`);
  }
  const { entries } = await seen(other);
  await syncArchive(other, alex, accounts.transport(alex));
  assert.deepEqual((await seen(other)).entries, entries);
  // An archive that belongs to one account is never sent to another.
  await assert.rejects(linkAccount(other, sam, "sam@example.com"), DifferentAccountError);
  await assert.rejects(syncArchive(other, sam, accounts.transport(sam)), DifferentAccountError);
});

test("restoring an old backup never replaces what the account has since", async () => {
  const userId = await newPerson();
  const [phone, laptop] = [await device(userId), await device(userId)];
  const sync = db => syncArchive(db, userId, accounts.transport(userId));
  await saveEntry(phone, entry({ title: "First" }), history("h1"), { added: [file("f")], removedIds: [] });
  const old = await keepBackup(await exportArchive(phone));
  await saveEntry(phone, entry({ title: "Second" }), history("h2")); await sync(phone); await sync(laptop);
  // A new phone, where the person restores before anything has arrived from the account.
  const fresh = await device(userId);
  await restoreArchive(fresh, old);
  await sync(fresh);
  const [conflict] = await listConflicts(fresh);
  assert.deepEqual([conflict.mine.title, conflict.theirs.title], ["First", "Second"]);
  await resolveConflict(fresh, conflict, "theirs");
  for (const db of [fresh, phone, laptop]) await sync(db);
  for (const db of [fresh, phone, laptop]) { const { entries, files } = await seen(db); assert.equal(entries[0].title, "Second"); assert.deepEqual(entries[0].history, ["h1", "h2"]); assert.deepEqual(files.a, [["f.jpg", "content of f"]]); }
});

test("an account that cannot keep the newest details yet loses nothing, and gets them once it can", async () => {
  const files = readdirSync(new URL("../../supabase/migrations/", import.meta.url)).sort();
  const older = await openTestAccounts(files.slice(0, 3));
  try {
    const userId = person(1);
    await older.addUser(userId);
    const [phone, laptop] = [await device(userId), await device(userId)];
    const sync = db => syncArchive(db, userId, older.transport(userId));
    await saveEntry(phone, entry({ title: "Something", extra: { unsorted: true } }), history("h1"));
    await saveEntry(phone, entry({ id: "t", title: "A thread", extra: { thread: true } }), history("h0"));
    await sync(phone); await sync(laptop);
    assert.deepEqual((await seen(laptop)).entries.map(item => [item.id, item.extra]), [["a", {}]]);
    assert.deepEqual(await countUnsynced(phone), { waiting: 1, conflicts: 0 });
    await saveEntry(laptop, entry({ title: "Something more" }), history("h2"));
    await sync(laptop); await sync(phone);
    const mine = (await seen(phone)).entries.find(item => item.id === "a");
    assert.deepEqual([mine.title, mine.extra], ["Something more", { unsorted: true }]);
    for (const file of files.slice(3)) await older.migrate(file);
    await sync(phone); await sync(laptop);
    assert.deepEqual((await seen(laptop)).entries, (await seen(phone)).entries);
    assert.deepEqual((await seen(laptop)).entries.map(item => item.extra), [{ unsorted: true }, { thread: true }]);
    assert.deepEqual(await countUnsynced(phone), { waiting: 0, conflicts: 0 });
    // A device that still runs an older Persona does not send the new part, and does not remove it.
    const { extra: _extra, ...old } = entry({ title: "From an old app" });
    const { version } = (await older.transport(userId).pull(0)).changes.find(item => item.id === "a");
    await older.transport(userId).push([{ ...old, type: "entry", changeId: "old", deleted: false, baseVersion: version }]);
    await sync(phone);
    assert.deepEqual((await seen(phone)).entries.find(item => item.id === "a").extra, { unsorted: true });
  } finally { await older.pg.close(); }
});

test("everything an archive holds reaches a second device, and later changes and deletions follow", async () => {
  const userId = await newPerson();
  const [phone, laptop] = [await device(userId), await device(userId)];
  const sync = db => syncArchive(db, userId, accounts.transport(userId));
  const both = async () => { await sync(phone); await sync(laptop); await sync(phone); assert.deepEqual(await seen(laptop), await seen(phone)); };
  await saveEntry(phone, entry({ id: "story", title: "Moving house", extra: { thread: true } }), history("s1"));
  await saveEntry(phone, entry({ id: "me", title: "Designer", extra: { profile: true, include: ["win"] } }), history("p1"));
  await saveEntry(phone, entry({ id: "win", title: "Sold the flat", kind: "Achievement", status: "Completed", completedDate: "2026-05-01", startDate: "2026-01-02", targetDate: "2026-06-01", project: "House", client: "Us", links: ["https://example.com/"], related: ["plan"], extra: { milestone: true, threads: ["story"], skills: ["Bargaining"] } }), history("w1"), { added: [file("photo"), { ...file("voice"), name: "", mimeType: "audio/mp4", durationMs: 1200 }], removedIds: [] });
  await saveEntry(phone, entry({ id: "plan", title: "Find a place", kind: "Intention", plannedMonths: ["2026-03"] }), history("n1"));
  await saveEntry(phone, entry({ id: "loose", title: "A thought", status: "Completed", extra: { unsorted: true, quiet: true } }), history("l1"));
  await saveMonthlyReflection(phone, "2026-03", "A full month.");
  await both();
  assert.equal((await seen(laptop)).entries.length, 5);
  // Offline on both sides: carried on, let go, taken out of the story, and removed.
  await carryForward(laptop, [{ id: "plan", update: history("n2")[0] }], "2026-04");
  await saveEntry(laptop, entry({ id: "win", title: "Sold the flat", kind: "Achievement", status: "Completed", completedDate: "2026-05-02", extra: { skills: ["Bargaining", "Patience"] } }), history("w2"), { added: [], removedIds: ["voice"] });
  await deleteEntry(phone, "loose");
  await saveMonthlyReflection(phone, "2026-04", "A quiet one.");
  await saveEntry(phone, entry({ id: "story", title: "Moving home", extra: { thread: true } }), history("s2"));
  await both();
  const { entries, reflections, files } = await seen(laptop);
  const of = id => entries.find(item => item.id === id);
  assert.deepEqual([of("plan").plannedMonths, of("win").extra, of("win").completedDate, of("win").history, of("loose"), of("story").title, reflections.length, files.win.length], [["2026-03", "2026-04"], { skills: ["Bargaining", "Patience"] }, "2026-05-02", ["w1", "w2"], undefined, "Moving home", 2, 1]);
});

test("an upload that stops at any point is finished later, once", async () => {
  // The bytes go first and what describes them second, so either can be missing when the connection breaks.
  for (const stop of ["before", "between", "after"]) {
    const userId = await newPerson();
    const [phone, laptop] = [await device(userId), await device(userId)];
    const real = accounts.transport(userId);
    await saveEntry(phone, entry(), history("h1"), { added: [file(`x${stop}`), file(`y${stop}`)], removedIds: [] });
    let broken = 0;
    const upload = async note => {
      if (broken++) throw new Error("connection lost");
      if (stop === "between") await accounts.as(userId, "INSERT INTO storage.objects VALUES ('voice-notes', $1, $2)", [`${userId}/${note.id}`, note.audio]);
      if (stop === "after") await real.voice.upload(note);
      throw new Error("connection lost");
    };
    await assert.rejects(syncArchive(phone, userId, { ...real, voice: { ...real.voice, upload } }), /connection lost/);
    assert.ok((await countUnsynced(phone)).waiting > 0, "it does not look finished");
    // Another device never shows a file whose upload did not finish.
    await syncArchive(laptop, userId, real);
    assert.equal((await seen(laptop)).files.a.length, stop === "after" ? 1 : 0);
    await syncArchive(phone, userId, real); await syncArchive(laptop, userId, real);
    assert.deepEqual((await seen(laptop)).files.a, [[`x${stop}.jpg`, `content of x${stop}`], [`y${stop}.jpg`, `content of y${stop}`]]);
    assert.deepEqual(await countUnsynced(phone), { waiting: 0, conflicts: 0 });
  }
});

test("a device that changes hands holds only the archive of the person who uses it", async () => {
  const [sam, alex] = [await newPerson(), await newPerson()];
  const db = await device(sam);
  await saveEntry(db, entry({ id: "same-id", title: "Sam's" }), history("h1"), { added: [file("same-file")], removedIds: [] });
  await syncArchive(db, sam, accounts.transport(sam));
  await eraseEverything(db);
  await linkAccount(db, alex, "alex@example.com");
  await syncArchive(db, alex, accounts.transport(alex));
  assert.deepEqual((await seen(db)).entries, []);
  await saveEntry(db, entry({ id: "same-id", title: "Alex's" }), history("h1"), { added: [{ ...file("same-file"), audio: new TextEncoder().encode("other") }], removedIds: [] });
  await syncArchive(db, alex, accounts.transport(alex));
  await eraseEverything(db);
  await linkAccount(db, sam, "sam@example.com");
  await syncArchive(db, sam, accounts.transport(sam));
  const { entries, files } = await seen(db);
  assert.deepEqual([entries.map(item => item.title), files["same-id"]], [["Sam's"], [["same-file.jpg", "content of same-file"]]]);
});
