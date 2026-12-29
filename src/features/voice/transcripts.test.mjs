import assert from "node:assert/strict";
import test from "node:test";
import { maxKeptTranscript } from "./suggestions.ts";
import { withTranscript } from "./transcripts.ts";

test("keeps what was said beside an entry, once", () => {
  assert.deepEqual(withTranscript({ note: "", extra: { milestone: true } }, ["I ran. ", ""]), { milestone: true, transcript: "I ran." });
  assert.deepEqual(withTranscript({ note: "Today I  ran far.", extra: {} }, ["i ran far."]), {});
  assert.equal(withTranscript({ note: "", extra: { transcript: "First." } }, ["Second.", "first."]).transcript, "First.\n\nSecond.");
});
test("a very long transcript is cut and says so", () => {
  const { transcript } = withTranscript({ note: "", extra: {} }, ["word ".repeat(5000)]);
  assert.equal(transcript.length, maxKeptTranscript);
  assert.ok(transcript.endsWith("…"));
});
