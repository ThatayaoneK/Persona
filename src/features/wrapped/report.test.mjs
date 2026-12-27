import test from "node:test";
import assert from "node:assert/strict";
import { buildReport, isInYear, shareText, yearsWithRecords } from "./report.ts";
const make = (id, over) => ({ id, title: id, note: "", area: "Personal", kind: "Activity", status: "Completed", progress: 0, date: "2026-03-04", updatedAt: "", history: [], startDate: "", targetDate: "", completedDate: "", plannedMonths: [], ...over });

test("an entry counts in every year it touches", () => {
  const long = make("x", { date: "2024-12-01", targetDate: "2026-02-01" });
  assert.deepEqual(["2023", "2024", "2025", "2026", "2027"].map(year => isInYear(long, year)), [false, true, true, true, false]);
  assert.equal(isInYear(make("y", { date: "2025-12-30", completedDate: "2026-01-02" }), "2026"), true);
});
test("every record lands in one section and counts match", () => {
  const all = [make("win", { kind: "Achievement" }), make("hope", { kind: "Achievement", status: "Planned" }), make("kept", { kind: "Intention" }), make("open", { kind: "Commitment", status: "Paused" }), make("trip"), make("job", { area: "Work" }), make("skill", { kind: "Learning" }), make("thought", { kind: "Reflection" }), make("curious", { kind: "Interest" }), make("other", { date: "2025-01-01" })];
  const report = buildReport(all, [{ month: "2026-02", note: "Feb" }, { month: "2026-01", note: "" }, { month: "2025-01", note: "old" }], "2026");
  assert.deepEqual(report.sections.map(section => [section.id, section.entries.map(entry => entry.id)]), [["achievements", ["win"]], ["intentions", ["kept"]], ["unfinished", ["open", "hope"].filter(id => id === "open")], ["experiences", ["trip", "curious"]], ["work", ["job"]], ["learning", ["skill"]], ["reflections", ["thought"]]]);
  assert.equal(report.entries.length, 9);
  assert.equal(report.months[2].count, 9);
  assert.deepEqual(report.reflections, [{ month: "2026-02", note: "Feb" }]);
});
test("years come from records and never run ahead of today", () => assert.deepEqual(yearsWithRecords([make("a", { date: "2024-01-01" }), make("b", { date: "2030-01-01" })], [], "2026"), ["2026", "2024"]));
test("sharing includes only what was chosen", () => {
  const report = buildReport([make("win", { kind: "Achievement", note: "private" }), make("trip")], [], "2026");
  assert.equal(shareText(report, new Set(["win"]), false), "My 2026 in review\n\nAchievements\n• win");
  assert.equal(shareText(report, new Set(["win"]), true), "My 2026 in review\n\nAchievements\n• win\n  private");
});
