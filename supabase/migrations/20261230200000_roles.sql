-- Four roles. Staff do the daily work, managers also look after the staff.
--   superadmin, owner, employee: staff
--   superadmin, owner:           managers
-- No row of anybody changes here: the owner stays the owner.

alter table public.profiles drop constraint profiles_role_check;
alter table public.profiles add constraint profiles_role_check
  check (role in ('superadmin', 'owner', 'employee', 'investor'));

-- It starts with a letter, so it is never mistaken for a phone number.
alter table public.profiles add column username text unique
  check (username ~ '^[a-z][a-z0-9._-]{2,29}$');

alter table public.profiles drop constraint profiles_email_or_phone;
alter table public.profiles add constraint profiles_way_to_sign_in check (
  case role
    when 'investor' then username is null and num_nonnulls(email, phone) >= 1
    when 'employee' then username is not null
    else num_nonnulls(username, email) >= 1
  end
);

-- One superadmin, one owner, three employees. A disabled one counts too.
-- It runs after the change, so a swap of two people is counted when it is
-- complete. The lock makes two people who are added at once wait for each other.
create function private.limit_staff()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.role = 'investor' then return null; end if;
  perform pg_advisory_xact_lock(4, 0);
  if (select count(*) from public.profiles p where p.role = new.role)
    > (case new.role when 'employee' then 3 else 1 end)
  then
    raise exception 'No place is free for this role' using errcode = 'EI430';
  end if;
  return null;
end;
$$;

create trigger profiles_limit_staff
  after insert or update of role on public.profiles
  for each row execute function private.limit_staff();

-- ---------------------------------------------------------------------------
-- The questions that every rule asks
-- ---------------------------------------------------------------------------

-- The role of a member of staff who may work now, or null. The rules that the
-- owner had: the code, a session of at most 12 hours, active, own password.
create function private.staff_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select p.role
  from public.profiles p
  where p.id = auth.uid()
    and p.role in ('superadmin', 'owner', 'employee')
    and p.status = 'active'
    and not p.must_change_password
    and coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
    and private.session_is_live(interval '12 hours');
$$;

create function private.is_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.staff_role() is not null;
$$;

create function private.is_manager()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(private.staff_role() in ('superadmin', 'owner'), false);
$$;

create or replace function private.has_live_session()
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
        case p.role when 'investor' then interval '7 days' else interval '12 hours' end
      )
  );
$$;

-- Staff look after investors, managers after employees, and the superadmin
-- after the owner. So nobody reaches their own rank, a higher one or themselves.
create function private.may_manage(target uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select case p.role
      when 'investor' then private.staff_role() is not null
      when 'employee' then private.staff_role() in ('superadmin', 'owner')
      when 'owner' then private.staff_role() = 'superadmin'
      else false
    end
    from public.profiles p where p.id = target
  ), false);
$$;

revoke all on function private.limit_staff() from public;
revoke all on function private.staff_role() from public;
revoke all on function private.is_staff() from public;
revoke all on function private.is_manager() from public;
revoke all on function private.may_manage(uuid) from public;
grant execute on function private.is_staff() to authenticated;
grant execute on function private.is_manager() to authenticated;

-- ---------------------------------------------------------------------------
-- Everything that asked for the owner
-- ---------------------------------------------------------------------------

-- The bodies stay as they are, but for that one question.
do $$
declare
  each_function record;
begin
  for each_function in
    select p.oid from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosrc like '%private.is_owner()%'
  loop
    execute replace(
      pg_catalog.pg_get_functiondef(each_function.oid), 'private.is_owner()', 'private.is_staff()'
    );
  end loop;
end;
$$;

drop policy "The owner reads all profiles" on public.profiles;
create policy "Staff read investors"
  on public.profiles for select to authenticated
  using (role = 'investor' and (select private.is_staff()));
create policy "Managers read all profiles"
  on public.profiles for select to authenticated
  using ((select private.is_manager()));

alter policy "The owner reads all items" on public.publications
  using ((select private.is_staff()));
alter policy "The owner reads all items" on public.publications rename to "Staff read all items";
alter policy "The owner deletes items" on public.publications
  using ((select private.is_staff()));
alter policy "The owner deletes items" on public.publications rename to "Staff delete items";

