import test from "node:test";
import assert from "node:assert/strict";
import { buildReport, finishedYears, highlights, isInPeriod, monthsIn, periodName, quarterOf, repeated, shareText, sorts } from "./report.ts";
const make = (id, over) => ({ id, title: id, note: "", area: "Personal", kind: "Activity", status: "Completed", progress: 0, date: "2026-03-04", updatedAt: "", history: [], startDate: "", targetDate: "", completedDate: "", plannedMonths: [], project: "", client: "", links: [], related: [], extra: {}, ...over });

test("an entry counts in every year it touches", () => {
  const long = make("x", { status: "In progress", date: "2024-12-01", targetDate: "2026-02-01" });
  assert.deepEqual(["2023", "2024", "2025", "2026", "2027"].map(year => isInPeriod(long, year)), [false, true, true, true, false]);
  assert.equal(isInPeriod(make("y", { date: "2025-12-30", completedDate: "2026-01-02" }), "2026"), true);
});
test("every record lands in one section and counts match", () => {
  const all = [make("win", { kind: "Achievement" }), make("hope", { kind: "Achievement", status: "Planned" }), make("kept", { kind: "Intention" }), make("open", { kind: "Commitment", status: "Paused" }), make("trip"), make("job", { area: "Work" }), make("skill", { kind: "Learning" }), make("thought", { kind: "Reflection" }), make("curious", { kind: "Interest" }), make("other", { date: "2025-01-01" })];
  const report = buildReport(all, [{ month: "2026-02", note: "Feb" }, { month: "2026-01", note: "" }, { month: "2025-01", note: "old" }], "2026");
  assert.deepEqual(report.sections.map(section => [section.id, section.entries.map(entry => entry.id)]), [["achievements", ["win"]], ["intentions", ["kept"]], ["experiences", ["trip", "curious"]], ["work", ["job"]], ["learning", ["skill"]], ["reflections", ["thought"]], ["unfinished", ["hope", "open"]]]);
  assert.equal(report.entries.length, 9);
  assert.equal(report.sections.flatMap(section => section.entries).length, 9);
  assert.equal(report.moments.length, 7);
  assert.equal(report.months[2].count, 7);
  assert.deepEqual(report.reflections, [{ month: "2026-02", note: "Feb" }]);
});
test("a year gets a Wrapped only once it is over", () => {
  assert.deepEqual(finishedYears(["2024", "2026", "2030", "2025"], "2026"), ["2025", "2024"]);
  assert.deepEqual(finishedYears(["2026"], "2026"), []);
  assert.deepEqual(finishedYears(["2026"], "2027"), ["2026"]);
});
test("highlights describe the period and name the earliest busiest month", () => {
  const all = [make("a", { date: "2026-02-01" }), make("b", { date: "2026-05-01" }), make("c", { date: "2025-12-01", completedDate: "2026-01-02" })];
  assert.deepEqual(highlights(buildReport(all, [], "2026")), { moments: 3, months: 3, busiest: { month: "2026-01", count: 1 }, tied: true });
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
  const running = make("running", { status: "In progress", date: "2026-01-10", startDate: "2026-02-01", targetDate: "2026-05-20" });
  const planned = make("planned", { status: "Planned", date: "2026-01-10", plannedMonths: ["2026-04"] });
  const notes = [{ month: "2026-03", note: "March" }, { month: "2026-04", note: "April" }];
  const ids = period => buildReport([running, planned], notes, period).entries.map(entry => entry.id);
  assert.deepEqual([ids("2026-01"), ids("2026-03"), ids("2026-04"), ids("2026-Q2"), ids("2026-Q3")], [["running", "planned"], ["running"], ["running", "planned"], ["running", "planned"], ["running"]]);
  assert.deepEqual(buildReport([], notes, "2026-Q1").reflections, [notes[0]]);
  assert.equal(buildReport([running], [], "2026-Q1").months.length, 3);
});

