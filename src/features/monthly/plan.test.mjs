import test from "node:test";
import assert from "node:assert/strict";
import { isInMonth, viewMonth } from "./plan.ts";

const make = over => ({ id: "x", title: "", note: "", area: "Personal", kind: "Intention", status: "Planned", progress: 0, date: "2026-03-04", updatedAt: "", history: [], startDate: "", targetDate: "", completedDate: "", plannedMonths: [], project: "", client: "", links: [], related: [], extra: {}, ...over });

test("an entry belongs to its own month, planned months, and every month it spans", () => {
  assert.equal(isInMonth(make(), "2026-03"), true);
  assert.equal(isInMonth(make(), "2026-04"), false);
  assert.equal(isInMonth(make({ plannedMonths: ["2026-05"] }), "2026-05"), true);
  assert.equal(isInMonth(make({ plannedMonths: ["2026-05"] }), "2026-03"), false);
  const spanning = make({ startDate: "2025-12-20", targetDate: "2026-02-03" });
  assert.deepEqual(["2025-11", "2025-12", "2026-01", "2026-02", "2026-03"].map(month => isInMonth(spanning, month)), [false, true, true, true, false]);
});
test("only unfinished things that are not already in the month can be carried", () => {
  const entries = [make({ id: "open" }), make({ id: "paused", status: "Paused" }), make({ id: "done", status: "Completed" }), make({ id: "left", status: "Abandoned" }), make({ id: "already", plannedMonths: ["2026-03", "2026-04"] }), make({ id: "interest", kind: "Interest" })];
  assert.deepEqual(viewMonth(entries, "2026-04", "2026-03").toCarry.map(item => item.id), ["open", "paused"]);
});
test("a month shows as done only what was done in it", () => {
  const entries = [
    make({ id: "hope", kind: "Achievement", plannedMonths: ["2026-04"] }), make({ id: "later", kind: "Achievement", status: "Completed", date: "2026-04-02", completedDate: "2026-05-09" }),
    make({ id: "won", kind: "Achievement", status: "Completed", completedDate: "2026-04-09" }), make({ id: "trip", kind: "Activity", plannedMonths: ["2026-04"] }), make({ id: "stopped", kind: "Activity", status: "Abandoned", date: "2026-04-02" }),
    make({ id: "course", kind: "Learning", status: "In progress", date: "2026-04-02" }), make({ id: "walk", kind: "Activity", status: "Completed", date: "2026-04-02" }), make({ id: "aim", plannedMonths: ["2026-04"] }),
    make({ id: "thought", kind: "Reflection", date: "2026-04-02" }),
  ];
  const { plans, activities, achievements } = viewMonth(entries, "2026-04", "2026-03");
  assert.deepEqual([plans, activities, achievements].map(list => list.map(item => item.id)), [["hope", "later", "trip", "stopped", "aim"], ["course", "walk"], ["won"]]);
});
