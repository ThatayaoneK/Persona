-- Describes everything the migrations make, one line for each part. It only reads, and it never looks at anyone's records.
-- src/services/accountSetup.test.mjs keeps the expected answer in expected.txt. Run this on the live project before and after adding a migration.
-- `mark` is one short value for the whole answer. The first line of expected.txt holds the one to look for.
with parts as (
  select format('column %s.%s %s %s %s', c.table_name, c.column_name, c.udt_name, c.is_nullable, coalesce(c.column_default, '-')) as line
    from information_schema.columns c where c.table_schema = 'public'
  union all select format('rule %s %s', k.conrelid::regclass, pg_get_constraintdef(k.oid)) from pg_constraint k
    where k.connamespace = 'public'::regnamespace and k.contype in ('c', 'f', 'p', 'u')
  union all select format('index %s', i.indexdef) from pg_indexes i where i.schemaname = 'public'
  union all select format('row security %s %s', t.relname, t.relrowsecurity) from pg_class t where t.relnamespace = 'public'::regnamespace and t.relkind in ('r', 'v', 'm')
  union all select format('policy %s.%s %s %s %s using %s check %s', p.schemaname, p.tablename, p.policyname, p.cmd, p.roles, coalesce(p.qual, '-'), coalesce(p.with_check, '-'))
    from pg_policies p where p.schemaname = 'public' or (p.schemaname = 'storage' and p.tablename in ('objects', 'buckets'))
  union all select format('table right %s %s %s', g.grantee, g.table_name, g.privilege_type) from information_schema.role_table_grants g
    where g.table_schema = 'public' and g.grantee in ('PUBLIC', 'anon', 'authenticated')
  union all select format('column right %s %s.%s update', r.name, c.table_name, c.column_name) from information_schema.columns c, (values ('anon'), ('authenticated')) as r (name)
    where c.table_schema = 'public' and has_column_privilege(r.name, format('public.%I', c.table_name), c.column_name, 'update')
  union all select format('function %s.%s(%s) definer=%s settings=%s anon=%s signed-in=%s body=%s', f.pronamespace::regnamespace, f.proname, pg_get_function_identity_arguments(f.oid), f.prosecdef, f.proconfig,
      has_function_privilege('anon', f.oid, 'execute'), has_function_privilege('authenticated', f.oid, 'execute'), md5(btrim(regexp_replace(f.prosrc, '\s+', ' ', 'g'))))
    from pg_proc f where f.pronamespace in ('public'::regnamespace, 'private'::regnamespace)
  union all select format('schema right private anon=%s signed-in=%s', has_schema_privilege('anon', 'private', 'usage'), has_schema_privilege('authenticated', 'private', 'usage'))
  union all select format('bucket %s public=%s limit=%s', b.id, b.public, b.file_size_limit) from storage.buckets b
)
select md5(string_agg(line, E'\n' order by line collate "C")) as mark, string_agg(line, E'\n' order by line collate "C") as found from parts;
