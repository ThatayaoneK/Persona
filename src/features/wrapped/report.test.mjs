import test from "node:test";
import assert from "node:assert/strict";
import { buildReport, finishedYears, highlights, isInPeriod, monthsIn, periodName, quarterOf, shareText } from "./report.ts";
const make = (id, over) => ({ id, title: id, note: "", area: "Personal", kind: "Activity", status: "Completed", progress: 0, date: "2026-03-04", updatedAt: "", history: [], startDate: "", targetDate: "", completedDate: "", plannedMonths: [], project: "", client: "", links: [], related: [], extra: {}, ...over });

test("an entry counts in every year it touches", () => {
  const long = make("x", { date: "2024-12-01", targetDate: "2026-02-01" });
  assert.deepEqual(["2023", "2024", "2025", "2026", "2027"].map(year => isInPeriod(long, year)), [false, true, true, true, false]);
  assert.equal(isInPeriod(make("y", { date: "2025-12-30", completedDate: "2026-01-02" }), "2026"), true);
});
test("every record lands in one section and counts match", () => {
  const all = [make("win", { kind: "Achievement" }), make("hope", { kind: "Achievement", status: "Planned" }), make("kept", { kind: "Intention" }), make("open", { kind: "Commitment", status: "Paused" }), make("trip"), make("job", { area: "Work" }), make("skill", { kind: "Learning" }), make("thought", { kind: "Reflection" }), make("curious", { kind: "Interest" }), make("other", { date: "2025-01-01" })];
  const report = buildReport(all, [{ month: "2026-02", note: "Feb" }, { month: "2026-01", note: "" }, { month: "2025-01", note: "old" }], "2026");
  assert.deepEqual(report.sections.map(section => [section.id, section.entries.map(entry => entry.id)]), [["achievements", ["win"]], ["intentions", ["kept"]], ["unfinished", ["open", "hope"].filter(id => id === "open")], ["experiences", ["trip", "curious"]], ["work", ["job"]], ["learning", ["skill"]], ["reflections", ["thought"]]]);
  assert.equal(report.entries.length, 9);
  assert.equal(report.months[2].count, 9);
  assert.deepEqual(report.reflections, [{ month: "2026-02", note: "Feb" }]);
});
test("a year gets a Wrapped only once it is over", () => {
  assert.deepEqual(finishedYears(["2024", "2026", "2030", "2025"], "2026"), ["2025", "2024"]);
  assert.deepEqual(finishedYears(["2026"], "2026"), []);
  assert.deepEqual(finishedYears(["2026"], "2027"), ["2026"]);
});
test("highlights describe the period and name the earliest busiest month", () => {
  const all = [make("a", { date: "2026-02-01" }), make("b", { date: "2026-05-01" }), make("c", { date: "2025-12-01", completedDate: "2026-01-02" })];
  assert.deepEqual(highlights(buildReport(all, [], "2026")), { moments: 3, months: 2, busiest: { month: "2026-02", count: 1 }, tied: true });
  assert.deepEqual(highlights(buildReport([], [], "2026")), { moments: 0, months: 0, busiest: null, tied: false });
});
test("sharing includes only what was chosen", () => {
  const report = buildReport([make("win", { kind: "Achievement", note: "private" }), make("trip")], [], "2026");
  assert.equal(shareText(report, new Set(["win"]), false), "My 2026 in review\n\nWhat I reached\n• win");
  assert.equal(shareText(report, new Set(["win"]), true), "My 2026 in review\n\nWhat I reached\n• win\n  private");
});
test("quarters and months cover the right months", () => {
  assert.deepEqual(monthsIn("2026-Q1"), ["2026-01", "2026-02", "2026-03"]);
  assert.deepEqual(monthsIn("2026-Q4"), ["2026-10", "2026-11", "2026-12"]);
  assert.deepEqual(monthsIn("2026-07"), ["2026-07"]);
  assert.deepEqual(["2026-01", "2026-03", "2026-04", "2026-12"].map(quarterOf), ["2026-Q1", "2026-Q1", "2026-Q2", "2026-Q4"]);
  assert.deepEqual(["2026", "2026-Q2", "2026-05"].map(periodName), ["2026", "Q2 2026", "May 2026"]);
});
test("a shorter report holds only what touched it", () => {
  const running = make("running", { date: "2026-01-10", startDate: "2026-02-01", targetDate: "2026-05-20" });
  const planned = make("planned", { date: "2026-01-10", plannedMonths: ["2026-04"] });
  const notes = [{ month: "2026-03", note: "March" }, { month: "2026-04", note: "April" }];
  const ids = period => buildReport([running, planned], notes, period).entries.map(entry => entry.id);
  assert.deepEqual([ids("2026-01"), ids("2026-03"), ids("2026-04"), ids("2026-Q2"), ids("2026-Q3")], [["running", "planned"], ["running"], ["running", "planned"], ["running", "planned"], []]);
  assert.deepEqual(buildReport([], notes, "2026-Q1").reflections, [notes[0]]);
  assert.equal(buildReport([running], [], "2026-Q1").months.length, 3);
});
