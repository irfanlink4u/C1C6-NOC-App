-- Shared store for the NOC page: snapshot chunks, hourly trend, CP events and briefs.
create table if not exists public.noc_docs (
  coll text not null,
  id text not null,
  ts bigint,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (coll, id)
);
create index if not exists noc_docs_coll_ts on public.noc_docs (coll, ts);
alter table public.noc_docs enable row level security;
-- Only emails listed here can save uploads.
create table if not exists public.noc_uploaders (email text primary key);
alter table public.noc_uploaders enable row level security;
create or replace function public.noc_is_uploader() returns boolean
  language sql stable security definer set search_path = public
  as $$ select exists (select 1 from public.noc_uploaders where email = lower(auth.jwt()->>'email')) $$;
-- Anyone with the app can read; only listed uploaders can write.
create policy "noc read" on public.noc_docs for select to anon, authenticated using (true);
create policy "noc insert" on public.noc_docs for insert to authenticated with check (public.noc_is_uploader());
create policy "noc update" on public.noc_docs for update to authenticated using (public.noc_is_uploader()) with check (public.noc_is_uploader());
