-- Exclusive PDFs: every investor gets a copy of their own, marked with their name
-- and locked with the password of that PDF. The original stays with the staff.

-- ---------------------------------------------------------------------------
-- Settings. Change one with a new migration that replaces the function.
-- ---------------------------------------------------------------------------

-- How long the record of a copy is kept. The owner has not confirmed this yet.
create function private.pdf_copies_kept_for()
returns interval language sql immutable set search_path = ''
as $$ select interval '24 months' $$;

-- How long an authenticator code is good for showing or changing a PDF password.
create function private.code_is_fresh_for()
returns interval language sql immutable set search_path = ''
as $$ select interval '10 minutes' $$;

-- ---------------------------------------------------------------------------
-- Tables. Nobody reads or writes them directly, and neither does the secret key.
-- ---------------------------------------------------------------------------

create table private.pdf_passwords (
  publication_id uuid primary key references public.publications (id) on delete cascade,
  -- Encrypted by our server with a key that is not in the database. The exact
  -- form is checked, so that a readable password can never be stored by mistake.
  sealed text not null check (
    sealed ~ '^v1\.[A-Za-z0-9_-]{16}\.[A-Za-z0-9_-]{26}\.[A-Za-z0-9_-]{22}$'
  ),
  changed_at timestamptz not null default now()
);
alter table private.pdf_passwords enable row level security;
revoke all on private.pdf_passwords from public, anon, authenticated, service_role;

create table private.pdf_copies (
  id uuid primary key default gen_random_uuid(),
  -- On every page of the copy.
  number text not null unique check (number ~ '^[2-9A-HJKMNP-TV-Z]{4}-[2-9A-HJKMNP-TV-Z]{4}$'),
  -- No foreign keys: the record stays when the item or the account is deleted.
  publication_id uuid not null,
  title text not null,
  investor_id uuid not null,
  investor_name text not null,
  file_path text not null,
  status text not null default 'started' check (status in ('started', 'ready', 'failed')),
  started_at timestamptz not null default now(),
  -- When our server took the file and the password for it. Once only.
  taken_at timestamptz
);
create index pdf_copies_investor_idx on private.pdf_copies (investor_id, started_at);
create index pdf_copies_started_idx on private.pdf_copies (started_at);
alter table private.pdf_copies enable row level security;
revoke all on private.pdf_copies from public, anon, authenticated, service_role;

-- Set once a trial copy of this upload was made in good time.
alter table public.pdf_files add column copy_tried_at timestamptz;
grant insert (copy_tried_at), update (copy_tried_at) on public.pdf_files to authenticated;
create policy "Staff note that a PDF can be copied"
  on public.pdf_files for update to authenticated
  using ((select private.is_staff()))
  with check ((select private.is_staff()));

-- ---------------------------------------------------------------------------
-- Readers no longer open the original of an exclusive PDF. Images are as before.
-- ---------------------------------------------------------------------------

alter policy "Readers open the files of items they can read" on storage.objects
  using (
    (
      bucket_id = 'private-pdfs'
      and exists (
        select 1 from public.publications p
        where p.file_path = objects.name and p.visibility = 'public'
      )
    )
    or (
      bucket_id = 'private-files'
      and exists (
        select 1
        from public.media m
        join public.publications p on p.image_ids @> array[m.id]
        where m.path = objects.name
      )
    )
  );

-- ---------------------------------------------------------------------------
-- The password of a PDF, for staff
-- ---------------------------------------------------------------------------

-- Supabase Auth notes when a session last passed a code. Refreshing the session
-- does not change that time, and passing a new code does.
create function private.has_fresh_code()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from auth.mfa_amr_claims c
    where c.session_id = nullif(auth.jwt() ->> 'session_id', '')::uuid
      and c.authentication_method = 'totp'
      and c.updated_at > now() - private.code_is_fresh_for()
  );
$$;

