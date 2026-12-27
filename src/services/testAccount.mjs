import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const folder = new URL("../../supabase/migrations/", import.meta.url);

/** Runs the project's own Supabase migrations on real Postgres, with the parts of Supabase Auth they rely on. */
export async function openTestAccounts() {
  const pg = await PGlite.create();
  await pg.exec(`
    CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN;
    CREATE SCHEMA auth; GRANT USAGE ON SCHEMA auth TO anon, authenticated;
    CREATE TABLE auth.users (id uuid PRIMARY KEY, email text);
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated;`);
  for (const file of readdirSync(folder).sort()) await pg.exec(readFileSync(new URL(file, folder), "utf8"));
  /** Runs one statement the way the Data API does: as the caller's role, with the caller's verified id. */
  const as = (userId, sql, params = []) => pg.transaction(async tx => {
    await tx.query("SELECT set_config('request.jwt.claim.sub', $1, true)", [userId ?? ""]);
    await tx.exec(`SET LOCAL ROLE ${userId ? "authenticated" : "anon"}`);
    return (await tx.query(sql, params)).rows;
  });
  return {
    pg, as,
    addUser: id => pg.query("INSERT INTO auth.users (id) VALUES ($1)", [id]),
    transport: userId => ({
      pull: async since => (await as(userId, "SELECT public.pull_changes($1) AS answer", [since]))[0].answer,
      push: async changes => (await as(userId, "SELECT public.push_changes($1) AS answer", [JSON.stringify(changes)]))[0].answer,
    }),
  };
}
