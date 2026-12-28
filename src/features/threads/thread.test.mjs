import test from "node:test";
import assert from "node:assert/strict";
import { inThread, stepsOf } from "./thread.ts";

const entry = (id, date, over = {}) => ({ id, title: id, date, updatedAt: date, history: [{ id: `${id}-0`, date, text: "Added as “Something I did” · Completed" }], extra: { threads: ["t"] }, ...over });
test("a thread holds its own entries in the order they happened", () => {
  const all = [entry("c", "2026-03-01"), entry("a", "2024-01-01"), entry("other", "2025-01-01", { extra: { threads: ["x"] } }), entry("none", "2025-01-01", { extra: {} })];
  assert.deepEqual(inThread(all, "t").map(item => item.id), ["a", "c"]);
});
test("a thread shows changes of direction and the person's own words, but not small edits", () => {
  const history = [
    { id: "4", date: "2026-05-01", text: "Status: Paused → Completed · Progress: 0% → 100%" }, { id: "3", date: "2026-03-01", text: "Found a teacher" },
    { id: "2", date: "2026-02-01", text: "Status: Planned → Paused" }, { id: "1", date: "2026-01-15", text: "Title: x → y" }, { id: "0", date: "2026-01-01", text: "Added" },
  ];
  const steps = stepsOf([entry("a", "2026-01-01", { history }), entry("b", "2026-04-01")]);
  assert.deepEqual(steps.map(step => [step.date, step.entry.id, step.text]), [["2026-01-01", "a", ""], ["2026-02-01", "a", "Paused"], ["2026-03-01", "a", "Found a teacher"], ["2026-04-01", "b", ""], ["2026-05-01", "a", "Completed"]]);
});
