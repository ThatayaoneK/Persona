import test from "node:test";
import assert from "node:assert/strict";
import { defaultMemories, pickMemory } from "./memories.ts";

const entry = (id, date, over = {}) => ({ id, date, kind: "Activity", status: "Completed", extra: {}, ...over });
const daily = { every: "day", without: [] };

test("the same day in an earlier year comes first", () => {
  const all = [entry("a", "2026-03-02"), entry("b", "2024-06-10"), entry("c", "2025-06-11")];
  assert.deepEqual(pickMemory(all, daily, "2026-06-10"), { entry: all[1], why: "Two years ago today" });
  assert.equal(pickMemory([all[0], all[2]], defaultMemories, "2026-06-10").why, "One year ago this week");
  assert.equal(pickMemory([all[0]], daily, "2026-06-10").why, "From March 2026");
});
test("nothing recent, open, paused, let go or unwanted is brought back", () => {
  const never = [entry("new", "2026-06-01"), entry("open", "2025-01-01", { status: "Planned" }), entry("paused", "2025-01-01", { status: "Paused" }), entry("gone", "2025-01-01", { status: "Abandoned" }), entry("quiet", "2025-01-01", { extra: { quiet: true } })];
  assert.equal(pickMemory(never, daily, "2026-06-10"), null);
  assert.equal(pickMemory([entry("a", "2025-01-01")], { every: "day", without: ["Activity"] }, "2026-06-10"), null);
  assert.equal(pickMemory([entry("a", "2025-01-01")], { every: "never", without: [] }, "2026-06-10"), null);
});
test("one memory stays for its whole period, and different ones follow", () => {
  const all = Array.from({ length: 40 }, (_, i) => entry(`e${i}`, "2025-01-15"));
  const week = ["2026-06-08", "2026-06-10", "2026-06-14"].map(day => pickMemory(all, defaultMemories, day).entry.id);
  assert.equal(new Set(week).size, 1);
  const days = Array.from({ length: 28 }, (_, i) => pickMemory(all, daily, `2026-06-${String(i + 1).padStart(2, "0")}`).entry.id);
  assert.ok(new Set(days).size > 12);
  assert.equal(pickMemory([...all, entry("later", "2026-06-10")], daily, "2026-06-10").entry.id, days[9]);
});
