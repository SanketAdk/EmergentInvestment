-- A record of what was done. Added to, never edited or deleted through the API.

create table public.activity_log (
  id bigint generated always as identity primary key,
  -- No foreign keys: an entry must outlive the account or item it is about.
  actor uuid default auth.uid(),
  action text not null check (btrim(action) <> ''),
  target_id text,
  target_label text,
  created_at timestamptz not null default now()
);

create index activity_log_created_at_idx on public.activity_log (created_at desc);

alter table public.activity_log enable row level security;
revoke all on public.activity_log from public, anon, authenticated, service_role;

-- The owner cannot name another actor, and nobody can set the time.
grant select on public.activity_log to authenticated, service_role;
grant insert (action, target_id, target_label) on public.activity_log to authenticated;
grant insert (actor, action, target_id, target_label) on public.activity_log to service_role;

create policy "The owner reads the log"
  on public.activity_log for select to authenticated
  using ((select private.is_owner()));

create policy "The owner adds to the log under their own name"
  on public.activity_log for insert to authenticated
  with check ((select private.is_owner()) and actor = (select auth.uid()));
