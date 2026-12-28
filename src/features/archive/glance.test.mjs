import test from "node:test";
import assert from "node:assert/strict";
import { glance } from "./glance.ts";

const entry = (id, date, extra = {}) => ({ id, title: id, date, updatedAt: date, extra });
test("years run without gaps, and a thread runs through the years between its entries", () => {
  const years = glance([entry("c", "2026-02-01", { threads: ["t"] }), entry("b", "2024-11-02", { milestone: true }), entry("a", "2024-03-01", { threads: ["t"] })], [entry("t", "2026-01-01"), entry("empty", "2026-01-01")]);
  assert.deepEqual(years.map(item => [item.year, item.count, item.threads.map(({ id, from, to }) => [id, from, to])]), [["2026", 1, [["t", 0, 1]]], ["2025", 0, [["t", 0, 11]]], ["2024", 2, [["t", 2, 11]]]]);
  assert.deepEqual(years[2].months.filter(item => item.count).map(item => [item.month, item.count, item.milestones]), [["2024-03", 1, 0], ["2024-11", 1, 1]]);
  assert.deepEqual(years[2].milestones.map(item => item.id), ["b"]);
  assert.deepEqual(glance([], []), []);
});
