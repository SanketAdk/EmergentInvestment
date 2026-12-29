-- Pages of the public site, and the saved versions of pages and publications.
-- A draft lives only in revisions. Row Level Security works on whole rows, so a
-- draft beside live content would leak to anyone who can read that row.

create table public.pages (
  id uuid primary key default gen_random_uuid(),
  -- The page called 'home' is shown at /.
  slug text not null unique
    check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 80),
  title text not null check (btrim(title) <> ''),
  search_title text,
  search_description text,
  status text not null default 'draft' check (status in ('draft', 'published')),
  hidden boolean not null default false,
  sections jsonb not null default '[]' check (jsonb_typeof(sections) = 'array'),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Keep in step with reservedAddresses in src/lib/pages/address.ts.
  constraint pages_slug_not_reserved check (slug not in (
    'admin', 'investors', 'portal', 'login', 'files', 'research', 'documents', 'api', 'dev'
  )),
  constraint pages_published_needs_date check (status <> 'published' or published_at is not null),
  constraint pages_home_always_open
    check (slug <> 'home' or (status = 'published' and not hidden))
);

create table public.revisions (
  id uuid primary key default gen_random_uuid(),
  page_id uuid references public.pages (id) on delete cascade,
  publication_id uuid references public.publications (id) on delete cascade,
  number integer not null check (number > 0),
  content jsonb not null
    check (jsonb_typeof(content) = 'object' and octet_length(content::text) <= 500000),
  saved_by uuid default auth.uid() references public.profiles (id) on delete set null,
  saved_at timestamptz not null default now(),
  published_at timestamptz,
  constraint revisions_one_item check (num_nonnulls(page_id, publication_id) = 1),
  constraint revisions_page_content check (
    page_id is null
    or coalesce(
      jsonb_typeof(content -> 'sections') = 'array' and btrim(content ->> 'title') <> '', false
    )
  ),
  unique (page_id, number),
  unique (publication_id, number)
);

create index revisions_saved_by_idx on public.revisions (saved_by);

alter table public.pages enable row level security;
alter table public.revisions enable row level security;
revoke all on public.pages from public, anon, authenticated, service_role;
revoke all on public.revisions from public, anon, authenticated, service_role;

-- Everything else about a page changes only through the functions below, and
-- nobody can write a revision directly. The secret key gets nothing.
grant select on public.pages to anon, authenticated;
grant update (slug, hidden) on public.pages to authenticated;
grant delete on public.pages to authenticated;
grant select on public.revisions to authenticated;

create trigger pages_set_updated_at
  before update on public.pages
  for each row execute function private.set_updated_at();

create policy "Anyone reads live pages"
  on public.pages for select to anon, authenticated
  using (status = 'published' and not hidden);

create policy "The owner reads all pages"
  on public.pages for select to authenticated
  using ((select private.is_owner()));

create policy "The owner changes any page but the home page"
  on public.pages for update to authenticated
  using ((select private.is_owner()) and slug <> 'home')
  with check ((select private.is_owner()) and slug <> 'home');

create policy "The owner deletes any page but the home page"
  on public.pages for delete to authenticated
  using ((select private.is_owner()) and slug <> 'home');

create policy "The owner reads saved versions"
  on public.revisions for select to authenticated
  using ((select private.is_owner()));

-- The functions step around the grants above, so each checks the owner first.
-- Their own error codes: EI404 no such page, EI409 saved somewhere else since.

create function public.create_page(new_slug text, new_title text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_page uuid;
begin
  if not private.is_owner() then
    raise exception 'Not allowed' using errcode = 'insufficient_privilege';
  end if;
  if new_slug = 'home' then
    raise exception 'The home page already exists' using errcode = 'unique_violation';
  end if;

  insert into public.pages (slug, title) values (new_slug, new_title) returning id into new_page;
  insert into public.revisions (page_id, number, content)
  values (new_page, 1, jsonb_build_object(
    'title', new_title, 'searchTitle', '', 'searchDescription', '', 'sections', '[]'::jsonb
  ));
  return new_page;
end;
$$;

-- opened_revision is the version the editor started from. The lock on the page
-- makes two saves at the same moment wait for each other.
create function public.save_page_draft(target_page uuid, opened_revision uuid, new_content jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  latest_id uuid;
  latest_number integer;
  saved uuid;
begin
  if not private.is_owner() then
    raise exception 'Not allowed' using errcode = 'insufficient_privilege';
  end if;
  perform 1 from public.pages p where p.id = target_page for update;
  if not found then
    raise exception 'No such page' using errcode = 'EI404';
  end if;

  select r.id, r.number into latest_id, latest_number
  from public.revisions r where r.page_id = target_page
  order by r.number desc limit 1;
  if latest_id is distinct from opened_revision then
    raise exception 'Saved somewhere else' using errcode = 'EI409';
  end if;

  insert into public.revisions (page_id, number, content)
  values (target_page, coalesce(latest_number, 0) + 1, new_content)
  returning id into saved;

  -- The latest 30, and every version that was ever published.
  delete from public.revisions r
  where r.page_id = target_page
    and r.published_at is null
    and r.number <= coalesce(latest_number, 0) + 1 - 30;
  return saved;
end;
$$;

-- Publishes only the latest version, and only if it is the one the owner saw.
create function public.publish_page(target_page uuid, opened_revision uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  latest public.revisions;
begin
  if not private.is_owner() then
    raise exception 'Not allowed' using errcode = 'insufficient_privilege';
  end if;
  perform 1 from public.pages p where p.id = target_page for update;
  if not found then
    raise exception 'No such page' using errcode = 'EI404';
  end if;

  select r.* into latest
  from public.revisions r where r.page_id = target_page
  order by r.number desc limit 1;
  if latest.id is distinct from opened_revision then
    raise exception 'Saved somewhere else' using errcode = 'EI409';
  end if;

  update public.pages p
  set title = latest.content ->> 'title',
      search_title = nullif(btrim(latest.content ->> 'searchTitle'), ''),
      search_description = nullif(btrim(latest.content ->> 'searchDescription'), ''),
      sections = latest.content -> 'sections',
      status = 'published',
      published_at = now()
  where p.id = target_page;
  update public.revisions r set published_at = now() where r.id = latest.id;
end;
$$;

-- For the home page, pages_home_always_open refuses this.
create function public.unpublish_page(target_page uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_owner() then
    raise exception 'Not allowed' using errcode = 'insufficient_privilege';
  end if;
  update public.pages p set status = 'draft' where p.id = target_page;
  if not found then
    raise exception 'No such page' using errcode = 'EI404';
  end if;
end;
$$;

revoke all on function public.create_page(text, text) from public, anon, authenticated;
revoke all on function public.save_page_draft(uuid, uuid, jsonb) from public, anon, authenticated;
revoke all on function public.publish_page(uuid, uuid) from public, anon, authenticated;
revoke all on function public.unpublish_page(uuid) from public, anon, authenticated;
grant execute on function public.create_page(text, text) to authenticated;
grant execute on function public.save_page_draft(uuid, uuid, jsonb) to authenticated;
grant execute on function public.publish_page(uuid, uuid) to authenticated;
grant execute on function public.unpublish_page(uuid) to authenticated;
