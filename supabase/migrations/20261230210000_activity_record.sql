-- The database writes the record of what staff do, in the same step as the change
-- itself. A change that is not recorded does not happen, and a request that goes
-- around our screens is recorded too.

-- ---------------------------------------------------------------------------
-- What an entry holds
-- ---------------------------------------------------------------------------

alter table public.activity_log
  -- Copied, so that they stay when the person is renamed or deleted.
  add column actor_name text,
  add column actor_role text,
  -- Browser, system, and phone or computer. Never a network address.
  add column device text,
  -- Entries with the same key are one entry, with a count.
  add column group_key text,
  add column times integer not null default 1,
  add column last_at timestamptz not null default now();

update public.activity_log l set last_at = l.created_at;
update public.activity_log l
set actor_name = p.full_name, actor_role = p.role
from public.profiles p where p.id = l.actor;

create unique index activity_log_group_idx
  on public.activity_log (actor, action, target_id, group_key) where group_key is not null;

-- From now on only the functions below add to it.
drop policy "Staff add to the log under their own name" on public.activity_log;
revoke insert on public.activity_log from authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Who made an item, and who last published it. A table of its own, because
-- visitors may read every column of pages.
-- ---------------------------------------------------------------------------

create table public.item_people (
  item_id uuid primary key,
  created_by text,
  created_at timestamptz,
  published_by text,
  published_at timestamptz
);
alter table public.item_people enable row level security;
revoke all on public.item_people from public, anon, authenticated, service_role;
grant select on public.item_people to authenticated;
create policy "Managers read who made and published an item"
  on public.item_people for select to authenticated
  using ((select private.is_manager()));

-- What the record knows of older items. The rest stays empty: "Not known".
insert into public.item_people (item_id, created_by, created_at, published_by, published_at)
select i.id, coalesce(added.actor_name, i.made_by), added.created_at,
  published.actor_name, published.created_at
from (
  select g.id, null::text as made_by from public.pages g
  union all
  select b.id, p.full_name
  from public.publications b left join public.profiles p on p.id = b.created_by
) i
left join lateral (
  select l.actor_name, l.created_at from public.activity_log l
  where l.target_id = i.id::text and l.action in ('page.added', 'research.added')
  order by l.id limit 1
) added on true
left join lateral (
  select l.actor_name, l.created_at from public.activity_log l
  where l.target_id = i.id::text and l.action in ('page.published', 'research.published')
  order by l.id desc limit 1
) published on true;

-- ---------------------------------------------------------------------------
-- Writing an entry
-- ---------------------------------------------------------------------------

-- Old entries go by themselves, once a day, with whatever is recorded next.
create table private.housekeeping (last_day date not null);
alter table private.housekeeping enable row level security;
revoke all on private.housekeeping from public, anon, authenticated, service_role;
insert into private.housekeeping values ('2000-01-01');

create function private.remove_old_records()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update private.housekeeping h set last_day = current_date where h.last_day < current_date;
  if not found then return; end if;
  delete from public.activity_log l where l.last_at < now() - interval '24 months';
end;
$$;

-- What our server says about the browser. Anybody can write anything in a header,
-- so only a short text of the expected form is kept.
create function private.device()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case when h.device ~ '^[A-Za-z ]{1,30} on [A-Za-z ]{1,30}, (phone|tablet|computer)$'
    then h.device end
  from (
    select nullif(current_setting('request.headers', true), '')::json ->> 'x-staff-device' as device
  ) h;
$$;

-- With a group, the same thing done again adds to the count of the first entry.
create function private.record(
  what text, target text, label text, in_group text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  person public.profiles;
begin
  select p.* into person from public.profiles p where p.id = auth.uid();
  insert into public.activity_log as l
    (actor, actor_name, actor_role, device, action, target_id, target_label, group_key)
  values
    (person.id, person.full_name, person.role, private.device(), what, target, label, in_group)
  on conflict (actor, action, target_id, group_key) where group_key is not null
  do update set times = l.times + 1, last_at = now(),
    target_label = excluded.target_label, device = excluded.device;
  perform private.remove_old_records();
end;
$$;

-- now() is the start of the transaction, so this finds what the same step has written.
create function private.is_recorded_now(what text[], target text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.activity_log l
    where l.created_at = now() and l.actor = auth.uid()
      and l.action = any (what) and l.target_id = target
  );
$$;

-- ---------------------------------------------------------------------------
-- One trigger for each table that staff change. Without a signed-in person the
-- change comes from a migration, a script or a visitor's message, and is no
-- activity of staff.
-- ---------------------------------------------------------------------------

-- The title in the newest draft. A page that was never published has only that.
create function private.draft_title(item uuid, otherwise text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select r.content ->> 'title' from public.revisions r
    where r.page_id = item or r.publication_id = item
    order by r.number desc limit 1
  ), otherwise);
