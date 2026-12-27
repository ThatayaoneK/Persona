-- Persona archive: private records, readable and writable only by their owner.
-- Phones and browsers keep their own copy and exchange changes through push_changes and pull_changes.

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

-- One row per account. `revision` counts every accepted change, so a device can ask for what it has not seen.
create table public.sync_heads (
  owner_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  revision bigint not null default 0
);

create table public.entries (
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null check (length(id) between 1 and 200),
  title text not null check (length(title) <= 1000),
  note text not null default '' check (length(note) <= 200000),
  area text not null check (area in ('Personal', 'Work')),
  kind text not null check (kind in ('Interest', 'Intention', 'Commitment', 'Activity', 'Achievement', 'Reflection', 'Learning')),
  status text not null check (status in ('Planned', 'In progress', 'Completed', 'Paused', 'Abandoned')),
  progress smallint not null default 0 check (progress between 0 and 100),
  date date not null,
  start_date date,
  target_date date,
  completed_date date,
  updated_at timestamptz not null,
  -- A deleted entry leaves an empty marker, so other devices learn about it.
  deleted boolean not null default false,
  version bigint not null,
  change_id text not null check (length(change_id) between 1 and 100),
  primary key (owner_id, id)
);
create index entries_version on public.entries (owner_id, version);

-- Append-only history. `position` keeps the order in which updates were written.
create table public.activity_updates (
  owner_id uuid not null default auth.uid(),
  id text not null check (length(id) between 1 and 200),
  entry_id text not null,
  date date not null,
  text text not null check (length(text) <= 20000),
  position bigint generated always as identity,
  primary key (owner_id, id),
  foreign key (owner_id, entry_id) references public.entries (owner_id, id) on delete cascade
);
create index activity_updates_entry on public.activity_updates (owner_id, entry_id, position);

