-- Base rules, accounts, and the two questions every policy asks:
-- is this the owner, and is this an active investor?

-- Nothing is reachable by default. Each table and function grants what it needs.
alter default privileges for role postgres in schema public
  revoke all on tables from anon, authenticated, service_role;
alter default privileges for role postgres in schema public
  revoke all on sequences from anon, authenticated, service_role;
alter default privileges for role postgres in schema public
  revoke all on functions from anon, authenticated, service_role;
-- PostgreSQL itself lets everyone run a new function. This must be revoked
-- for all schemas at once: a per-schema revoke has no effect on it.
alter default privileges for role postgres
  revoke execute on functions from public;

-- Helpers live here. The API does not expose this schema.
create schema private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role text not null check (role in ('owner', 'investor')),
  status text not null default 'active' check (status in ('active', 'disabled')),
  full_name text not null check (btrim(full_name) <> ''),
  email text unique check (email = lower(btrim(email)) and email like '_%@_%'),
  -- E.164
  phone text unique check (phone ~ '^\+[1-9][0-9]{6,14}$'),
  must_change_password boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_email_or_phone check (num_nonnulls(email, phone) >= 1)
);

alter table public.profiles enable row level security;
revoke all on public.profiles from public, anon, authenticated, service_role;
grant select on public.profiles to authenticated;
-- Accounts are written only with the secret key, on the server.
grant select, insert, update, delete on public.profiles to service_role;

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function private.set_updated_at();

-- A token stays valid for up to an hour after its session is deleted, so the
-- session itself is looked up. Supabase Free has no session timeouts, so the
-- age is limited here too.
create function private.session_is_live(max_age interval)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from auth.sessions s
    where s.id = nullif(auth.jwt() ->> 'session_id', '')::uuid
      and s.user_id = auth.uid()
      and s.created_at > now() - max_age
  );
$$;

create function private.is_owner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
    and private.session_is_live(interval '12 hours')
    and exists (
      select 1
      from public.profiles p
      where p.id = auth.uid()
        and p.role = 'owner'
        and p.status = 'active'
        and not p.must_change_password
    );
$$;

create function private.is_active_investor()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.session_is_live(interval '7 days')
    and exists (
      select 1
      from public.profiles p
      where p.id = auth.uid()
        and p.role = 'investor'
        and p.status = 'active'
        and not p.must_change_password
    );
$$;

-- For reading one's own profile: enough to be sent to the change-password or
-- authenticator step, and nothing more.
create function private.has_live_session()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and private.session_is_live(
        case p.role when 'owner' then interval '12 hours' else interval '7 days' end
      )
  );
$$;

revoke all on function private.set_updated_at() from public;
revoke all on function private.session_is_live(interval) from public;
revoke all on function private.is_owner() from public;
revoke all on function private.is_active_investor() from public;
revoke all on function private.has_live_session() from public;
grant execute on function private.is_owner() to authenticated;
grant execute on function private.is_active_investor() to authenticated;
grant execute on function private.has_live_session() to authenticated;

create policy "People read their own profile"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()) and (select private.has_live_session()));

create policy "The owner reads all profiles"
  on public.profiles for select to authenticated
  using ((select private.is_owner()));

-- Signs a person out everywhere. In the public schema because the server calls
-- it through the API, but only the secret key may run it.
create function public.end_sessions(user_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from auth.sessions s where s.user_id = end_sessions.user_id;
$$;

revoke all on function public.end_sessions(uuid) from public, anon, authenticated;
grant execute on function public.end_sessions(uuid) to service_role;