alter policy "The owner reads grants" on public.publication_access
  using ((select private.is_staff()));
alter policy "The owner reads grants" on public.publication_access rename to "Staff read grants";
alter policy "The owner adds grants" on public.publication_access
  with check ((select private.is_staff()));
alter policy "The owner adds grants" on public.publication_access rename to "Staff add grants";
alter policy "The owner removes grants" on public.publication_access
  using ((select private.is_staff()));
alter policy "The owner removes grants" on public.publication_access rename to "Staff remove grants";

alter policy "The owner reads all pages" on public.pages
  using ((select private.is_staff()));
alter policy "The owner reads all pages" on public.pages rename to "Staff read all pages";
alter policy "The owner changes any page but the home page" on public.pages
  using ((select private.is_staff()) and slug <> 'home')
  with check ((select private.is_staff()) and slug <> 'home');
alter policy "The owner changes any page but the home page" on public.pages
  rename to "Staff change any page but the home page";
alter policy "The owner deletes any page but the home page" on public.pages
  using ((select private.is_staff()) and slug <> 'home');
alter policy "The owner deletes any page but the home page" on public.pages
  rename to "Staff delete any page but the home page";

alter policy "The owner reads saved versions" on public.revisions
  using ((select private.is_staff()));
alter policy "The owner reads saved versions" on public.revisions rename to "Staff read saved versions";

alter policy "The owner reads all images" on public.media
  using ((select private.is_staff()));
alter policy "The owner reads all images" on public.media rename to "Staff read all images";
alter policy "The owner adds images" on public.media
  with check ((select private.is_staff()));
alter policy "The owner adds images" on public.media rename to "Staff add images";
alter policy "The owner edits images" on public.media
  using ((select private.is_staff()))
  with check ((select private.is_staff()));
alter policy "The owner edits images" on public.media rename to "Staff edit images";
alter policy "The owner deletes images" on public.media
  using ((select private.is_staff()));
alter policy "The owner deletes images" on public.media rename to "Staff delete images";

alter policy "The owner reads PDF files" on public.pdf_files
  using ((select private.is_staff()));
alter policy "The owner reads PDF files" on public.pdf_files rename to "Staff read PDF files";
alter policy "The owner adds PDF files" on public.pdf_files
  with check ((select private.is_staff()));
alter policy "The owner adds PDF files" on public.pdf_files rename to "Staff add PDF files";
alter policy "The owner deletes PDF files" on public.pdf_files
  using ((select private.is_staff()));
alter policy "The owner deletes PDF files" on public.pdf_files rename to "Staff delete PDF files";

alter policy "The owner reads all groups" on public.site_settings
  using ((select private.is_staff()));
alter policy "The owner reads all groups" on public.site_settings rename to "Staff read all groups";
alter policy "The owner edits settings" on public.site_settings
  using ((select private.is_staff()))
  with check ((select private.is_staff()));
alter policy "The owner edits settings" on public.site_settings rename to "Staff edit settings";

alter policy "The owner reads messages" on public.messages
  using ((select private.is_staff()));
alter policy "The owner reads messages" on public.messages rename to "Staff read messages";
alter policy "The owner deletes messages" on public.messages
  using ((select private.is_staff()));
alter policy "The owner deletes messages" on public.messages rename to "Staff delete messages";

-- Supabase owns this table and lets us make and drop a policy, but not rename one.
drop policy "The owner reads files" on storage.objects;
create policy "Staff read files"
  on storage.objects for select to authenticated
  using (
    bucket_id in ('private-files', 'public-images', 'private-pdfs')
    and (select private.is_staff())
  );
drop policy "The owner adds files" on storage.objects;
create policy "Staff add files"
  on storage.objects for insert to authenticated
  with check (
    bucket_id in ('private-files', 'public-images', 'private-pdfs')
    and (select private.is_staff())
    and (bucket_id <> 'public-images' or not private.is_exclusive_image(name))
  );
drop policy "The owner deletes files" on storage.objects;
create policy "Staff delete files"
  on storage.objects for delete to authenticated
  using (
    bucket_id in ('private-files', 'public-images', 'private-pdfs')
    and (select private.is_staff())
  );

alter policy "The owner reads the log" on public.activity_log
  using ((select private.is_manager()));