$$;

create function private.record_page()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  title text;
begin
  if tg_op = 'DELETE' then
    delete from public.item_people i where i.item_id = old.id;
    if auth.uid() is not null then
      perform private.record('page.deleted', old.id::text, private.draft_title(old.id, old.title));
    end if;
    return old;
  end if;
  if auth.uid() is null then return new; end if;

  if tg_op = 'INSERT' then
    perform private.record('page.added', new.id::text, new.title);
    insert into public.item_people (item_id, created_by, created_at)
    select new.id, p.full_name, now() from public.profiles p where p.id = auth.uid();
    return new;
  end if;

  title := private.draft_title(new.id, new.title);
  if new.slug <> old.slug then
    perform private.record('page.address-changed', new.id::text, title);
  end if;
  if new.status = 'draft' and old.status = 'published' then
    perform private.record('page.unpublished', new.id::text, title);
  end if;
  if new.hidden and not old.hidden then
    perform private.record('page.hidden', new.id::text, title);
  -- The mark is also taken off a draft, and that shows nothing to anybody.
  elsif old.hidden and not new.hidden and new.status = 'published' then
    perform private.record('page.shown', new.id::text, title);
  end if;
  if new.in_menu <> old.in_menu then
    perform private.record(
      case when new.in_menu then 'page.added-to-menu' else 'page.removed-from-menu' end,
      new.id::text, title
    );
  end if;
  return new;
end;
$$;
-- Before a delete, because the versions with the title go together with the page.
create trigger pages_record_delete before delete on public.pages
  for each row execute function private.record_page();
create trigger pages_record after insert or update on public.pages
  for each row execute function private.record_page();

create function private.record_publication()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  title text;
begin
  if tg_op = 'DELETE' then
    delete from public.item_people i where i.item_id = old.id;
    if auth.uid() is not null then
      perform private.record('research.deleted', old.id::text, private.draft_title(old.id, old.title));
    end if;
    return old;
  end if;
  if auth.uid() is null then return new; end if;

  if tg_op = 'INSERT' then
    perform private.record('research.added', new.id::text, new.title);
    insert into public.item_people (item_id, created_by, created_at)
    select new.id, p.full_name, now() from public.profiles p where p.id = auth.uid();
    return new;
  end if;

  title := private.draft_title(new.id, new.title);
  if new.slug <> old.slug then
    perform private.record('research.address-changed', new.id::text, title);
  end if;
  if (new.visibility = 'public') <> (old.visibility = 'public') then
    perform private.record(
      case when new.visibility = 'public' then 'research.made-public' else 'research.made-exclusive' end,
      new.id::text, title
    );
  elsif new.visibility <> old.visibility
    and not private.is_recorded_now('{research.readers-changed}', new.id::text)
  then
    perform private.record('research.readers-changed', new.id::text, title);
  elsif new.status = 'draft' and old.status = 'published' then
    perform private.record('research.unpublished', new.id::text, title);
  end if;
  return new;
end;
$$;
create trigger publications_record_delete before delete on public.publications
  for each row execute function private.record_publication();
create trigger publications_record after insert or update on public.publications
  for each row execute function private.record_publication();

-- A saved version is a draft. It gets its date when it is published.
create function private.record_revision()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  item uuid := coalesce(new.page_id, new.publication_id);
  area text := case when new.page_id is null then 'research' else 'page' end;
  title text := new.content ->> 'title';
begin
  if auth.uid() is null then return null; end if;
  if tg_op = 'UPDATE' then
    if new.published_at is not null and new.published_at is distinct from old.published_at then
      perform private.record(area || '.published', item::text, title);
      insert into public.item_people as i (item_id, published_by, published_at)
      select item, p.full_name, now() from public.profiles p where p.id = auth.uid()
      on conflict (item_id) do update
      set published_by = excluded.published_by, published_at = excluded.published_at;
    end if;
  -- The first version belongs to adding the item, and moving an item copies one.
  elsif new.number > 1 and not private.is_recorded_now(
    '{research.made-public,research.made-exclusive}', item::text
  ) then
    perform private.record(
      area || '.draft-saved', item::text, title,
      to_char(now() at time zone 'Asia/Kathmandu', 'YYYY-MM-DD HH24')
    );
  end if;
  return null;
end;
$$;
create trigger revisions_record after insert or update on public.revisions
  for each row execute function private.record_revision();

-- One entry for a step, however many people it adds or removes. When an item or
-- an investor is deleted their rows go too, and that has an entry already.
create function private.record_readers()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  changed public.publication_access;
begin
  if tg_op = 'DELETE' then changed := old; else changed := new; end if;
  if auth.uid() is null
    or not exists (select 1 from public.publications p where p.id = changed.publication_id)
    or not exists (select 1 from public.profiles p where p.id = changed.investor_id)
    or private.is_recorded_now('{research.readers-changed}', changed.publication_id::text)
  then
    return null;
  end if;
  perform private.record(
    'research.readers-changed', changed.publication_id::text,
    private.draft_title(changed.publication_id, null)
  );
  return null;
