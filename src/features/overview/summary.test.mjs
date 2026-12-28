import test from "node:test";
import assert from "node:assert/strict";
import { lastAdded, passedPlans, summarise } from "./summary.ts";
const make = (id, over) => ({ id, kind: "Activity", status: "Planned", date: "2026-03-01", updatedAt: "2026-03-01", targetDate: "", ...over });
test("overview picks current, upcoming and remembered entries", () => {
  const result = summarise([
    make("old", { status: "In progress", updatedAt: "2026-01-01" }), make("new", { status: "In progress", targetDate: "2026-05-01" }), make("soon", { targetDate: "2026-03-10" }),
    make("today", { targetDate: "2026-03-04" }), make("past", { targetDate: "2026-03-03" }), make("done", { targetDate: "2026-03-09", status: "Completed" }),
    make("win", { kind: "Achievement", status: "Completed" }), make("hope", { kind: "Achievement" }), make("thought", { kind: "Reflection" }),
  ], "2026-03-04");
  const ids = list => list.map(item => item.id);
  assert.deepEqual([ids(result.current), ids(result.upcoming), ids(result.remembered)], [["new", "old"], ["today", "soon", "new"], ["win", "thought"]]);
  const win = make("win", { kind: "Achievement", status: "Completed" });
  assert.deepEqual(ids(summarise([win, make("thought", { kind: "Reflection" })], "2026-03-04", [win]).remembered), ["thought"]);
});
test("an old memory written down today comes first in what was added last", () => {
  const added = (id, date, on, updatedAt = `${on}T08:00:00Z`) => make(id, { date, updatedAt, history: [{ id: "2", date: "2026-09-09", text: "" }, { id: "1", date: on, text: "" }] });
  assert.deepEqual(lastAdded([added("trip", "2027-02-14", "2026-03-01"), added("lunch", "2026-03-03", "2026-03-03"), added("memory", "1999-04-10", "2026-03-04"), added("later", "2026-03-04", "2026-03-04", "2026-03-04T09:00:00Z")], 3).map(entry => entry.id), ["later", "memory", "lunch"]);
});
test("a plan whose day passed is asked about until it is kept, finished or let go", () => {
  const list = [make("a", { targetDate: "2026-03-01" }), make("b", { targetDate: "2026-03-03", status: "In progress" }), make("today", { targetDate: "2026-03-04" }), make("gone", { targetDate: "2026-03-02", status: "Abandoned" }), make("none", {})];
  const ids = kept => passedPlans(list, "2026-03-04", kept).map(entry => entry.id);
  assert.deepEqual([ids([]), ids(["b 2026-03-03"]), ids(["b 2026-02-01"])], [["b", "a"], ["a"], ["b", "a"]]);
});
