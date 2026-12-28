import test from "node:test";
import assert from "node:assert/strict";
import { describeChanges } from "./changes.ts";
import { filterEntries, groupByMonth, noFilters } from "./filters.ts";
import { addMonths, isDateKey, monthGrid, toDateKey } from "../../lib/dates.ts";

const make = over => ({ id: "x", title: "Walk", note: "by the river", area: "Personal", kind: "Activity", status: "Completed", progress: 100, date: "2026-03-04", updatedAt: "", history: [], startDate: "", targetDate: "", completedDate: "", plannedMonths: [], project: "", client: "", links: [], related: [], extra: {}, ...over });

test("filters combine and search matches every word", () => {
  const list = [make({ id: "1" }), make({ id: "2", area: "Work", title: "River report" }), make({ id: "3", kind: "Learning" })];
  const ids = over => filterEntries(list, { ...noFilters, ...over }).map(item => item.id);
  assert.deepEqual(ids({}), ["1", "2", "3"]);
  assert.deepEqual(ids({ query: " RIVER  walk " }), ["1", "3"]);
  assert.deepEqual(ids({ query: "river", area: "Work" }), ["2"]);
  assert.deepEqual(ids({ query: "walk", kind: "Learning", status: "Completed" }), ["3"]);
  assert.deepEqual(ids({ query: "sea" }), []);
});
test("describes only what changed", () => {
  assert.equal(describeChanges(make(), make()), "");
  assert.equal(describeChanges(make(), make({ title: "Run", date: "2026-03-05" })), "Title: Walk → Run · Date: 2026-03-04 → 2026-03-05");
});
test("groups by month in the order given", () => {
  assert.deepEqual(groupByMonth([make({ date: "2026-03-04" }), make({ date: "2026-03-01" }), make({ date: "2025-12-31" })]).map(group => [group.month, group.entries.length]), [["2026-03", 2], ["2025-12", 1]]);
});
test("calendar helpers handle month ends and leap years", () => {
  assert.equal(addMonths("2026-12", 1), "2027-01");
  assert.equal(addMonths("2026-01", -1), "2025-12");
  assert.equal(isDateKey("2028-02-29"), true);
  assert.equal(isDateKey("2026-02-29"), false);
  assert.equal(toDateKey(new Date(2026, 0, 1, 0, 5)), "2026-01-01");
  const grid = monthGrid("2026-02");
  assert.deepEqual([grid.length, grid[0][0], grid[3][6]], [4, "2026-02-01", "2026-02-28"]);
});
