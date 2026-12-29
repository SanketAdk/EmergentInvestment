-- Articles and documents, and who may read the ones opened to named investors.

create table public.publications (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  kind text not null check (kind in ('article', 'document')),
  -- The narrowest choice is the default, so a forgotten one never leaks.
  visibility text not null default 'selected'
    check (visibility in ('public', 'investors', 'selected')),
  status text not null default 'draft' check (status in ('draft', 'published')),
  title text not null check (btrim(title) <> ''),
  summary text,
  body jsonb check (jsonb_typeof(body) = 'object'),
  file_path text,
  category text,
  tags text[] not null default '{}',
  title_ne text,
  summary_ne text,
  body_ne jsonb check (jsonb_typeof(body_ne) = 'object'),
  published_at timestamptz,
  -- Deleting an account must never delete research.
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint publications_published_needs_date
    check (status <> 'published' or published_at is not null),
  constraint publications_published_document_needs_file
    check (status <> 'published' or kind <> 'document' or coalesce(btrim(file_path), '') <> '')
);

create index publications_reading_idx
  on public.publications (status, visibility, published_at desc);
create index publications_created_by_idx on public.publications (created_by);

create table public.publication_access (
  publication_id uuid not null references public.publications (id) on delete cascade,
  investor_id uuid not null references public.profiles (id) on delete cascade,
  granted_by uuid default auth.uid() references public.profiles (id) on delete set null,
  granted_at timestamptz not null default now(),
  primary key (publication_id, investor_id)
);

create index publication_access_investor_id_idx on public.publication_access (investor_id);
create index publication_access_granted_by_idx on public.publication_access (granted_by);

alter table public.publications enable row level security;
alter table public.publication_access enable row level security;
revoke all on public.publications from public, anon, authenticated, service_role;
revoke all on public.publication_access from public, anon, authenticated, service_role;

-- Column by column: created_by is left out, so nobody reads or sets it through
-- the API. A new column needs its own grants here, in its own migration.
-- The secret key gets nothing on these two tables, on purpose.
grant select (
  id, slug, kind, visibility, status, title, summary, body, file_path, category,
  tags, title_ne, summary_ne, body_ne, published_at, created_at, updated_at
) on public.publications to anon, authenticated;
grant insert (
  slug, kind, visibility, status, title, summary, body, file_path, category,
  tags, title_ne, summary_ne, body_ne, published_at
) on public.publications to authenticated;
grant update (
  slug, kind, visibility, status, title, summary, body, file_path, category,
  tags, title_ne, summary_ne, body_ne, published_at
) on public.publications to authenticated;
grant delete on public.publications to authenticated;

grant select, delete on public.publication_access to authenticated;
grant insert (publication_id, investor_id) on public.publication_access to authenticated;

create trigger publications_set_updated_at
  before update on public.publications
  for each row execute function private.set_updated_at();

-- Only investors can be given access.
create function private.require_investor()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.profiles p
    where p.id = new.investor_id and p.role = 'investor'
  ) then
    raise exception 'Access can be given only to an investor account'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger publication_access_require_investor
  before insert or update of investor_id on public.publication_access
  for each row execute function private.require_investor();

-- Policies cannot read publication_access as the investor, who has no access to it.
create function private.has_grant(publication_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.publication_access a
    where a.publication_id = has_grant.publication_id
      and a.investor_id = auth.uid()
  );
$$;

revoke all on function private.require_investor() from public;
revoke all on function private.has_grant(uuid) from public;
grant execute on function private.has_grant(uuid) to authenticated;

create policy "Anyone reads public items"
  on public.publications for select to anon, authenticated
  using (status = 'published' and visibility = 'public' and published_at <= now());

create policy "Investors read items for all investors"
  on public.publications for select to authenticated
  using (
    status = 'published' and visibility = 'investors' and published_at <= now()
    and (select private.is_active_investor())
  );

create policy "Investors read items granted to them"
  on public.publications for select to authenticated
  using (
    status = 'published' and visibility = 'selected' and published_at <= now()
    and (select private.is_active_investor())
    and private.has_grant(id)
  );

create policy "The owner reads all items"
  on public.publications for select to authenticated
  using ((select private.is_owner()));

create policy "The owner adds items"
  on public.publications for insert to authenticated
  with check ((select private.is_owner()));

create policy "The owner edits items"
  on public.publications for update to authenticated
  using ((select private.is_owner()))
  with check ((select private.is_owner()));

create policy "The owner deletes items"
  on public.publications for delete to authenticated
  using ((select private.is_owner()));

create policy "The owner reads grants"
  on public.publication_access for select to authenticated
  using ((select private.is_owner()));

create policy "The owner adds grants"
  on public.publication_access for insert to authenticated
  with check ((select private.is_owner()));

create policy "The owner removes grants"
  on public.publication_access for delete to authenticated
  using ((select private.is_owner()));
