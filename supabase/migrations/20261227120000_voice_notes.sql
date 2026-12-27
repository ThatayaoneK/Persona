-- Voice notes: private audio files, and one row for each so devices know about them.

create table public.voice_notes (
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null check (id ~ '^[A-Za-z0-9-]{1,100}$'),
  entry_id text not null check (length(entry_id) between 1 and 200),
  recorded_at timestamptz not null,
  duration_ms integer not null check (duration_ms >= 0),
  mime_type text not null check (length(mime_type) <= 100),
  -- A removed voice note leaves this marker, so other devices remove it too.
  deleted boolean not null default false,
  primary key (owner_id, id)
);
alter table public.voice_notes enable row level security;
create policy "Owners only" on public.voice_notes for all to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
revoke all on public.voice_notes from public, anon, authenticated;
grant select, insert on public.voice_notes to authenticated;
grant update (deleted) on public.voice_notes to authenticated;

-- A private bucket. Each person's files are in a folder named with their id. Files are at most 50 MB.
insert into storage.buckets (id, name, public, file_size_limit) values ('voice-notes', 'voice-notes', false, 52428800);
create policy "Voice notes: owners read" on storage.objects for select to authenticated
  using (bucket_id = 'voice-notes' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Voice notes: owners add" on storage.objects for insert to authenticated
  with check (bucket_id = 'voice-notes' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Voice notes: owners remove" on storage.objects for delete to authenticated
  using (bucket_id = 'voice-notes' and (storage.foldername(name))[1] = (select auth.uid())::text);
