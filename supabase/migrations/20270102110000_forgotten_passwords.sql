-- Staff who have forgotten their password get a code by email. It goes only to
-- an address that was confirmed before, and it changes only the password.
-- Supabase Auth makes and checks that code. These tables say who may have one,
-- how often, and how many times somebody may guess.

-- Settings of this file.
create function private.email_code_lasts() returns interval
language sql immutable set search_path = ''
as $$ select interval '10 minutes' $$;
revoke execute on function private.email_code_lasts() from public;

-- The address that the person proved to receive mail at. It counts only while it
-- is still the address of the account, however that came to change.
create table private.confirmed_emails (
  account uuid primary key references public.profiles (id) on delete cascade,
  email text not null,
  confirmed_at timestamptz not null default now()
);

-- A new address, until the code sent there is entered.
create table private.email_changes (
  id uuid primary key,
  account uuid not null references public.profiles (id) on delete cascade,
  new_email text not null check (new_email = lower(btrim(new_email)) and new_email like '_%@_%'),
  code_hash text not null check (code_hash ~ '^[0-9a-f]{64}$'),
  started_by uuid not null references public.profiles (id) on delete cascade,
  started_at timestamptz not null default now(),
  guesses integer not null default 0,
  ended_at timestamptz
);
create index email_changes_account on private.email_changes (account);
create index email_changes_started_by on private.email_changes (started_by);

-- Our server checked the password and the authenticator code of this session just
-- now. Used once, and only for a minute.
create table private.identity_checks (
  session_id uuid primary key,
  checked_at timestamptz not null default now()
);

create table private.recoveries (
  -- Of a random value in a cookie, so only the browser that asked can go on.
  token_hash text primary key check (token_hash ~ '^[0-9a-f]{64}$'),
  account uuid not null references public.profiles (id) on delete cascade,
  email text not null,
  started_at timestamptz not null default now(),
  guesses integer not null default 0,
  -- Used, or replaced by a newer one.
  ended_at timestamptz,
  finished_at timestamptz
);
create index recoveries_account on private.recoveries (account);

alter table private.confirmed_emails enable row level security;
alter table private.email_changes enable row level security;
alter table private.identity_checks enable row level security;
alter table private.recoveries enable row level security;
revoke all on private.confirmed_emails, private.email_changes, private.identity_checks,
  private.recoveries from public, anon, authenticated, service_role;

-- The address where this account may get a code, or null. An account without an
-- authenticator gets none: then the mailbox alone would open the whole site.
create function private.recovery_email(target uuid) returns text
language sql stable security definer set search_path = ''
as $$
  select p.email
  from public.profiles p
  join private.confirmed_emails c on c.account = p.id and c.email = p.email
  where p.id = target
    and p.role in ('superadmin', 'owner', 'employee')
    and p.status = 'active'
    and exists (
      select 1 from auth.mfa_factors f where f.user_id = p.id and f.status = 'verified'
    );
$$;
revoke execute on function private.recovery_email(uuid) from public;

create function private.cancel_recoveries(target uuid) returns void
language sql security definer set search_path = ''
as $$
  update private.recoveries r set ended_at = now() where r.account = target and r.ended_at is null;
$$;
revoke execute on function private.cancel_recoveries(uuid) from public;

-- ---------------------------------------------------------------------------
-- A forgotten password. For the server only: nobody is signed in here.
-- ---------------------------------------------------------------------------

-- No row means: send nothing. The server must not say so to the visitor.
create function public.start_recovery(by_kind text, by_value text, token_hash text)
returns table (login_address text, email text)
language plpgsql security definer set search_path = ''
as $$
declare
  person uuid;
  address text;
begin
  if by_kind is null or by_kind not in ('email', 'username') then return; end if;
  select f.id into person from public.find_login(by_kind, by_value) f;
  if person is null then return; end if;
  perform pg_advisory_xact_lock(8, hashtext(person::text));
  address := private.recovery_email(person);
  if address is null then return; end if;

  delete from private.recoveries r where r.started_at < now() - interval '1 day';
  if (
    select count(*) filter (where r.started_at > now() - interval '1 hour') >= 3 or count(*) >= 10
    from private.recoveries r where r.account = person
  ) then
    return;
  end if;
  perform private.cancel_recoveries(person);
  insert into private.recoveries (token_hash, account, email)
  values (start_recovery.token_hash, person, address);
  return query select u.email::text, address from auth.users u where u.id = person;
