import test from "node:test";
import assert from "node:assert/strict";
import { describeChanges, isAutomatic } from "./changes.ts";
import { documentedOn, happenedOn } from "./days.ts";

const make = over => ({ id: "x", title: "", note: "", area: "Personal", kind: "Activity", status: "Completed", progress: 100, date: "2026-03-04", updatedAt: "", history: [], startDate: "", targetDate: "", completedDate: "2026-03-04", plannedMonths: [], project: "", client: "", links: [], related: [], extra: {}, ...over });
test("an entry has one day, and none until it has happened", () => {
  assert.equal(happenedOn(make({ completedDate: "2026-04-01" })), "2026-04-01");
  assert.equal(happenedOn(make({ completedDate: "" })), "2026-03-04");
  assert.equal(happenedOn(make({ status: "Planned", completedDate: "" })), null);
  assert.equal(happenedOn(make({ kind: "Reflection", status: "Planned", completedDate: "" })), "2026-03-04");
  assert.equal(documentedOn(make({ history: [{ date: "2026-05-01" }, { date: "2026-04-01" }] })), "2026-04-01");
});
test("the history says when the day of finishing was corrected, and stays quiet when it only followed", () => {
  const corrected = describeChanges(make(), make({ completedDate: "2026-03-09" }));
  assert.equal(corrected, "Completed on: 2026-03-04 → 2026-03-09");
  assert.equal(isAutomatic(corrected), true);
  assert.equal(describeChanges(make(), make({ date: "2026-02-01", completedDate: "2026-02-01" })), "Date: 2026-03-04 → 2026-02-01");
  assert.equal(describeChanges(make({ completedDate: "" }), make()), "");
});
