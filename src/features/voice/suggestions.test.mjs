import assert from "node:assert/strict";
import test from "node:test";
import { applyField, checkSuggestions, fillIn, nothingSuggested, takeBack } from "./suggestions.ts";

const blank = { title: "", note: "", area: "Personal", kind: "Activity", status: "Completed", progress: "100", date: "2026-01-10", startDate: "", targetDate: "", completedDate: "", project: "", client: "", links: [], related: [], extra: {}, link: "" };
const found = (fields, skills = []) => ({ ...nothingSuggested, fields, skills });

test("fills an empty form, and the status follows the type", () => {
  const { next, fields, skills } = fillIn(blank, blank, found({ title: "Learn to weld", note: "I want to learn to weld", kind: "Intention" }, ["Welding"]));
  assert.deepEqual([next.title, next.note, next.kind, next.status, next.progress, next.extra.skills], ["Learn to weld", "I want to learn to weld", "Intention", "Planned", "0", ["Welding"]]);
  assert.deepEqual(fields, ["kind", "title", "note"]);
  assert.deepEqual(skills, ["Welding"]);
});
test("never replaces what the person typed or chose", () => {
  const typed = { ...blank, title: "Mine", note: "My words", kind: "Reflection", status: "Paused", progress: "40", project: "Garden" };
  const { next } = fillIn(typed, blank, found({ title: "Other", note: "What I said", kind: "Achievement", project: "House", status: "Completed", area: "Work" }));
  assert.deepEqual([next.title, next.note, next.kind, next.status, next.progress, next.project, next.area], ["Mine", "My words\n\nWhat I said", "Reflection", "Paused", "40", "Garden", "Work"]);
});
test("does not add the same words or skills twice", () => {
  const once = fillIn(blank, blank, found({ note: "I ran" }, ["Running"])).next;
  const twice = fillIn(once, blank, found({ note: "I ran" }, ["running"])).next;
  assert.deepEqual(twice, once);
});
test("everything filled in can be taken out again, one by one or all together", () => {
  const filled = fillIn(blank, blank, found({ title: "T", note: "N", kind: "Commitment", status: "In progress", project: "House" }, ["Welding", "Painting"]));
  assert.equal(filled.next.status, "In progress");
  const without = takeBack(filled.next, filled, ["project"], ["Welding"]);
  assert.deepEqual([without.project, without.extra.skills, without.title, without.status], ["", ["Painting"], "T", "In progress"]);
  const back = takeBack(filled.next, filled);
  assert.deepEqual([back.title, back.note, back.kind, back.status, back.progress, back.project, back.extra.skills], ["", "", "Activity", "Completed", "100", "", []]);
});
test("taking out the type brings back the status it had", () => {
  const filled = fillIn(blank, blank, found({ kind: "Intention" }));
  assert.equal(filled.next.status, "Planned");
  assert.equal(takeBack(filled.next, filled, ["kind"], []).status, "Completed");
});
test("what the person changed after filling in is theirs", () => {
  const filled = fillIn(blank, blank, found({ title: "T", note: "N" }));
  const back = takeBack({ ...filled.next, title: "Better" }, filled);
  assert.deepEqual([back.title, back.note], ["Better", ""]);
});
test("choosing a type sorts an unsorted entry", () => {
  assert.deepEqual(applyField({ ...blank, extra: { unsorted: true, milestone: true } }, "kind", "Learning"), { kind: "Learning", extra: { milestone: true } });
});

test("suggestions from outside are checked field by field", () => {
  const said = "I finished the Acme site for Thabo";
  assert.throws(() => checkSuggestions("text", said));
  assert.throws(() => checkSuggestions([], said));
  const { fields, skills } = checkSuggestions({ title: "  Finished\nthe site ", kind: "Task", area: "Work", status: "Done", date: "2026-02-31", project: "Acme site", client: "Globex", progress: 100, skills: ["Design", 4, "design", ""], startDate: "2026-02-01", targetDate: "2026-01-01" }, said);
  assert.deepEqual(fields, { title: "Finished the site", area: "Work", project: "Acme site" });
  assert.deepEqual(skills, ["Design"]);
});
