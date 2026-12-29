import test from "node:test";
import assert from "node:assert/strict";
import { timeLabel } from "../../lib/dates.ts";
import { defaultReminders, dueReminders, isQuiet } from "./reminders.ts";

const on = over => ({ ...defaultReminders, ...over });
const keys = (settings, now, entries = [], dismissed = []) => dueReminders(on(settings), new Date(now), entries, dismissed).map(item => item.key);
const goal = over => ({ id: "g", title: "Goal", status: "In progress", date: "2026-01-01", targetDate: "2026-03-10", history: [], ...over });

test("nothing is due until a reminder is turned on", () => assert.deepEqual(keys({}, "2026-03-01T19:00"), []));
test("monthly reminders open at the preferred time and close by themselves", () => {
  assert.deepEqual(keys({ planning: true }, "2026-03-01T17:59"), []);
  assert.deepEqual(keys({ planning: true }, "2026-03-01T18:00"), ["planning-2026-03"]);
  assert.deepEqual(keys({ planning: true }, "2026-03-03T07:00"), ["planning-2026-03"]);
  assert.deepEqual(keys({ planning: true }, "2026-03-08T19:00"), []);
  assert.deepEqual(keys({ monthEnd: true }, "2026-02-26T18:30"), ["monthEnd-2026-02"]);
  assert.deepEqual(keys({ monthEnd: true }, "2026-03-28T18:30"), []);
  assert.deepEqual(keys({ midMonth: true }, "2026-03-16T09:00"), ["midMonth-2026-03"]);
});
test("a dismissed reminder stays away until its next occasion", () => {
  assert.deepEqual(keys({ planning: true }, "2026-03-02T19:00", [], ["planning-2026-03"]), []);
  assert.deepEqual(keys({ planning: true }, "2026-04-02T19:00", [], ["planning-2026-03"]), ["planning-2026-04"]);
});
test("milestones are mentioned before their date, never after, and not once finished", () => {
  assert.equal(keys({ milestones: true }, "2026-03-07T18:00", [goal()]).length, 1);
  assert.equal(keys({ milestones: true }, "2026-03-06T18:00", [goal()]).length, 0);
  assert.equal(keys({ milestones: true }, "2026-03-11T18:00", [goal()]).length, 0);
  assert.equal(keys({ milestones: true }, "2026-03-09T18:00", [goal({ status: "Completed" }), goal({ status: "Paused" })]).length, 0);
});
test("check-ins follow the chosen rhythm and skip when something was captured", () => {
  // 2026-03-04 is a Wednesday.
  const weekly = { checkIn: true, checkInEvery: "week", weekday: 3 };
  assert.deepEqual(keys(weekly, "2026-03-04T18:00"), ["checkIn-2026-03-04"]);
  assert.deepEqual(keys(weekly, "2026-03-06T08:00"), ["checkIn-2026-03-04"]);
  assert.deepEqual(keys(weekly, "2026-03-03T19:00"), []);
  assert.deepEqual(keys({ checkIn: true, checkInEvery: "day" }, "2026-03-03T19:00"), ["checkIn-2026-03-03"]);
  assert.deepEqual(keys({ checkIn: true, checkInEvery: "day" }, "2026-03-03T19:00", [goal({ date: "2026-03-03" })]), []);
  // An old memory written down today is something captured today.
  assert.deepEqual(keys({ checkIn: true, checkInEvery: "day" }, "2026-03-03T19:00", [goal({ date: "1999-01-01", history: [{ date: "2026-03-03" }] })]), []);
});
test("quiet hours can cross midnight and hold everything back", () => {
  const quiet = on({ quiet: true });
  assert.deepEqual(["20:59", "21:00", "03:00", "07:59", "08:00"].map(time => isQuiet(quiet, new Date(`2026-03-04T${time}`))), [false, true, true, true, false]);
  assert.deepEqual(keys({ planning: true, quiet: true }, "2026-03-01T22:00"), []);
});
test("times read naturally", () => assert.deepEqual([0, 720, 1110].map(timeLabel), ["12:00 AM", "12:00 PM", "6:30 PM"]));
