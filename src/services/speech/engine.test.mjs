import test from "node:test";
import assert from "node:assert/strict";
import { NoSpeechError, StoppedError, chooseEngine, tidyTranscript, transcribe } from "./engine.ts";

const job = { audio: new Uint8Array([1]), mimeType: "audio/wav", durationMs: 1000, names: [] };
const on = { text: () => {}, progress: () => {} };
const engine = (id, answer, over = {}) => ({ id, name: id, place: "device", check: async () => ({ state: "ready" }), asked: 0, async transcribe() { this.asked++; if (answer instanceof Error) throw answer; return answer; }, ...over });
const signal = () => new AbortController().signal;

test("only offers what runs on the device, and says why the rest cannot", async () => {
  const cloud = engine("cloud", "", { place: "cloud", check: async () => { throw new Error("must not be asked"); } });
  const choice = await chooseEngine([engine("system", "", { check: async () => ({ state: "unavailable", why: "Not here." }) }), engine("whisper", "", { check: async () => ({ state: "download", bytes: 5 }) }), engine("browser", "", { check: async () => { throw new Error("broken"); } }), cloud]);
  assert.deepEqual(choice.ready, []); assert.deepEqual(choice.offers.map(item => [item.engine.id, item.bytes]), [["whisper", 5]]);
  assert.deepEqual(choice.reasons, ["Not here.", "browser did not answer."]);
});
test("moves on to the next engine on the device when one fails, and never to the cloud", async () => {
  const cloud = engine("cloud", "from the cloud", { place: "cloud" });
  const answer = await transcribe([engine("system", new Error("busy")), engine("whisper", " Hello there. ")], job, on, signal());
  assert.equal(answer.text, "Hello there."); assert.equal(answer.engine.id, "whisper");
  await assert.rejects(transcribe([engine("system", new Error("busy")), cloud], job, on, signal()), /busy/);
  await assert.rejects(transcribe([cloud], job, on, signal())); assert.equal(cloud.asked, 0);
});
test("silence is reported as silence, and stopping stops", async () => {
  await assert.rejects(transcribe([engine("whisper", "[BLANK_AUDIO]")], job, on, signal()), NoSpeechError);
  const control = new AbortController();
  const later = engine("whisper", "never"); const slow = engine("system", "", { transcribe: async () => { control.abort(); throw new Error("cancelled"); } });
  await assert.rejects(transcribe([slow, later], job, on, control.signal), StoppedError); assert.equal(later.asked, 0);
});
test("takes out what was not said", () => {
  assert.equal(tidyTranscript("[BLANK_AUDIO] I went home (soft music) today. ♪"), "I went home today.");
  assert.equal(tidyTranscript("Thank you. Thank you. Thank you. Thank you."), "Thank you. Thank you.");
  assert.equal(tidyTranscript("I met Neo (my cousin)."), "I met Neo (my cousin)."); assert.equal(tidyTranscript(" . "), "");
});
