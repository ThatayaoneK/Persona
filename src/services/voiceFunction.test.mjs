import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { anthropicSuggester, googleTranscriber, openaiSuggester, openaiTranscriber, schema } from "../../supabase/functions/voice/providers.ts";
import { handle } from "../../supabase/functions/voice/service.ts";
import { checkSuggestions } from "../features/voice/suggestions.ts";

const user = "00000000-0000-4000-8000-000000000001", other = "00000000-0000-4000-8000-000000000002";
const uuid = n => `10000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const settings = { allowed: [user], monthlyLimit: 1, perMinute: 3, perDay: 40 };
const words = { transcript: "I finished the Acme site", today: "2026-12-29", projects: ["Acme site"], clients: [], skills: [] };
function setUp(changes = {}) {
  const sent = [], settled = [];
  const parts = {
    settings, userOf: async token => token || null,
    ledger: { reserve: async entry => { sent.push(entry); return "ok"; }, settle: async (...item) => { settled.push(item); }, spent: async () => 0.25 },
    suggester: { provider: "Pretend", most: () => 0.01, suggest: async () => ({ suggestions: { title: "Finished the Acme site" }, cost: 0.002 }) },
    transcriber: { provider: "Pretend", perMinute: 0.01, mostMs: 120_000, takes: type => type === "audio/wav", transcribe: async () => ({ text: "Hello" }) },
    ...changes,
  };
  const ask = async (action, body, { as = user, id = uuid(1), ...headers } = {}) => {
    const response = await handle(new Request("https://x", { method: "POST", body, headers: { authorization: `Bearer ${as}`, "x-persona-action": action, "x-persona-request": id, ...headers } }), parts);
    return [response.status, await response.json()];
  };
  return { ask, sent, settled };
}

test("online help is off until someone is allowed and a limit is set", async () => {
  const off = { suggestions: null, transcription: null, spent: 0, limit: 0 };
  assert.deepEqual(await setUp().ask("status", "{}", { as: other }), [200, off]);
  assert.deepEqual(await setUp({ settings: { ...settings, monthlyLimit: 0 } }).ask("status", "{}"), [200, off]);
  assert.deepEqual(await setUp({ settings: { ...settings, monthlyLimit: 0 } }).ask("suggest", JSON.stringify(words)), [404, { error: "off" }]);
  assert.deepEqual(await setUp({ suggester: undefined }).ask("suggest", JSON.stringify(words)), [404, { error: "off" }]);
  assert.equal((await setUp({ userOf: async () => null }).ask("suggest", JSON.stringify(words)))[0], 401);
  const [, on] = await setUp().ask("status", "{}");
  assert.deepEqual([on.suggestions.provider, on.transcription.price, on.spent, on.limit], ["Pretend", 0.01, 0.25, 1]);
});
test("a request is reserved at its highest price, asked once and settled", async () => {
  const { ask, sent, settled } = setUp();
  assert.deepEqual(await ask("suggest", JSON.stringify(words)), [200, { suggestions: { title: "Finished the Acme site" } }]);
  assert.deepEqual([sent[0].cost, settled], [0.01, [[uuid(1), 0.002]]]);
  assert.deepEqual(await ask("transcribe", new Uint8Array(100), { "x-persona-type": "audio/wav", "x-persona-ms": "61000" }), [200, { text: "Hello" }]);
  assert.equal(sent[1].cost, 0.02);
});
test("what is malformed or too large never reaches a provider", async () => {
  const { ask, sent } = setUp();
  const wav = { "x-persona-type": "audio/wav", "x-persona-ms": "1000" };
  for (const [action, body, headers, status] of [
    ["suggest", "no json", {}, 400], ["suggest", JSON.stringify({ ...words, today: "soon" }), {}, 400], ["suggest", JSON.stringify({ ...words, transcript: "a".repeat(12_001) }), {}, 413], ["suggest", JSON.stringify(words), { id: "1" }, 400],
    ["transcribe", "sound", { ...wav, "x-persona-type": "text/html" }, 400], ["transcribe", "sound", { ...wav, "x-persona-ms": "999999" }, 413], ["transcribe", new Uint8Array(3_000_000), wav, 413], ["transcribe", "", wav, 400], ["other", "{}", {}, 400],
  ]) assert.equal((await ask(action, body, headers))[0], status, `${action} ${status}`);
  assert.equal(sent.length, 0);
});
test("a provider that fails is not asked again, and its cost stays counted", async () => {
  let tries = 0;
  const { ask, settled } = setUp({ suggester: { provider: "Pretend", most: () => 0.01, suggest: async () => { tries++; throw new Error("down"); } } });
  assert.deepEqual(await ask("suggest", JSON.stringify(words)), [502, { error: "provider" }]);
  assert.deepEqual([tries, settled], [1, []]);
});
test("the limits hold in the database, and the app cannot reach them", async () => {
  const db = new PGlite();
  await db.exec("create role anon; create role authenticated; create role service_role bypassrls; create schema auth; create table auth.users (id uuid primary key);");
  await db.query("insert into auth.users values ($1), ($2)", [user, other]);
  const sql = readFileSync(new URL("../../supabase/optional/voice_usage.sql", import.meta.url), "utf8");
  await db.exec(sql); await db.exec(sql);
  await db.exec("set role service_role");
  const reserve = async (n, cost, who = user, month = 1) => (await db.query("select public.reserve_voice_use($1, $2, 'suggest', 'P', $3, $4, 3, 40) as answer", [who, uuid(n), cost, month])).rows[0].answer;
  assert.equal(await reserve(1, 0.6), "ok");
  assert.equal(await reserve(1, 0.6), "repeat");
  assert.equal(await reserve(2, 0.6), "limit");
  await db.query("select public.settle_voice_use($1, 0.1)", [uuid(1)]);
  await db.query("select public.settle_voice_use($1, 0)", [uuid(1)]);
  assert.equal(Number((await db.query("select public.voice_spent() as spent")).rows[0].spent), 0.1);
  assert.deepEqual([await reserve(2, 0.1), await reserve(3, 0.1), await reserve(4, 0.1), await reserve(5, 0.1, other)], ["ok", "ok", "busy", "ok"]);
  await db.exec("set role authenticated");
  await assert.rejects(db.query("select * from public.voice_usage"), /permission denied/);
  await assert.rejects(reserve(6, 0.1), /permission denied/);
  await db.exec("reset role"); await db.query("delete from auth.users where id = $1", [user]); await db.exec("set role service_role");
  assert.equal(Number((await db.query("select public.voice_spent() as spent")).rows[0].spent), 0.4);
  await db.close();
});

const reply = body => { const calls = []; return { calls, fetch: async (url, init) => { calls.push({ url, init }); return Response.json(body); } }; };
test("each provider is asked in its own form and answers in Persona's", async () => {
  const fields = { title: "Finished the Acme site", note: null, kind: "Achievement", area: null, status: "Completed", date: null, startDate: null, targetDate: null, project: "Acme site", client: null, skills: [] };
  let asked;
  const claude = anthropicSuggester({ messages: { create: async (body, options) => { asked = { body, options }; return { stop_reason: "end_turn", content: [{ type: "thinking" }, { type: "text", text: JSON.stringify(fields) }], usage: { input_tokens: 1000, output_tokens: 200 } }; } } });
  const answer = await claude.suggest(words);
  assert.deepEqual(checkSuggestions(answer.suggestions, words.transcript).fields, { title: "Finished the Acme site", kind: "Achievement", status: "Completed", project: "Acme site" });
  assert.ok(answer.cost < claude.most(words.transcript.length));
  assert.deepEqual([asked.options.maxRetries, asked.body.output_config.format.schema], [0, schema]);
  await assert.rejects(anthropicSuggester({ messages: { create: async () => ({ stop_reason: "refusal", content: [], usage: {} }) } }).suggest(words));

  const chat = reply({ choices: [{ finish_reason: "stop", message: { content: JSON.stringify(fields) } }], usage: { prompt_tokens: 1000, completion_tokens: 200 } });
  assert.deepEqual((await openaiSuggester("k", chat.fetch).suggest(words)).suggestions, fields);
  const sound = new Uint8Array([1, 2, 3]);
  const heard = reply({ text: "Hello" });
  assert.deepEqual(await openaiTranscriber("k", heard.fetch).transcribe(sound, "audio/wav"), { text: "Hello" });
  assert.equal(heard.calls[0].init.body.get("file").name, "recording.wav");
  const google = reply({ results: [{ alternatives: [{ transcript: "Hello" }] }, { alternatives: [{ transcript: " there" }] }] });
  assert.deepEqual(await googleTranscriber("k", google.fetch).transcribe(sound, "audio/webm"), { text: "Hello there" });
  assert.equal(JSON.parse(google.calls[0].init.body).audio.content, "AQID");
  assert.equal(google.calls[0].url.includes("k="), false);
  await assert.rejects(openaiTranscriber("k", async () => new Response("no", { status: 500 })).transcribe(sound, "audio/wav"), /500/);
});