end;
$$;

-- Counts a guess first. No row means: do not even look at the code.
create function public.guess_recovery(token_hash text) returns text
language sql security definer set search_path = ''
as $$
  with live as (
    update private.recoveries r set guesses = r.guesses + 1
    where r.token_hash = guess_recovery.token_hash
      and r.ended_at is null
      and r.guesses < 5
      and r.started_at > now() - private.email_code_lasts()
      and r.email = private.recovery_email(r.account)
    returning r.account
  )
  select u.email::text from live join auth.users u on u.id = live.account;
$$;

-- After Supabase Auth has accepted the code. It works once: of two calls at the
-- same moment, one gets nothing. The record comes first, and every session ends.
create function public.use_recovery(token_hash text, used_device text)
returns table (account uuid, email text)
language plpgsql security definer set search_path = ''
as $$
declare
  found_one private.recoveries;
begin
  update private.recoveries r set ended_at = now()
  where r.token_hash = use_recovery.token_hash
    and r.ended_at is null
    and r.guesses between 1 and 5
    and r.started_at > now() - private.email_code_lasts() - interval '1 minute'
    and r.email = private.recovery_email(r.account)
  returning r.* into found_one;
  if not found then return; end if;
  -- Nobody is signed in, so private.record() would not know who it was.
  insert into public.activity_log
    (actor, actor_name, actor_role, device, action, target_id, target_label)
  select p.id, p.full_name, p.role, private.tidy_device(used_device),
    'own.password-reset', p.id::text, p.full_name
  from public.profiles p where p.id = found_one.account;
  perform public.end_sessions(found_one.account);
  return query select found_one.account, found_one.email;
end;
$$;

create function public.finish_recovery(token_hash text, worked boolean) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  person uuid;
begin
  update private.recoveries r set finished_at = now()
  where r.token_hash = finish_recovery.token_hash
    and r.ended_at > now() - interval '5 minutes' and r.finished_at is null
  returning r.account into person;
  if not found then return false; end if;
  if worked then
    -- Somebody may have logged in with the old password in between.
    perform public.end_sessions(person);
    update public.profiles p set must_change_password = false where p.id = person;
  else
    insert into public.activity_log (actor, actor_name, actor_role, action, target_id, target_label)
    select p.id, p.full_name, p.role, 'own.change-unfinished', p.id::text, p.full_name
    from public.profiles p where p.id = person;
  end if;
  return true;
end;
$$;

-- ---------------------------------------------------------------------------
-- Confirming or changing the address of a member of staff
-- ---------------------------------------------------------------------------

