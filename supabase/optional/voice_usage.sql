-- Not applied. Only needed when online help is switched on (supabase/functions/voice/README.md).
-- It adds one table and three functions, and changes nothing that exists. It can be run again safely.
begin;
create table if not exists public.voice_usage (
  request_id uuid primary key,
  -- When an account is deleted its use still counts for the month, without saying whose it was.
  user_id uuid references auth.users (id) on delete set null,
  action text not null check (action in ('suggest', 'transcribe')),
  provider text not null,
  cost numeric(12, 6) not null check (cost >= 0),
  settled boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists voice_usage_created on public.voice_usage (created_at);
-- Nobody can read or write it from the app. Only the server function does, through the functions below.
alter table public.voice_usage enable row level security;
revoke all on public.voice_usage from anon, authenticated;

create or replace function public.voice_spent() returns numeric language sql stable security invoker set search_path = '' as $$
  select coalesce(sum(cost), 0) from public.voice_usage where created_at >= date_trunc('month', now() at time zone 'utc') at time zone 'utc'
$$;
create or replace function public.reserve_voice_use(p_user uuid, p_request uuid, p_action text, p_provider text, p_cost numeric, p_month numeric, p_per_minute integer, p_per_day integer)
returns text language plpgsql security invoker set search_path = '' as $$
begin
  -- One at a time, so that two requests cannot both see room for one.
  perform pg_advisory_xact_lock(hashtext('voice_usage'));
  if exists (select 1 from public.voice_usage where request_id = p_request) then return 'repeat'; end if;
  if (select count(*) from public.voice_usage where user_id = p_user and created_at > now() - interval '1 minute') >= p_per_minute
    or (select count(*) from public.voice_usage where user_id = p_user and created_at > now() - interval '1 day') >= p_per_day then return 'busy'; end if;
  if public.voice_spent() + p_cost > p_month then return 'limit'; end if;
  insert into public.voice_usage (request_id, user_id, action, provider, cost) values (p_request, p_user, p_action, p_provider, p_cost);
  return 'ok';
end $$;
create or replace function public.settle_voice_use(p_request uuid, p_cost numeric) returns void language sql security invoker set search_path = '' as $$
  update public.voice_usage set cost = least(cost, greatest(p_cost, 0)), settled = true where request_id = p_request and not settled
$$;
revoke all on function public.voice_spent(), public.reserve_voice_use(uuid, uuid, text, text, numeric, numeric, integer, integer), public.settle_voice_use(uuid, numeric) from public, anon, authenticated;
grant execute on function public.voice_spent(), public.reserve_voice_use(uuid, uuid, text, text, numeric, numeric, integer, integer), public.settle_voice_use(uuid, numeric) to service_role;
grant select, insert, update on public.voice_usage to service_role;
commit;