/** Where one entry stands in each of some periods. */
const standing = (entry, ...periods) => periods.map(period => { const report = buildReport([entry], [], period); return report.moments.length ? "happened" : report.others.length ? report.sections[0].id : "-"; });
test("something that spans months is counted once, when it was finished", () => {
  const course = make("course", { kind: "Learning", date: "2026-01-10", startDate: "2026-01-10", completedDate: "2026-04-02" });
  assert.deepEqual(standing(course, "2025-12", "2026-01", "2026-02", "2026-04", "2026-05"), ["-", "underway", "underway", "happened", "-"]);
  assert.deepEqual(buildReport([course], [], "2026").months.map(item => item.count).slice(0, 5), [0, 0, 0, 1, 0]);
  assert.deepEqual(standing({ ...course, status: "In progress", completedDate: "" }, "2025-12", "2026-01", "2026-06"), ["-", "underway", "underway"]);
});
test("finished after its original day, it was a plan then and counts later", () => {
  assert.deepEqual(standing(make("letter", { kind: "Intention", date: "2026-01-10", completedDate: "2026-03-03" }), "2026-01", "2026-02", "2026-03"), ["unfinished", "-", "happened"]);
  assert.deepEqual(standing(make("early", { kind: "Commitment", date: "2026-01-10", targetDate: "2026-06-01", completedDate: "2026-02-03" }), "2026-01", "2026-02", "2026-03"), ["unfinished", "happened", "-"]);
});
test("planned for a month is never done in that month", () => {
  const moved = make("moved", { kind: "Achievement", status: "Planned", date: "2026-01-10", plannedMonths: ["2026-03", "2026-04"] });
  assert.deepEqual(standing(moved, "2026-01", "2026-02", "2026-03", "2026-04"), ["unfinished", "-", "unfinished", "unfinished"]);
  assert.deepEqual(standing({ ...moved, status: "Completed", completedDate: "2026-04-20" }, "2026-03", "2026-04"), ["unfinished", "happened"]);
  // Done early, it does not turn up in the month it was moved to.
  assert.deepEqual(standing({ ...moved, status: "Completed", completedDate: "2026-03-20" }, "2026-03", "2026-04"), ["happened", "-"]);
});
test("paused and let go are listed and not counted", () => {
  for (const status of ["Paused", "Abandoned"]) for (const kind of ["Activity", "Achievement", "Learning", "Intention", "Commitment"]) assert.deepEqual(standing(make("x", { kind, status }), "2026-03", "2026-04"), ["unfinished", "-"]);
  assert.deepEqual(standing(make("x", { kind: "Interest", status: "Paused" }), "2026-03"), ["happened"]);
});
test("a day that was corrected moves the entry, and never lets it finish before it began", () => {
  assert.deepEqual(standing(make("x", { date: "2026-05-04", completedDate: "2026-03-04" }), "2026-03", "2026-05"), ["-", "happened"]);
});
test("when something happened and when it was written down stay apart", () => {
  const written = date => ({ history: [{ id: "2", date: "2026-12-01", text: "Updated notes" }, { id: "1", date, text: "Added" }] });
  const all = [make("late", { date: "2026-03-04", ...written("2026-06-01") }), make("then", { date: "2026-03-05", ...written("2026-03-05") }), make("old", { date: "2019-01-01", ...written("2026-03-20") })];
  const { moments, writtenLater, lookedBack } = buildReport(all, [], "2026-03");
  assert.deepEqual([moments.map(entry => entry.id), writtenLater, lookedBack], [["late", "then"], 1, 1]);
});
test("the headline, months, sorts and lists always agree", () => {
  const kinds = ["Activity", "Achievement", "Learning", "Reflection", "Intention", "Commitment", "Interest"], statuses = ["Planned", "In progress", "Completed", "Paused", "Abandoned"];
  const day = n => `2026-${String(1 + n % 12).padStart(2, "0")}-15`;
  let n = 0;
  const all = kinds.flatMap(kind => statuses.flatMap(status => ["Personal", "Work"].flatMap(area => [{}, { milestone: true }, { unsorted: true }].map(extra => { n += 5; return make(`${n}`, { kind, status, area, extra, date: day(n), startDate: n % 3 ? "" : day(n), targetDate: n % 4 ? "" : "2026-12-20", completedDate: status === "Completed" ? day(n + 2) : "", plannedMonths: n % 2 ? ["2026-07"] : [] }); }))));
  for (const period of ["2026", "2026-Q1", "2026-Q3", "2026-07", "2026-12"]) {
    const report = buildReport(all, [], period);
    const listed = report.sections.flatMap(section => section.entries.map(entry => entry.id));
    assert.equal(new Set(listed).size, listed.length);
    assert.equal(listed.length, report.entries.length);
    assert.equal(report.months.reduce((sum, item) => sum + item.count, 0), report.moments.length);
    const plain = report.moments.filter(entry => entry.extra.unsorted || entry.kind === "Interest").length;
    assert.equal(sorts(report).reduce((sum, item) => sum + item.count, plain), report.moments.length);
  }
  // Each moment has one day, so the months of a year hold every moment once.
  assert.equal(monthsIn("2026").reduce((sum, month) => sum + buildReport(all, [], month).moments.length, 0), buildReport(all, [], "2026").moments.length);
});
test("an empty period holds nothing", () => {
  const { moments, others, sections, writtenLater, lookedBack } = buildReport([make("a")], [], "2024-02");
  assert.deepEqual([moments, others, sections, writtenLater, lookedBack], [[], [], [], 0, 0]);
});
test("projects and skills are named when several moments shared them", () => {
  const all = [make("a", { project: "Site", extra: { skills: ["Writing"] } }), make("b", { project: "Site", extra: { skills: ["writing"] } }), make("c", { project: "Site", status: "Planned" }), make("d", { project: "Once" })];
  assert.deepEqual(repeated(buildReport(all, [], "2026")), [{ name: "Site", kind: "project", count: 2 }, { name: "Writing", kind: "skill", count: 2 }]);
});
