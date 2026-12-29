import test from "node:test";
import assert from "node:assert/strict";
import { growthMap } from "./growth.ts";

const entry = (id, kind, status, skills, extra = {}) => ({ id, kind, status, extra: { skills, ...extra } });
test("a skill stands where its entries show, whatever way it was written", () => {
  const map = growthMap([
    entry("a", "Interest", "Planned", ["Pottery"]), entry("b", "Learning", "Paused", ["french"]), entry("c", "Interest", "Planned", ["French"]),
    entry("d", "Achievement", "Completed", ["Writing", "French"]), entry("e", "Intention", "Completed", ["Rowing"]), entry("f", "Activity", "Completed", ["Maps"], { unsorted: true }), entry("g", "Activity", "In progress", ["Baking"]),
  ]);
  assert.deepEqual(map.map(({ name, stage, entries }) => [name, stage, entries.map(item => item.id).join("")]), [["Pottery", "curious", "a"], ["french", "shown", "bcd"], ["Writing", "shown", "d"], ["Rowing", "shown", "e"], ["Maps", "curious", "f"], ["Baking", "learning", "g"]]);
});
test("finishing a course never shows a skill, and using it does", () => {
  const course = entry("course", "Learning", "Completed", ["French"]);
  assert.deepEqual(growthMap([course]).map(({ stage, evidence }) => [stage, evidence.length]), [["learning", 0]]);
  const [skill] = growthMap([course, entry("trip", "Activity", "Completed", ["french"]), entry("someday", "Activity", "Planned", ["French"]), entry("stopped", "Commitment", "Abandoned", ["French"])]);
  assert.deepEqual([skill.stage, skill.entries.length, skill.evidence.map(item => item.id)], ["shown", 4, ["trip"]]);
});
