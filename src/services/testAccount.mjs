import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const folder = new URL("../../supabase/migrations/", import.meta.url);

/** Runs the project's own Supabase migrations, or only the given `files`, on real Postgres, with the parts of Supabase Auth they rely on. */
export async function openTestAccounts(files = readdirSync(folder).sort()) {
  const pg = await PGlite.create();
  await pg.exec(`
    CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN;
    CREATE SCHEMA auth; GRANT USAGE ON SCHEMA auth TO anon, authenticated;
    CREATE TABLE auth.users (id uuid PRIMARY KEY, email text);
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    CREATE SCHEMA storage; GRANT USAGE ON SCHEMA storage TO authenticated;
    CREATE TABLE storage.buckets (id text PRIMARY KEY, name text, public boolean, file_size_limit bigint);
    CREATE TABLE storage.objects (bucket_id text REFERENCES storage.buckets, name text, audio bytea, PRIMARY KEY (bucket_id, name));
    ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY; GRANT ALL ON storage.objects TO authenticated;
    CREATE FUNCTION storage.foldername(name text) RETURNS text[] LANGUAGE sql IMMUTABLE AS $$ SELECT (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated;`);
  for (const file of files) await pg.exec(readFileSync(new URL(file, folder), "utf8"));
  /** Runs one statement the way the Data API does: as the caller's role, with the caller's verified id. */
  const as = (userId, sql, params = []) => pg.transaction(async tx => {
    await tx.query("SELECT set_config('request.jwt.claim.sub', $1, true)", [userId ?? ""]);
    await tx.exec(`SET LOCAL ROLE ${userId ? "authenticated" : "anon"}`);
    return (await tx.query(sql, params)).rows;
  });
  return {
    pg, as,
    /** Runs a migration that was left out at first. */
    migrate: async file => { await pg.exec(readFileSync(new URL(file, folder), "utf8")); },
    addUser: id => pg.query("INSERT INTO auth.users (id) VALUES ($1)", [id]),
    transport: userId => ({
      pull: async since => (await as(userId, "SELECT public.pull_changes($1) AS answer", [since]))[0].answer,
      push: async changes => (await as(userId, "SELECT public.push_changes($1) AS answer", [JSON.stringify(changes)]))[0].answer,
      voice: {
        list: async () => (await as(userId, "SELECT * FROM public.voice_notes")).map(row => ({ id: row.id, name: row.name, entryId: row.entry_id, recordedAt: row.recorded_at.toISOString(), durationMs: row.duration_ms, mimeType: row.mime_type, deleted: row.deleted })),
        upload: async note => {
          await as(userId, "INSERT INTO storage.objects VALUES ('voice-notes', $1, $2) ON CONFLICT DO NOTHING", [`${userId}/${note.id}`, note.audio]);
          await as(userId, "INSERT INTO public.voice_notes (id, entry_id, recorded_at, duration_ms, mime_type, name) VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT DO NOTHING", [note.id, note.entryId, note.recordedAt, note.durationMs, note.mimeType, note.name]);
          return true;
        },
        download: async id => (await as(userId, "SELECT audio FROM storage.objects WHERE name = $1", [`${userId}/${id}`]))[0]?.audio ?? null,
        remove: async ids => {
          await as(userId, "UPDATE public.voice_notes SET deleted = true WHERE id = ANY($1)", [ids]);
          await as(userId, "DELETE FROM storage.objects WHERE name = ANY($1)", [ids.map(id => `${userId}/${id}`)]);
        },
      },
    }),
  };
}