create table public.month_plans (
  owner_id uuid not null default auth.uid(),
  entry_id text not null,
  month text not null check (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  primary key (owner_id, entry_id, month),
  foreign key (owner_id, entry_id) references public.entries (owner_id, id) on delete cascade
);

create table public.monthly_reflections (
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  month text not null check (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  note text not null check (length(note) <= 200000),
  updated_at timestamptz not null,
  version bigint not null,
  change_id text not null check (length(change_id) between 1 and 100),
  primary key (owner_id, month)
);
create index monthly_reflections_version on public.monthly_reflections (owner_id, version);

alter table public.sync_heads enable row level security;
alter table public.entries enable row level security;
alter table public.activity_updates enable row level security;
alter table public.month_plans enable row level security;
alter table public.monthly_reflections enable row level security;

create policy "Owners only" on public.sync_heads for all to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "Owners only" on public.entries for all to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "Owners only" on public.activity_updates for all to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "Owners only" on public.month_plans for all to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "Owners only" on public.monthly_reflections for all to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

-- Explicit grants, whatever the project's defaults are. History has no update right, and entries are never hard-deleted by a device.
revoke all on public.sync_heads, public.entries, public.activity_updates, public.month_plans, public.monthly_reflections from public, anon, authenticated;
grant select, insert, update on public.sync_heads, public.entries, public.monthly_reflections to authenticated;
grant select, insert, delete on public.activity_updates, public.month_plans to authenticated;

create function private.iso(value timestamptz) returns text language sql stable set search_path = '' as $$
  select to_char(value at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
$$;

-- The shapes a device sends and receives. Empty dates travel as empty text, as the app stores them.
create function private.entry_change(e public.entries) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'type', 'entry', 'id', e.id, 'version', e.version, 'changeId', e.change_id, 'deleted', e.deleted,
    'title', e.title, 'note', e.note, 'area', e.area, 'kind', e.kind, 'status', e.status, 'progress', e.progress,
    'date', to_char(e.date, 'YYYY-MM-DD'), 'startDate', coalesce(to_char(e.start_date, 'YYYY-MM-DD'), ''),
    'targetDate', coalesce(to_char(e.target_date, 'YYYY-MM-DD'), ''), 'completedDate', coalesce(to_char(e.completed_date, 'YYYY-MM-DD'), ''),
    'updatedAt', private.iso(e.updated_at),
    'history', coalesce((select jsonb_agg(jsonb_build_object('id', u.id, 'date', to_char(u.date, 'YYYY-MM-DD'), 'text', u.text) order by u.position)
      from public.activity_updates u where u.owner_id = e.owner_id and u.entry_id = e.id), '[]'::jsonb),
    'plannedMonths', coalesce((select jsonb_agg(m.month order by m.month)
      from public.month_plans m where m.owner_id = e.owner_id and m.entry_id = e.id), '[]'::jsonb))
$$;
create function private.reflection_change(r public.monthly_reflections) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('type', 'reflection', 'id', r.month, 'version', r.version, 'changeId', r.change_id, 'deleted', false,
    'note', r.note, 'updatedAt', private.iso(r.updated_at))
$$;

-- Accepts one change if it was made on top of the newest version. Otherwise it returns that version and stores nothing.
create function private.apply_change(change jsonb, me uuid, next_version bigint) returns jsonb language plpgsql set search_path = '' as $$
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
      date = excluded.date, start_date = null, target_date = null, completed_date = null, updated_at = excluded.updated_at,
      deleted = true, version = excluded.version, change_id = excluded.change_id;
    return jsonb_build_object('id', record_id, 'status', 'applied', 'version', next_version);
  end if;

  insert into public.entries as e (owner_id, id, title, note, area, kind, status, progress, date, start_date, target_date, completed_date, updated_at, deleted, version, change_id)
  values (me, record_id, change ->> 'title', change ->> 'note', change ->> 'area', change ->> 'kind', change ->> 'status', (change ->> 'progress')::smallint,
    (change ->> 'date')::date, nullif(change ->> 'startDate', '')::date, nullif(change ->> 'targetDate', '')::date, nullif(change ->> 'completedDate', '')::date,
    (change ->> 'updatedAt')::timestamptz, false, next_version, change ->> 'changeId')
  on conflict (owner_id, id) do update set title = excluded.title, note = excluded.note, area = excluded.area, kind = excluded.kind, status = excluded.status,
    progress = excluded.progress, date = excluded.date, start_date = excluded.start_date, target_date = excluded.target_date, completed_date = excluded.completed_date,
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

-- Takes up to 100 changes. Each one is applied, reported as a conflict, or rejected, on its own.
create function public.push_changes(changes jsonb) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  head bigint;
  change jsonb;
  result jsonb;
  results jsonb := '[]'::jsonb;
begin
  if me is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if jsonb_typeof(changes) is distinct from 'array' or jsonb_array_length(changes) > 100 then
    raise exception 'Send a list of up to 100 changes' using errcode = '22023';
  end if;
  insert into public.sync_heads (owner_id) values (me) on conflict do nothing;
  -- Holding this row makes an account's devices take turns, so versions are handed out in the order they become visible.
  select revision into head from public.sync_heads where owner_id = me for update;
  for change in select c.value from jsonb_array_elements(changes) with ordinality as c (value, place) order by c.place loop
    begin
      result := private.apply_change(change, me, head + 1);
      if (result ->> 'version')::bigint = head + 1 then head := head + 1; end if;
    exception when data_exception or integrity_constraint_violation then
      result := jsonb_build_object('id', change ->> 'id', 'status', 'rejected', 'reason', sqlerrm);
    end;
    results := results || jsonb_build_array(result || jsonb_build_object('type', change ->> 'type'));
  end loop;
  update public.sync_heads set revision = head where owner_id = me;
  return results;
end $$;

-- What changed after `since`, oldest first, up to 100 records at a time.
create function public.pull_changes(since bigint) returns jsonb language sql stable security invoker set search_path = '' as $$
  with page as (
    select version, id, is_entry from (
      select e.version, e.id, true as is_entry from public.entries e where e.owner_id = (select auth.uid()) and e.version > since
      union all
      select r.version, r.month, false from public.monthly_reflections r where r.owner_id = (select auth.uid()) and r.version > since
    ) as found order by version limit 100
  )
  select jsonb_build_object('more', count(*) = 100, 'changes', coalesce(jsonb_agg(
    case when page.is_entry
      then (select private.entry_change(e) from public.entries e where e.owner_id = (select auth.uid()) and e.id = page.id)
      else (select private.reflection_change(r) from public.monthly_reflections r where r.owner_id = (select auth.uid()) and r.month = page.id)
    end order by page.version), '[]'::jsonb))
  from page
$$;

-- Removes the signed-in person's account. Every record above goes with it.
create function public.delete_account() returns void language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  delete from auth.users where id = (select auth.uid());
end $$;

revoke execute on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated;
revoke execute on function public.push_changes(jsonb), public.pull_changes(bigint), public.delete_account() from public, anon;
grant execute on function public.push_changes(jsonb), public.pull_changes(bigint), public.delete_account() to authenticated;
