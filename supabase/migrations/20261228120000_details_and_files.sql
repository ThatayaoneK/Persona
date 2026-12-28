-- Projects, clients, links and linked entries on every record, and photos and files next to voice notes.
-- Safe for what is already stored: it only adds columns with empty values and replaces three functions.

alter table public.entries
  add column project text not null default '' check (length(project) <= 200),
  add column client text not null default '' check (length(client) <= 200),
  add column links jsonb not null default '[]' check (jsonb_typeof(links) = 'array' and length(links::text) <= 50000),
  add column related jsonb not null default '[]' check (jsonb_typeof(related) = 'array' and length(related::text) <= 50000);

-- A photo or file is kept exactly like a recording, in the same private bucket. It has a name, and a recording does not.
alter table public.voice_notes add column name text not null default '' check (length(name) <= 300);

create or replace function private.entry_change(e public.entries) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'type', 'entry', 'id', e.id, 'version', e.version, 'changeId', e.change_id, 'deleted', e.deleted,
    'title', e.title, 'note', e.note, 'area', e.area, 'kind', e.kind, 'status', e.status, 'progress', e.progress,
    'date', to_char(e.date, 'YYYY-MM-DD'), 'startDate', coalesce(to_char(e.start_date, 'YYYY-MM-DD'), ''),
    'targetDate', coalesce(to_char(e.target_date, 'YYYY-MM-DD'), ''), 'completedDate', coalesce(to_char(e.completed_date, 'YYYY-MM-DD'), ''),
    'updatedAt', private.iso(e.updated_at), 'project', e.project, 'client', e.client, 'links', e.links, 'related', e.related,
    'history', coalesce((select jsonb_agg(jsonb_build_object('id', u.id, 'date', to_char(u.date, 'YYYY-MM-DD'), 'text', u.text) order by u.position)
      from public.activity_updates u where u.owner_id = e.owner_id and u.entry_id = e.id), '[]'::jsonb),
    'plannedMonths', coalesce((select jsonb_agg(m.month order by m.month)
      from public.month_plans m where m.owner_id = e.owner_id and m.entry_id = e.id), '[]'::jsonb))
$$;

create or replace function private.apply_change(change jsonb, me uuid, next_version bigint) returns jsonb language plpgsql set search_path = '' as $$
declare
  record_id text := change ->> 'id';
  base bigint := coalesce((change ->> 'baseVersion')::bigint, -1);
  gone boolean := coalesce((change ->> 'deleted')::boolean, false);
  entry public.entries;
  reflection public.monthly_reflections;
