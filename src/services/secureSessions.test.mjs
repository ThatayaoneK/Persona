import test from "node:test";
import assert from "node:assert/strict";
import { secureSessions } from "./secureSessions.ts";

const key = "sb-project-auth-token";
const long = JSON.stringify({ token: "x".repeat(2500), name: "Naïve 🌿 名前" });
/** Two stores in memory. `stopAt` makes that write in a row fail, as if the phone went off. */
function phone() {
  const safe = new Map(); const plain = new Map();
  const state = { writes: 0, stopAt: 0 };
  const write = work => async (...args) => { if (++state.writes === state.stopAt) throw new Error("stopped"); work(...args); };
  const secure = {
    get: async name => safe.get(name) ?? null, remove: write(name => { safe.delete(name); }),
    set: write((name, value) => { assert.match(name, /^[\w.-]+$/); assert.ok(new TextEncoder().encode(value).length <= 2048); safe.set(name, value); }),
  };
  const open = { getItem: async name => plain.get(name) ?? null, setItem: write((name, value) => { plain.set(name, value); }), removeItem: write(name => { plain.delete(name); }) };
  return { safe, plain, state, secure, open, store: () => secureSessions(secure, open) };
}

test("a sign-in is kept in secure storage only, and leaves nothing when removed", async () => {
  const { store, safe, plain } = phone();
  await store().setItem(key, long);
  assert.equal(await store().getItem(key), long);
  assert.deepEqual([...plain.values()], ["1"]);
  await store().setItem(key, "short");
  assert.equal(await store().getItem(key), "short");
  assert.equal(safe.size, 2);
  await store().removeItem(key);
  assert.equal(await store().getItem(key), null);
  assert.equal(safe.size + plain.size, 0);
});
test("a sign-in from an earlier version moves, and the person stays signed in", async () => {
  const { store, plain } = phone();
  plain.set(key, long);
  assert.equal(await store().getItem(key), long);
  assert.equal(plain.has(key), false);
  assert.equal(await store().getItem(key), long);
});
test("a phone that cannot keep secure values does not lose an earlier sign-in", async () => {
  const { secure, open, plain } = phone();
  plain.set(key, long);
  const store = secureSessions({ ...secure, set: async () => { throw new Error("no"); } }, open);
  assert.equal(await store.getItem(key), long);
  assert.equal(await store.getItem(key), long);
});
test("stopping at any moment leaves the old or the new sign-in, never a mix", async () => {
  for (let stopAt = 1; stopAt <= 20; stopAt++) {
    const { store, state } = phone();
    await store().setItem(key, long);
    state.writes = 0; state.stopAt = stopAt;
    await store().setItem(key, long.replaceAll("x", "y")).catch(() => undefined);
    state.stopAt = 0;
    assert.ok([long, long.replaceAll("x", "y")].includes(await store().getItem(key)), `stopped at ${stopAt}`);
  }
});
test("a sign-in left by an app that was removed is not used again", async () => {
  const { store, safe, plain } = phone();
  await store().setItem(key, long);
  plain.clear();
  assert.equal(await store().getItem(key), null);
  assert.equal(safe.size, 0);
});
test("two saves at once do not mix", async () => {
  const { store } = phone();
  const one = store();
  await Promise.all([one.setItem(key, long), one.setItem(key, "second")]);
  assert.equal(await one.getItem(key), "second");
});
