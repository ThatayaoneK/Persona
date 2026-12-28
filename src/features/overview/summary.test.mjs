import test from "node:test";
import assert from "node:assert/strict";
import { summarise } from "./summary.ts";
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
