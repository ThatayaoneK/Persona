import test from "node:test";
import assert from "node:assert/strict";
import { isAutomatic } from "./changes.ts";
import { filterEntries, filterReflections, groupByMonth, noFilters } from "./filters.ts";
import { groupFor } from "./groups.ts";

const make = over => ({ id: "x", title: "Walk", note: "", area: "Personal", kind: "Activity", status: "Completed", progress: 100, date: "2026-03-04", updatedAt: "", history: [], startDate: "", targetDate: "", completedDate: "", plannedMonths: [], project: "", client: "", links: [], related: [], extra: {}, ...over });
const shape = groups => groups.map(group => [group.title, group.entries.map(entry => entry.id)]);

test("search finds months, years, file names and words added later, but not what Persona noted", () => {
  const list = [make({ id: "a", history: [{ id: "h", date: "", text: "The teacher was kind" }, { id: "g", date: "", text: "Status: Planned → Completed" }] }), make({ id: "b", date: "2025-11-02" })];
  const files = new Map([["b", [{ name: "Beach.jpg", mimeType: "image/jpeg" }]]]);
  const ids = over => filterEntries(list, { ...noFilters, ...over }, files).map(entry => entry.id);
  assert.deepEqual([ids({ query: "november" }), ids({ query: "2026 march" }), ids({ query: "beach.jpg" }), ids({ query: "teacher" }), ids({ query: "planned" })], [["b"], ["a"], ["b"], ["a"], []]);
  assert.deepEqual([ids({ time: "2025" }), ids({ time: "2026-03" }), ids({ time: "2026-04" })], [["b"], ["a"], []]);
});
test("Persona's own notes are told apart from a person's", () => {
  for (const text of ["Added as “Something I did” · Planned", "Updated notes", "Progress: 30% → 60%", "Added 2 voice notes", "Carried forward from May 2026 to June 2026"]) assert.equal(isAutomatic(text), true, text);
  for (const text of ["Added 2 chapters today", "Progress is slow", "Status quo", "Updated notes with Sam"]) assert.equal(isAutomatic(text), false, text);
});
test("monthly reflections are found by their words and month, and stand under it", () => {
  const notes = [{ month: "2026-03", note: "Calmer days" }, { month: "2026-02", note: "" }, { month: "2025-06", note: "A slow month" }];
  const months = over => filterReflections(notes, { ...noFilters, ...over }).map(item => item.month);
  assert.deepEqual([months({}), months({ query: "calmer" }), months({ query: "june" }), months({ time: "2025" }), months({ kind: "Reflection" }), months({ kind: "Learning" }), months({ area: "Work" })], [["2026-03", "2025-06"], ["2026-03"], ["2025-06"], ["2025-06"], ["2026-03", "2025-06"], [], []]);
  assert.deepEqual(groupByMonth([make({ date: "2026-01-02" })], filterReflections(notes, noFilters)).map(group => [group.month, group.entries.length, group.reflection]), [["2026-03", 0, "Calmer days"], ["2026-01", 1, undefined], ["2025-06", 0, "A slow month"]]);
});
test("Personal starts with what is still open, unless something is searched for", () => {
  const list = [make({ id: "done" }), make({ id: "curious", kind: "Interest", status: "Planned" }), make({ id: "open", kind: "Intention", status: "Planned", date: "2025-01-01" })];
  assert.deepEqual(shape(groupFor("Personal", list, [], false)), [["Still open", ["open"]], ["March 2026", ["done", "curious"]]]);
  assert.deepEqual(shape(groupFor("Personal", list, [], true)), [["March 2026", ["done", "curious"]], ["January 2025", ["open"]]]);
});
test("Work is grouped by project, unfinished ones first", () => {
  const list = [make({ id: "a", project: "Old" }), make({ id: "b" }), make({ id: "c", project: "New", status: "In progress" }), make({ id: "d", project: "New" })];
  assert.deepEqual(shape(groupFor("Work", list, [], false)), [["New", ["c", "d"]], ["Old", ["a"]], ["Outside a project", ["b"]]]);
  assert.deepEqual(shape(groupFor("Work", [make({})], [], false)), [["All work", ["x"]]]);
});