alter policy "The owner reads the log" on public.activity_log rename to "Managers read the log";
alter policy "The owner adds to the log under their own name" on public.activity_log
  with check ((select private.is_staff()) and actor = (select auth.uid()));
alter policy "The owner adds to the log under their own name" on public.activity_log
  rename to "Staff add to the log under their own name";

-- This fails if anything still asks for the owner.
drop function private.is_owner();

-- ---------------------------------------------------------------------------
-- Accounts. From now on they change only through these functions, which compare
-- the caller with the account. Not even the secret key writes to profiles.
-- EI404 no such account, or not one that the caller may touch: the answer is the
-- same, so it does not tell who exists. EI430 no place is free.
-- ---------------------------------------------------------------------------

revoke insert, update, delete on public.profiles from service_role;

create function private.require_manageable(target uuid)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_staff() then
    raise exception 'Not allowed' using errcode = 'insufficient_privilege';
  end if;
  if not private.may_manage(target) then
    raise exception 'No such account' using errcode = 'EI404';
  end if;
end;
$$;

-- The server has just made the login with this id. Without a profile it opens nothing.
create function public.add_investor(
  new_id uuid, new_name text, new_email text, new_phone text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_staff() then
    raise exception 'Not allowed' using errcode = 'insufficient_privilege';
  end if;
  insert into public.profiles (id, role, full_name, email, phone)
  values (new_id, 'investor', new_name, new_email, new_phone);
end;
$$;

create function public.edit_investor(
  target uuid, new_name text, new_email text, new_phone text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_manageable(target);
  update public.profiles p
  set full_name = new_name, email = new_email, phone = new_phone
  where p.id = target and p.role = 'investor';
  if not found then
    raise exception 'No such account' using errcode = 'EI404';
  end if;
end;
$$;

-- A superadmin is never made here.
create function public.add_staff(
  new_id uuid, new_role text, new_name text, new_username text, new_email text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not coalesce(case new_role
    when 'employee' then private.is_manager()
    when 'owner' then private.staff_role() = 'superadmin'
  end, false) then
    raise exception 'Not allowed' using errcode = 'insufficient_privilege';
  end if;
  insert into public.profiles (id, role, full_name, username, email)
  values (new_id, new_role, new_name, new_username, new_email);
end;
$$;

create function public.edit_staff(
  target uuid, new_name text, new_username text, new_email text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_manageable(target);
  update public.profiles p
  set full_name = new_name, username = new_username, email = new_email
  where p.id = target and p.role <> 'investor';
  if not found then
    raise exception 'No such account' using errcode = 'EI404';
  end if;
end;
$$;

create function public.set_account_status(target uuid, new_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_manageable(target);
  update public.profiles p set status = new_status where p.id = target;
  if new_status <> 'active' then perform public.end_sessions(target); end if;
end;
$$;

-- The two halves of a reset. The password itself is set in between, by the
-- server, because Supabase Auth keeps it. In this order a failure halfway never
-- leaves the account more open than before.
create function private.lock_account(target uuid, remove_authenticators boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles p set must_change_password = true where p.id = target;
  if remove_authenticators then
    delete from auth.mfa_factors f where f.user_id = target;
  end if;
  perform public.end_sessions(target);
end;
$$;

create function public.begin_reset(target uuid, remove_authenticators boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_manageable(target);
  perform private.lock_account(target, remove_authenticators);
end;
$$;

-- Ends a session that was opened with the old password in the meantime.
create function public.finish_reset(target uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_manageable(target);
  perform private.lock_account(target, false);
end;
$$;

-- The login goes too, and with it the profile, the sessions and what was opened
-- to the person. Research and the activity record stay.
create function public.delete_account(target uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_manageable(target);
  delete from auth.users u where u.id = target;
end;
$$;

-- The owner and an employee change places, in one step: there are never two
-- owners, and never none. Both log in again.
create function public.hand_over_ownership(
  old_owner uuid, new_owner uuid, old_owner_username text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if private.staff_role() is distinct from 'superadmin' then
    raise exception 'Not allowed' using errcode = 'insufficient_privilege';
  end if;
  perform 1 from public.profiles p
  where p.id in (old_owner, new_owner) order by p.id for update;
  if not exists (
    select 1 from public.profiles p where p.id = old_owner and p.role = 'owner'
  ) or not exists (
    select 1 from public.profiles p
    where p.id = new_owner and p.role = 'employee' and p.status = 'active'
  ) then
    raise exception 'No such account' using errcode = 'EI404';
  end if;
  -- An employee needs a username. One that is there already is kept.
  update public.profiles p
  set role = case when p.id = new_owner then 'owner' else 'employee' end,
      username = case
        when p.id = old_owner then coalesce(p.username, old_owner_username) else p.username
      end
  where p.id in (old_owner, new_owner);
  perform public.end_sessions(old_owner);
  perform public.end_sessions(new_owner);
end;
$$;

-- ---------------------------------------------------------------------------
-- For the secret key only
-- ---------------------------------------------------------------------------

-- At login: whose account this is, and the address it has in Supabase Auth.
create function public.find_login(by_kind text, by_value text)
returns table (id uuid, role text, status text, login_address text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.role, p.status, u.email::text
  from public.profiles p
  join auth.users u on u.id = p.id
  where case by_kind
    when 'id' then p.id::text = by_value
    when 'email' then p.email = by_value
    when 'phone' then p.phone = by_value
    when 'username' then p.username = by_value
    else false
  end;
$$;

-- After somebody has replaced their own temporary password.
create function public.password_was_changed(target uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.profiles p set must_change_password = false where p.id = target;
$$;

-- From the terminal: the first superadmin, and a lost password or authenticator.
create function public.create_superadmin(
  new_id uuid, new_name text, new_username text, new_email text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(4, 0);
  if exists (select 1 from public.profiles p where p.role = 'superadmin') then
    raise exception 'No place is free for this role' using errcode = 'EI430';
  end if;
  insert into public.profiles (id, role, full_name, username, email)
  values (new_id, 'superadmin', new_name, new_username, new_email);
end;
$$;

create function public.reset_manager(target uuid, remove_authenticators boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.profiles p where p.id = target and p.role in ('superadmin', 'owner')
  ) then
    raise exception 'No such account' using errcode = 'EI404';
  end if;
  perform private.lock_account(target, remove_authenticators);
end;
$$;

revoke all on function private.require_manageable(uuid) from public;
revoke all on function private.lock_account(uuid, boolean) from public;

revoke all on function public.add_investor(uuid, text, text, text) from public, anon, authenticated;
revoke all on function public.edit_investor(uuid, text, text, text) from public, anon, authenticated;
revoke all on function public.add_staff(uuid, text, text, text, text) from public, anon, authenticated;
revoke all on function public.edit_staff(uuid, text, text, text) from public, anon, authenticated;
revoke all on function public.set_account_status(uuid, text) from public, anon, authenticated;
revoke all on function public.begin_reset(uuid, boolean) from public, anon, authenticated;
revoke all on function public.finish_reset(uuid) from public, anon, authenticated;
revoke all on function public.delete_account(uuid) from public, anon, authenticated;
revoke all on function public.hand_over_ownership(uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.find_login(text, text) from public, anon, authenticated;
revoke all on function public.password_was_changed(uuid) from public, anon, authenticated;
revoke all on function public.create_superadmin(uuid, text, text, text) from public, anon, authenticated;
revoke all on function public.reset_manager(uuid, boolean) from public, anon, authenticated;

grant execute on function public.add_investor(uuid, text, text, text) to authenticated;
grant execute on function public.edit_investor(uuid, text, text, text) to authenticated;
grant execute on function public.add_staff(uuid, text, text, text, text) to authenticated;
grant execute on function public.edit_staff(uuid, text, text, text) to authenticated;
grant execute on function public.set_account_status(uuid, text) to authenticated;
grant execute on function public.begin_reset(uuid, boolean) to authenticated;
grant execute on function public.finish_reset(uuid) to authenticated;
grant execute on function public.delete_account(uuid) to authenticated;
grant execute on function public.hand_over_ownership(uuid, uuid, text) to authenticated;
grant execute on function public.find_login(text, text) to service_role;
grant execute on function public.password_was_changed(uuid) to service_role;
grant execute on function public.create_superadmin(uuid, text, text, text) to service_role;
grant execute on function public.reset_manager(uuid, boolean) to service_role;