end;
$$;
create trigger publication_access_record after insert or update or delete on public.publication_access
  for each row execute function private.record_readers();

create function private.record_media()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  image public.media;
begin
  if tg_op = 'DELETE' then image := old; else image := new; end if;
  if auth.uid() is null then return null; end if;
  if tg_op <> 'UPDATE' then
    perform private.record(
      case tg_op when 'INSERT' then 'image.added' else 'image.deleted' end,
      image.id::text, coalesce(nullif(image.alt, ''), 'An image')
    );
    return null;
  end if;
  if new.visibility <> old.visibility then
    perform private.record(
      case new.visibility when 'public' then 'image.made-public' else 'image.made-private' end,
      image.id::text, coalesce(nullif(image.alt, ''), 'An image')
    );
  end if;
  if (new.alt, new.decorative) is distinct from (old.alt, old.decorative) then
    perform private.record('image.edited', image.id::text, coalesce(nullif(image.alt, ''), 'An image'));
  end if;
  return null;
end;
$$;
create trigger media_record after insert or update or delete on public.media
  for each row execute function private.record_media();

create function private.record_pdf()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then return null; end if;
  if tg_op = 'INSERT' then
    perform private.record('research.pdf-added', new.id::text, new.name);
  else
    perform private.record('research.pdf-deleted', old.id::text, old.name);
  end if;
  return null;
end;
$$;
create trigger pdf_files_record after insert or delete on public.pdf_files
  for each row execute function private.record_pdf();

-- Which group was saved, and never what is in it.
create function private.record_setting()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then return null; end if;
  perform private.record(
    case new.key when 'menu' then 'menu.changed' else 'settings.changed' end,
    new.key,
    case new.key
      when 'menu' then 'Menu'
      when 'company' then 'Company details'
      when 'social' then 'Social links'
      when 'footer' then 'Footer'
      when 'portal' then 'Welcome text of the portal'
      when 'logo' then 'Logo'
      else new.key
    end
  );
  return null;
end;
$$;
create trigger site_settings_record after update on public.site_settings
  for each row execute function private.record_setting();

-- Without the name: the entry stays when the message is gone.
create function private.record_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then return null; end if;
  perform private.record('message.deleted', old.id::text, 'A message');
  return null;
end;
$$;
create trigger messages_record after delete on public.messages
  for each row execute function private.record_message();

-- A new role and a new password have entries of their own, written below.
create function private.record_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  person public.profiles;
  area text;
begin
  if tg_op = 'DELETE' then person := old; else person := new; end if;
  if auth.uid() is null then return null; end if;
  area := case person.role when 'investor' then 'investor' else 'staff' end;
  if tg_op = 'INSERT' then
    perform private.record(area || '.added', person.id::text, person.full_name);
  elsif tg_op = 'DELETE' then
    perform private.record(area || '.deleted', person.id::text, person.full_name);
  else
    if new.status <> old.status then
      perform private.record(
        area || case new.status when 'active' then '.enabled' else '.disabled' end,
        person.id::text, person.full_name
      );
    end if;
    if new.role = old.role and (new.full_name, new.username, new.email, new.phone)
      is distinct from (old.full_name, old.username, old.email, old.phone)
    then
      perform private.record(area || '.edited', person.id::text, person.full_name);
    end if;
  end if;
  return null;
end;
$$;
create trigger profiles_record after insert or update or delete on public.profiles
  for each row execute function private.record_profile();

-- ---------------------------------------------------------------------------
-- Passwords, authenticators and roles. Supabase Auth keeps the first two outside
-- this step. So the entry comes first: without it nothing happens. If Auth then
-- fails, a second entry says that it did not finish.
-- ---------------------------------------------------------------------------

