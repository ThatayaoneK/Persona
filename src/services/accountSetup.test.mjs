import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { openTestAccounts } from "./testAccount.mjs";

const file = name => new URL(`../../supabase/${name}`, import.meta.url);
/** After adding a migration, delete expected.txt and run this once to write the new one. Then compare it with the live project. */
test("the migrations make exactly the account that expected.txt describes", async () => {
  const { pg } = await openTestAccounts();
  const { rows: [{ mark, found }] } = await pg.query(readFileSync(file("verify.sql"), "utf8"));
  await pg.close();
  if (!existsSync(file("expected.txt"))) writeFileSync(file("expected.txt"), `${mark}\n${found}\n`);
  assert.equal(`${mark}\n${found}\n`, readFileSync(file("expected.txt"), "utf8"));
});