-- The database cannot check a password itself, so the server says that it did.
create function public.note_identity_checked(person uuid, session uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (select 1 from auth.sessions s where s.id = session and s.user_id = person) then
    raise exception 'No such session' using errcode = 'insufficient_privilege';
  end if;
  delete from private.identity_checks i where i.checked_at < now() - interval '1 hour';
  insert into private.identity_checks (session_id) values (session)
  on conflict (session_id) do update set checked_at = now();
end;
$$;

-- Everybody for their own account, and managers for the accounts below theirs.
create function private.require_email_right(target uuid) returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.is_staff() then
    raise exception 'Not allowed' using errcode = 'insufficient_privilege';
  end if;
  if not exists (
    select 1 from public.profiles p where p.id = target and p.role <> 'investor'
      and (p.id = auth.uid() or private.may_manage(p.id))
  ) then
    raise exception 'No such account' using errcode = 'EI404';
  end if;
end;
$$;
revoke execute on function private.require_email_right(uuid) from public;

create function public.is_email_confirmed(target uuid) returns boolean
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_email_right(target);
  return exists (
    select 1 from public.profiles p
    join private.confirmed_emails c on c.account = p.id and c.email = p.email
    where p.id = target
  );
end;
$$;

-- Nothing changes yet. The code goes to the new address.
create function public.start_email_change(
  target uuid, new_email text, change_id uuid, code_hash text
) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_email_right(target);
  delete from private.identity_checks i
  where i.session_id = nullif(auth.jwt() ->> 'session_id', '')::uuid
    and i.checked_at > now() - interval '1 minute';
  if not found or not private.has_fresh_code() then
    raise exception 'Password and code needed' using errcode = 'EI401';
  end if;
  perform pg_advisory_xact_lock(9, hashtext(auth.uid()::text));
  delete from private.email_changes e where e.started_at < now() - interval '1 day';
  if (
    select count(*) from private.email_changes e
    where e.started_by = auth.uid() and e.started_at > now() - interval '1 hour'
  ) >= 5 then
    raise exception 'Too many' using errcode = 'EI429';
  end if;
  if exists (
    select 1 from public.profiles p where p.email = start_email_change.new_email and p.id <> target
  ) then
    raise exception 'email is used already' using errcode = '23505';
  end if;
  update private.email_changes e set ended_at = now() where e.account = target and e.ended_at is null;
  insert into private.email_changes (id, account, new_email, code_hash, started_by)
  values (change_id, target, start_email_change.new_email, start_email_change.code_hash, auth.uid());
end;
$$;

-- "wrong": one guess less. "over": used, replaced, too old, or guessed too often.
create function public.finish_email_change(change_id uuid, code_hash text)
returns table (result text, old_email text, new_email text)
language plpgsql security definer set search_path = ''
as $$
declare
  change private.email_changes;
  before text;
  person text;
begin
  if not private.is_staff() then
    raise exception 'Not allowed' using errcode = 'insufficient_privilege';
  end if;
  update private.email_changes e set guesses = e.guesses + 1
  where e.id = change_id and e.started_by = auth.uid() and e.ended_at is null
    and e.guesses < 5 and e.started_at > now() - private.email_code_lasts()
  returning e.* into change;
  if not found then
    return query select 'over', null::text, null::text;
    return;
  end if;
  perform private.require_email_right(change.account);
  if change.code_hash is distinct from finish_email_change.code_hash then
    return query select 'wrong', null::text, null::text;
    return;
  end if;

  select p.email, p.full_name into before, person
  from public.profiles p where p.id = change.account for update;
  update private.email_changes e set ended_at = now() where e.id = change.id;
  update public.profiles p set email = change.new_email
  where p.id = change.account and p.email is distinct from change.new_email;
  insert into private.confirmed_emails as c (account, email)
  values (change.account, change.new_email)
  on conflict (account) do update set email = excluded.email, confirmed_at = now();
  -- A code that is on its way to the old address must not work any more.
  perform private.cancel_recoveries(change.account);
  perform private.record(
    case when change.account = auth.uid() then 'own.email-confirmed' else 'staff.email-confirmed' end,
    change.account::text, person
  );
  return query select 'done', before, change.new_email;
end;
$$;

-- ---------------------------------------------------------------------------
-- What was there before
-- ---------------------------------------------------------------------------

-- The address is no longer changed together with the name.
drop function public.edit_staff(uuid, text, text, text);
create function public.edit_staff(target uuid, new_name text, new_username text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_manageable(target);
  update public.profiles p set full_name = new_name, username = new_username
  where p.id = target and p.role <> 'investor';
  if not found then
    raise exception 'No such account' using errcode = 'EI404';
  end if;
end;
$$;

-- A new password from a manager, a script or the person ends every code.
create or replace function private.lock_account(target uuid, remove_authenticators boolean) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  update public.profiles p set must_change_password = true where p.id = target;
  if remove_authenticators then
    delete from auth.mfa_factors f where f.user_id = target;
  end if;
  perform private.cancel_recoveries(target);
  perform public.end_sessions(target);
end;
$$;

create or replace function public.password_was_changed(target uuid) returns void
language sql security definer set search_path = ''
as $$
  update public.profiles p set must_change_password = false where p.id = target;
  select private.cancel_recoveries(target);
$$;

revoke execute on function
  public.start_recovery(text, text, text), public.guess_recovery(text),
  public.use_recovery(text, text), public.finish_recovery(text, boolean),
  public.note_identity_checked(uuid, uuid), public.is_email_confirmed(uuid),
  public.start_email_change(uuid, text, uuid, text), public.finish_email_change(uuid, text),
  public.edit_staff(uuid, text, text)
from public, anon, authenticated, service_role;
grant execute on function
  public.start_recovery(text, text, text), public.guess_recovery(text),
  public.use_recovery(text, text), public.finish_recovery(text, boolean),
  public.note_identity_checked(uuid, uuid)
to service_role;
grant execute on function
  public.is_email_confirmed(uuid), public.start_email_change(uuid, text, uuid, text),
  public.finish_email_change(uuid, text), public.edit_staff(uuid, text, text)
to authenticated;