begin
  if change ->> 'type' = 'reflection' then
    select * into reflection from public.monthly_reflections r where r.owner_id = me and r.month = record_id;
    if reflection.change_id = change ->> 'changeId' then
      return jsonb_build_object('id', record_id, 'status', 'applied', 'version', reflection.version);
    elsif reflection.version <> base then
      return jsonb_build_object('id', record_id, 'status', 'conflict', 'current', private.reflection_change(reflection));
    end if;
    insert into public.monthly_reflections as r (owner_id, month, note, updated_at, version, change_id)
    values (me, record_id, change ->> 'note', (change ->> 'updatedAt')::timestamptz, next_version, change ->> 'changeId')
    on conflict (owner_id, month) do update set note = excluded.note, updated_at = excluded.updated_at, version = excluded.version, change_id = excluded.change_id;
    return jsonb_build_object('id', record_id, 'status', 'applied', 'version', next_version);
  elsif change ->> 'type' is distinct from 'entry' then
    raise exception 'Unknown record type' using errcode = '22023';
  end if;

  select * into entry from public.entries e where e.owner_id = me and e.id = record_id;
  if entry.change_id = change ->> 'changeId' or (entry.deleted and gone) then
    return jsonb_build_object('id', record_id, 'status', 'applied', 'version', entry.version);
  elsif entry.version <> base then
    return jsonb_build_object('id', record_id, 'status', 'conflict', 'current', private.entry_change(entry));
  elsif gone then
    -- Nothing personal is kept in the marker.
    delete from public.activity_updates u where u.owner_id = me and u.entry_id = record_id;
    delete from public.month_plans m where m.owner_id = me and m.entry_id = record_id;
    insert into public.entries as e (owner_id, id, title, area, kind, status, date, updated_at, deleted, version, change_id)
    values (me, record_id, '', 'Personal', 'Activity', 'Planned', date '1970-01-01', now(), true, next_version, change ->> 'changeId')
    on conflict (owner_id, id) do update set title = '', note = '', area = excluded.area, kind = excluded.kind, status = excluded.status, progress = 0,
      date = excluded.date, start_date = null, target_date = null, completed_date = null, project = '', client = '', links = '[]', related = '[]', updated_at = excluded.updated_at,
      deleted = true, version = excluded.version, change_id = excluded.change_id;
    return jsonb_build_object('id', record_id, 'status', 'applied', 'version', next_version);
  end if;

  insert into public.entries as e (owner_id, id, title, note, area, kind, status, progress, date, start_date, target_date, completed_date, project, client, links, related, updated_at, deleted, version, change_id)
  values (me, record_id, change ->> 'title', change ->> 'note', change ->> 'area', change ->> 'kind', change ->> 'status', (change ->> 'progress')::smallint,
    (change ->> 'date')::date, nullif(change ->> 'startDate', '')::date, nullif(change ->> 'targetDate', '')::date, nullif(change ->> 'completedDate', '')::date,
    -- An older app does not send these, so what is already here stays.
    coalesce(change ->> 'project', entry.project, ''), coalesce(change ->> 'client', entry.client, ''), coalesce(change -> 'links', entry.links, '[]'), coalesce(change -> 'related', entry.related, '[]'),
    (change ->> 'updatedAt')::timestamptz, false, next_version, change ->> 'changeId')
  on conflict (owner_id, id) do update set title = excluded.title, note = excluded.note, area = excluded.area, kind = excluded.kind, status = excluded.status,
    progress = excluded.progress, date = excluded.date, start_date = excluded.start_date, target_date = excluded.target_date, completed_date = excluded.completed_date,
    project = excluded.project, client = excluded.client, links = excluded.links, related = excluded.related,
    updated_at = excluded.updated_at, deleted = false, version = excluded.version, change_id = excluded.change_id;
  insert into public.activity_updates (owner_id, id, entry_id, date, text)
    select me, h.value ->> 'id', record_id, (h.value ->> 'date')::date, h.value ->> 'text'
    from jsonb_array_elements(change -> 'history') with ordinality as h (value, place) order by h.place
    on conflict (owner_id, id) do nothing;
  insert into public.month_plans (owner_id, entry_id, month)
    select me, record_id, m.value from jsonb_array_elements_text(change -> 'plannedMonths') as m (value)
    on conflict do nothing;
  return jsonb_build_object('id', record_id, 'status', 'applied', 'version', next_version);
end $$;


-- `format` tells the app that this account understands the fields above.
create or replace function public.pull_changes(since bigint) returns jsonb language sql stable security invoker set search_path = '' as $$
  with page as (
    select version, id, is_entry from (
      select e.version, e.id, true as is_entry from public.entries e where e.owner_id = (select auth.uid()) and e.version > since
      union all
      select r.version, r.month, false from public.monthly_reflections r where r.owner_id = (select auth.uid()) and r.version > since
    ) as found order by version limit 100
  )
  select jsonb_build_object('format', 2, 'more', count(*) = 100, 'changes', coalesce(jsonb_agg(
    case when page.is_entry
      then (select private.entry_change(e) from public.entries e where e.owner_id = (select auth.uid()) and e.id = page.id)
      else (select private.reflection_change(r) from public.monthly_reflections r where r.owner_id = (select auth.uid()) and r.month = page.id)
    end order by page.version), '[]'::jsonb))
  from page
$$;
