-- Login throttling. Only the two functions below touch this table.

create table private.login_attempts (
  id bigint generated always as identity primary key,
  -- HMAC-SHA256 in hex, made by the server. Never a readable email, phone or address.
  account_hash text not null check (account_hash ~ '^[0-9a-f]{64}$'),
  ip_hash text not null check (ip_hash ~ '^[0-9a-f]{64}$'),
  attempted_at timestamptz not null default now()
);

create index login_attempts_account_idx on private.login_attempts (account_hash, attempted_at);
create index login_attempts_ip_idx on private.login_attempts (ip_hash, attempted_at);
create index login_attempts_attempted_at_idx on private.login_attempts (attempted_at);

alter table private.login_attempts enable row level security;
revoke all on private.login_attempts from public, anon, authenticated, service_role;

-- Counts the attempt BEFORE the password is checked. False means: refuse.
-- In 15 minutes: 5 per account and address, 20 per account, 50 per address.
-- A refused attempt is not stored, so refusals do not extend the wait.
create function public.begin_login_attempt(account_hash text, ip_hash text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  window_start timestamptz := now() - interval '15 minutes';
  pair_count integer;
  account_count integer;
  ip_count integer;
begin
  -- Parallel guesses wait here. Always the account first, then the address,
  -- so two calls can never wait for each other.
  perform pg_advisory_xact_lock(1, hashtext(begin_login_attempt.account_hash));
  perform pg_advisory_xact_lock(2, hashtext(begin_login_attempt.ip_hash));

  delete from private.login_attempts
  where id in (
    select old.id from private.login_attempts old
    where old.attempted_at < now() - interval '24 hours'
    for update skip locked
  );

  select count(*) into account_count
  from private.login_attempts a
  where a.account_hash = begin_login_attempt.account_hash
    and a.attempted_at > window_start;

  select count(*) into ip_count
  from private.login_attempts a
  where a.ip_hash = begin_login_attempt.ip_hash
    and a.attempted_at > window_start;

  select count(*) into pair_count
  from private.login_attempts a
  where a.account_hash = begin_login_attempt.account_hash
    and a.ip_hash = begin_login_attempt.ip_hash
    and a.attempted_at > window_start;

  if pair_count >= 5 or account_count >= 20 or ip_count >= 50 then
    return false;
  end if;

  insert into private.login_attempts (account_hash, ip_hash)
  values (begin_login_attempt.account_hash, begin_login_attempt.ip_hash);
  return true;
end;
$$;

-- After a successful login.
create function public.clear_login_attempts(account_hash text, ip_hash text)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from private.login_attempts a
  where a.account_hash = clear_login_attempts.account_hash
    and a.ip_hash = clear_login_attempts.ip_hash;
$$;

revoke all on function public.begin_login_attempt(text, text) from public, anon, authenticated;
revoke all on function public.clear_login_attempts(text, text) from public, anon, authenticated;
grant execute on function public.begin_login_attempt(text, text) to service_role;
grant execute on function public.clear_login_attempts(text, text) to service_role;
