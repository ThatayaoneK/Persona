import test from "node:test";
import assert from "node:assert/strict";
import { toBirthDate } from "./birthDate.ts";

test("a birth date is a real day in the past", () => {
  const read = (...parts) => toBirthDate(...parts, "2026-12-29");
  assert.equal(read("3", "4", "1998"), "1998-04-03");
  assert.equal(read("29", "02", "2000"), "2000-02-29");
  assert.deepEqual([read("31", "4", "1998"), read("29", "2", "2001"), read("30", "12", "2026"), read("1", "1", "98"), read("1", "13", "1998"), read("1", "1", "1899"), read("", "", "")], Array(7).fill(""));
});