-- Locks the item, so that it cannot become public or go in the same moment.
create function private.require_exclusive_item(item uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  found_title text;
begin
  if not private.is_staff() then
    raise exception 'Not allowed' using errcode = 'insufficient_privilege';
  end if;
  select private.draft_title(p.id, p.title) into found_title
  from public.publications p where p.id = item and p.visibility <> 'public' for update;
  if not found then
    raise exception 'No such item' using errcode = 'EI404';
  end if;
  return found_title;
end;
$$;

-- The first one. It shows nothing to anybody, so it needs no new code. Answers
-- false, and changes nothing, when there is one already.
create function public.create_pdf_password(item uuid, new_sealed text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  item_title text := private.require_exclusive_item(item);
begin
  insert into private.pdf_passwords (publication_id, sealed) values (item, new_sealed)
  on conflict (publication_id) do nothing;
  if not found then return false; end if;
  perform private.record('research.pdf-password-made', item::text, item_title);
  return true;
end;
$$;

create function public.has_pdf_password(item uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_staff() then
    raise exception 'Not allowed' using errcode = 'insufficient_privilege';
  end if;
  return exists (select 1 from private.pdf_passwords w where w.publication_id = item);
end;
$$;

-- Still encrypted: only our server can read it. Recorded before it is given out.
create function public.read_pdf_password(item uuid, purpose text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  item_title text := private.require_exclusive_item(item);
  found_sealed text;
begin
  if purpose is null or purpose not in ('shown', 'copied') then
    raise exception 'No such purpose' using errcode = 'invalid_parameter_value';
  end if;
  if not private.has_fresh_code() then
    raise exception 'A new code is needed' using errcode = 'EI401';
  end if;
  select w.sealed into found_sealed from private.pdf_passwords w where w.publication_id = item;
  if not found then
    raise exception 'No password yet' using errcode = 'EI428';
  end if;
  perform private.record('research.pdf-password-' || purpose, item::text, item_title);
  return found_sealed;
end;
$$;

create function public.change_pdf_password(item uuid, new_sealed text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  item_title text := private.require_exclusive_item(item);
begin
  if not private.has_fresh_code() then
    raise exception 'A new code is needed' using errcode = 'EI401';
  end if;
  update private.pdf_passwords w set sealed = new_sealed, changed_at = now()
  where w.publication_id = item;
  if not found then
    raise exception 'No password yet' using errcode = 'EI428';
  end if;
  perform private.record('research.pdf-password-changed', item::text, item_title);
end;
$$;

-- A public PDF is not locked. If the item becomes exclusive again, it gets a new password.
create function private.drop_pdf_password()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from private.pdf_passwords w where w.publication_id = new.id;
  return null;
end;
$$;
create trigger publications_drop_pdf_password
  after update of visibility on public.publications
  for each row when (new.visibility = 'public') execute function private.drop_pdf_password();

-- ---------------------------------------------------------------------------
-- A copy for an investor
-- ---------------------------------------------------------------------------

-- Without the letters and digits that look alike: 0 and O, 1, I and L, U and V.
create function private.new_copy_number()
returns text
language sql
volatile
set search_path = ''
as $$
  select string_agg(
    substr('23456789ABCDEFGHJKMNPQRSTVWXYZ', 1 + get_byte(r.bytes, n.at) % 30, 1)
      || case n.place when 4 then '-' else '' end,
    '' order by n.place
  )
  -- Only bytes that are fully random: the seventh and ninth of a uuid are not.
  from (select uuid_send(gen_random_uuid()) as bytes) r,
    unnest(array[0, 1, 2, 3, 4, 5, 10, 11]) with ordinality as n (at, place);
$$;

create function private.begin_pdf_copy(item uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  reader uuid := auth.uid();
  new_id uuid;
  tries integer := 0;
begin
  if not private.is_active_investor() then
    raise exception 'Not allowed' using errcode = 'insufficient_privilege';
  end if;
  -- Two requests of one person at the same moment are counted one after the other.
  perform pg_advisory_xact_lock(7, hashtext(reader::text));
  if not exists (select 1 from private.pdf_passwords w where w.publication_id = item) then
    raise exception 'No password yet' using errcode = 'EI428';
  end if;
  if exists (
    select 1 from private.pdf_copies c
    where c.investor_id = reader and c.status = 'started' and c.started_at > now() - interval '1 minute'
  ) then
    raise exception 'One copy at a time' using errcode = 'EI423';
  end if;
  if (select count(*) from private.pdf_copies c
      where c.investor_id = reader and c.started_at > now() - interval '1 hour') >= 10
    or (select count(*) from private.pdf_copies c
      where c.investor_id = reader and c.started_at > now() - interval '1 day') >= 30
  then
    raise exception 'Too many copies' using errcode = 'EI429';
  end if;

  loop
    begin
      insert into private.pdf_copies
        (number, publication_id, title, investor_id, investor_name, file_path)
      select private.new_copy_number(), p.id, p.title, i.id, i.full_name, p.file_path
      from public.publications p, public.profiles i
      where p.id = item and p.visibility <> 'public' and p.status = 'published' and i.id = reader
      returning id into new_id;
      exit;
    exception when unique_violation then
      -- Hardly ever: the number was used before.
      tries := tries + 1;
      if tries > 5 then raise; end if;
    end;
  end loop;
  if new_id is null then
    raise exception 'No such item' using errcode = 'EI404';
  end if;
  perform private.remove_old_records();
  return new_id;
end;
$$;

-- Runs as the investor, so the policies on publications decide who may have a
-- copy. The rules for an item stay written in one place.
create function public.start_pdf_copy(item uuid)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.publications p
    where p.id = item and p.visibility <> 'public' and p.file_path is not null
  ) then
    raise exception 'No such item' using errcode = 'EI404';
  end if;
  return private.begin_pdf_copy(item);
end;
$$;

-- For our server with the secret key: everything for one copy that was allowed
-- just now. Once, and within a minute. It can ask for no other file.
create function public.take_pdf_copy(copy uuid)
returns table (
  number text, publication_id uuid, title text, investor_name text,
  started_at timestamptz, file_path text, size_bytes integer, sealed text
)
language sql
security definer
set search_path = ''
as $$
  update private.pdf_copies c set taken_at = now()
  from private.pdf_passwords w, public.pdf_files f
  where c.id = copy and c.status = 'started' and c.taken_at is null
    and c.started_at > now() - interval '1 minute'
    and w.publication_id = c.publication_id and f.path = c.file_path
  returning c.number, c.publication_id, c.title, c.investor_name, c.started_at, c.file_path,
    f.size_bytes, w.sealed;
$$;

create function public.finish_pdf_copy(copy uuid, worked boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  update private.pdf_copies c set status = case when worked then 'ready' else 'failed' end
  where c.id = copy and c.status = 'started' and (not worked or c.taken_at is not null);
  return found;
end;
$$;

-- Staff look up the number on a page.
create function public.find_pdf_copy(copy_number text)
returns table (
  number text, publication_id uuid, title text, investor_id uuid, investor_name text,
  status text, started_at timestamptz, account_exists boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_staff() then
    raise exception 'Not allowed' using errcode = 'insufficient_privilege';
  end if;
  return query
    select c.number, c.publication_id, c.title, c.investor_id, c.investor_name, c.status,
      c.started_at, exists (select 1 from public.profiles p where p.id = c.investor_id)
    from private.pdf_copies c where c.number = copy_number;
end;
$$;

-- ---------------------------------------------------------------------------
-- Publishing: an exclusive PDF needs a password, and is small enough to copy
-- ---------------------------------------------------------------------------

create or replace function public.publish_publication(target_publication uuid, opened_revision uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  latest public.revisions;
  side text;
  pdf public.pdf_files;
begin
  if not private.is_staff() then
    raise exception 'Not allowed' using errcode = 'insufficient_privilege';
  end if;
  select p.visibility into side from public.publications p where p.id = target_publication for update;
  if not found then
    raise exception 'No such item' using errcode = 'EI404';
  end if;

  select r.* into latest
  from public.revisions r where r.publication_id = target_publication
  order by r.number desc limit 1;
  if latest.id is distinct from opened_revision then
    raise exception 'Saved somewhere else' using errcode = 'EI409';
  end if;

  -- Only a file that was checked, and only one of this item. Without one, the
  -- rule that a published document has a file refuses all of this.
  select f.* into pdf from public.pdf_files f
  where f.id = nullif(latest.content ->> 'fileId', '')::uuid
    and f.publication_id = target_publication;
  if pdf.id is not null and side <> 'public' then
    if pdf.size_bytes > 20 * 1024 * 1024 then
      raise exception 'The PDF is too large to copy' using errcode = 'EI413';
    end if;
    if not exists (select 1 from private.pdf_passwords w where w.publication_id = target_publication) then
      raise exception 'No password yet' using errcode = 'EI428';
    end if;
  end if;

  update public.publications p
  set title = latest.content ->> 'title',
      summary = nullif(btrim(latest.content ->> 'summary'), ''),
      category = nullif(btrim(latest.content ->> 'category'), ''),
      tags = array(select jsonb_array_elements_text(latest.content -> 'tags')),
      cover = nullif(latest.content -> 'cover', 'null'::jsonb),
      title_ne = nullif(btrim(latest.content ->> 'titleNe'), ''),
      summary_ne = nullif(btrim(latest.content ->> 'summaryNe'), ''),
      body = nullif(latest.content -> 'body', 'null'::jsonb),
      body_ne = nullif(latest.content -> 'bodyNe', 'null'::jsonb),
      file_path = pdf.path,
      image_ids = array(
        select distinct (i.value #>> '{}')::uuid
        from jsonb_path_query(latest.content, '$.**.mediaId') as i (value)
      ),
      -- The start of that day in Kathmandu. Until then the policies hide the item.
      published_at = nullif(latest.content ->> 'date', '')::date::timestamp
        at time zone 'Asia/Kathmandu',
      status = 'published'
  where p.id = target_publication;
  update public.revisions r set published_at = now() where r.id = latest.id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Old records go by themselves, as before, and now those of copies too
-- ---------------------------------------------------------------------------

create or replace function private.remove_old_records()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- This month and the 13 before it.
  oldest date := (date_trunc('month', private.today()::timestamp) - interval '13 months')::date;
begin
  update private.housekeeping h set last_day = private.today() where h.last_day < private.today();
  if not found then return; end if;
  delete from public.activity_log l where l.last_at < now() - interval '24 months';
  delete from public.login_records r where r.at < now() - interval '12 months';
  delete from public.login_overflow o where o.day < private.today() - interval '12 months';
  delete from private.page_views v where v.day < oldest;
  delete from private.downloads d where d.day < oldest;
  delete from private.visitor_days d where d.day < oldest;
  delete from private.visitor_months m where m.month < oldest;
  delete from private.visitor_patterns p
  where p.period not in (private.today()::text, to_char(private.today(), 'YYYY-MM'));
  delete from private.pdf_copies c where c.started_at < now() - private.pdf_copies_kept_for();
end;
$$;

-- ---------------------------------------------------------------------------
-- Who may run what
-- ---------------------------------------------------------------------------

revoke all on function private.pdf_copies_kept_for() from public, anon, authenticated, service_role;
revoke all on function private.code_is_fresh_for() from public, anon, authenticated, service_role;
revoke all on function private.has_fresh_code() from public, anon, authenticated, service_role;
revoke all on function private.require_exclusive_item(uuid) from public, anon, authenticated, service_role;
revoke all on function private.drop_pdf_password() from public, anon, authenticated, service_role;
revoke all on function private.new_copy_number() from public, anon, authenticated, service_role;
revoke all on function private.begin_pdf_copy(uuid) from public, anon, authenticated, service_role;
revoke all on function public.create_pdf_password(uuid, text) from public, anon, authenticated, service_role;
revoke all on function public.has_pdf_password(uuid) from public, anon, authenticated, service_role;
revoke all on function public.read_pdf_password(uuid, text) from public, anon, authenticated, service_role;
revoke all on function public.change_pdf_password(uuid, text) from public, anon, authenticated, service_role;
revoke all on function public.start_pdf_copy(uuid) from public, anon, authenticated, service_role;
revoke all on function public.take_pdf_copy(uuid) from public, anon, authenticated, service_role;
revoke all on function public.finish_pdf_copy(uuid, boolean) from public, anon, authenticated, service_role;
revoke all on function public.find_pdf_copy(text) from public, anon, authenticated, service_role;

-- The API does not show the private schema. start_pdf_copy() needs this one.
grant execute on function private.begin_pdf_copy(uuid) to authenticated;
grant execute on function public.create_pdf_password(uuid, text) to authenticated;
grant execute on function public.has_pdf_password(uuid) to authenticated;
grant execute on function public.read_pdf_password(uuid, text) to authenticated;
grant execute on function public.change_pdf_password(uuid, text) to authenticated;
grant execute on function public.start_pdf_copy(uuid) to authenticated;
grant execute on function public.find_pdf_copy(text) to authenticated;
grant execute on function public.take_pdf_copy(uuid) to service_role;
grant execute on function public.finish_pdf_copy(uuid, boolean) to service_role;
