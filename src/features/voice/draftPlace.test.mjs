import assert from "node:assert/strict";
import test from "node:test";
import { draftPlace } from "./draftPlace.ts";

test("finds the form that a recording was made in", () => {
  assert.deepEqual(draftPlace("draft:::"), { id: "new" });
  assert.deepEqual(draftPlace("draft:Reflection:e1:"), { id: "new", kind: "Reflection", about: "e1" });
  assert.deepEqual(draftPlace("draft::::t1"), { id: "new", thread: "t1" });
  assert.deepEqual(draftPlace("draft:Intention::2026-02"), { id: "new", kind: "Intention", month: "2026-02" });
  assert.deepEqual(draftPlace("draft::::skill Public speaking: basics"), { id: "new", skill: "Public speaking: basics" });
  assert.deepEqual(draftPlace("draft::::t1:skill Welding"), { id: "new", thread: "t1", skill: "Welding" });
  assert.deepEqual(draftPlace("draft:abc-1"), { id: "abc-1" });
});