create or replace function public.begin_reset(target uuid, remove_authenticators boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_manageable(target);
  perform private.record(
    case
      when p.role = 'investor' then 'investor.password-issued'
      when remove_authenticators then 'staff.authenticator-reset'
      else 'staff.password-issued'
    end,
    p.id::text, p.full_name
  ) from public.profiles p where p.id = target;
  perform private.lock_account(target, remove_authenticators);
end;
$$;

create function public.record_unfinished_reset(target uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_manageable(target);
  perform private.record(
    case p.role when 'investor' then 'investor.reset-unfinished' else 'staff.reset-unfinished' end,
    p.id::text, p.full_name
  ) from public.profiles p where p.id = target;
end;
$$;

-- Staff, about their own account. During the first setup there is no authenticator
-- yet. Once there is one, its code must have been passed.
create function public.record_own_change(what text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  person public.profiles;
begin
  select p.* into person from public.profiles p
  where p.id = auth.uid() and p.status = 'active'
    and p.role in ('superadmin', 'owner', 'employee');
  if not found or not private.has_live_session() or (
    coalesce(auth.jwt() ->> 'aal', '') <> 'aal2' and exists (
      select 1 from auth.mfa_factors f where f.user_id = person.id and f.status = 'verified'
    )
  ) then
    raise exception 'Not allowed' using errcode = 'insufficient_privilege';
  end if;
  if what is null or what not in (
    'password-changed', 'authenticator-added', 'authenticator-removed', 'change-unfinished'
  ) then
    raise exception 'No such change' using errcode = 'invalid_parameter_value';
  end if;
  perform private.record('own.' || what, person.id::text, person.full_name);
end;
$$;

create or replace function public.hand_over_ownership(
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
  perform private.record(
    'staff.ownership-handed-over', new_owner::text,
    (select o.full_name from public.profiles o where o.id = old_owner) || ' to '
      || (select n.full_name from public.profiles n where n.id = new_owner)
  );
  perform public.end_sessions(old_owner);
  perform public.end_sessions(new_owner);
end;
$$;

-- From the terminal, where nobody is signed in.
create or replace function public.create_superadmin(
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
  perform private.record('terminal.superadmin-created', new_id::text, new_name);
end;
$$;

-- Once before the password is set and once after it. Only the first is recorded.
drop function public.reset_manager(uuid, boolean);
create function public.reset_manager(target uuid, remove_authenticators boolean, is_second boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  person public.profiles;
begin
  select p.* into person from public.profiles p
  where p.id = target and p.role in ('superadmin', 'owner');
  if not found or is_second is null then
    raise exception 'No such account' using errcode = 'EI404';
  end if;
  if not is_second then
    perform private.record(
      case when remove_authenticators then 'terminal.authenticator-reset' else 'terminal.password-reset' end,
      target::text, person.full_name
    );
  end if;
  perform private.lock_account(target, remove_authenticators);
end;
$$;
revoke all on function public.reset_manager(uuid, boolean, boolean) from public, anon, authenticated;
grant execute on function public.reset_manager(uuid, boolean, boolean) to service_role;

-- ---------------------------------------------------------------------------
-- Exclusive files that staff open. Called before the link is given out. A PDF has
-- an entry each time. Images load by themselves in the editor, so they have one
-- entry for each person, item and day. For anybody but staff it does nothing.
-- ---------------------------------------------------------------------------

create function public.record_file_opened(opened uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  item public.publications;
begin
  if not private.is_staff() then return; end if;

  -- The live PDF by the id of its item, or one upload by its own id.
  select p.* into item from public.publications p
  where p.id = opened or p.id = (select f.publication_id from public.pdf_files f where f.id = opened);
  if found then
    if item.visibility <> 'public' then
      perform private.record('file.pdf-opened', item.id::text, private.draft_title(item.id, item.title));
    end if;
    return;
  end if;

  if not exists (select 1 from public.media m where m.id = opened) then return; end if;
  select p.* into item from public.publications p
  where p.visibility <> 'public' and (
    p.image_ids @> array[opened]
    or p.id = (select m.publication_id from public.media m where m.id = opened)
  ) limit 1;
  if not found then
    select p.* into item from public.publications p
    where p.visibility <> 'public' and exists (
      select 1 from public.revisions r
      where r.publication_id = p.id and opened = any (private.images_in(r.content))
    ) limit 1;
  end if;
  if found then
    perform private.record(
      'file.images-opened', item.id::text, private.draft_title(item.id, item.title),
      to_char(now() at time zone 'Asia/Kathmandu', 'YYYY-MM-DD')
    );
  end if;
end;
$$;

revoke all on function private.remove_old_records() from public;
revoke all on function private.device() from public;
revoke all on function private.record(text, text, text, text) from public;
revoke all on function private.is_recorded_now(text[], text) from public;
revoke all on function private.draft_title(uuid, text) from public;
revoke all on function private.record_page() from public;
revoke all on function private.record_publication() from public;
revoke all on function private.record_revision() from public;
revoke all on function private.record_readers() from public;
revoke all on function private.record_media() from public;
revoke all on function private.record_pdf() from public;
revoke all on function private.record_setting() from public;
revoke all on function private.record_message() from public;
revoke all on function private.record_profile() from public;
revoke all on function public.record_unfinished_reset(uuid) from public, anon, authenticated;
revoke all on function public.record_own_change(text) from public, anon, authenticated;
revoke all on function public.record_file_opened(uuid) from public, anon, authenticated;
grant execute on function public.record_unfinished_reset(uuid) to authenticated;
grant execute on function public.record_own_change(text) to authenticated;
grant execute on function public.record_file_opened(uuid) to authenticated;
