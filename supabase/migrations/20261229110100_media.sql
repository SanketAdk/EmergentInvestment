-- Images, and the two places their files are kept. Every image starts private.
-- Publishing copies the file, under the same name, to the public bucket.

create table public.media (
  id uuid primary key default gen_random_uuid(),
  path text not null unique check (path ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(jpg|png|webp)$'),
  alt text not null default '',
  decorative boolean not null default false,
  mime_type text not null check (mime_type in ('image/jpeg', 'image/png', 'image/webp')),
  width integer not null check (width > 0),
  height integer not null check (height > 0),
  visibility text not null default 'private' check (visibility in ('public', 'private')),
  -- The publication it belongs to when private. Stage 6 uses this.
  publication_id uuid references public.publications (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint media_alt_or_decorative check (decorative or btrim(alt) <> '')
);

create index media_publication_id_idx on public.media (publication_id);
create index media_visibility_idx on public.media (visibility);

alter table public.media enable row level security;
revoke all on public.media from public, anon, authenticated, service_role;

grant select (id, path, alt, decorative, mime_type, width, height, visibility)
  on public.media to anon;
grant select on public.media to authenticated;
-- visibility is left out of insert, so a new image is always private.
grant insert (path, alt, decorative, mime_type, width, height, publication_id)
  on public.media to authenticated;
grant update (alt, decorative, visibility, publication_id) on public.media to authenticated;
grant delete on public.media to authenticated;

create policy "Anyone reads public images"
  on public.media for select to anon, authenticated
  using (visibility = 'public');

create policy "The owner reads all images"
  on public.media for select to authenticated
  using ((select private.is_owner()));

create policy "The owner adds images"
  on public.media for insert to authenticated
  with check ((select private.is_owner()));

create policy "The owner edits images"
  on public.media for update to authenticated
  using ((select private.is_owner()))
  with check ((select private.is_owner()));

create policy "The owner deletes images"
  on public.media for delete to authenticated
  using ((select private.is_owner()));

-- Supabase itself checks the size and the stated type. No SVG: it can hold scripts.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('private-files', 'private-files', false, 5242880, array['image/jpeg', 'image/png', 'image/webp']),
  ('public-images', 'public-images', true, 5242880, array['image/jpeg', 'image/png', 'image/webp']);

-- File links are signed as the current user, so these decide who gets one.
-- A file in the public bucket opens by its address without any policy.
create policy "The owner reads files"
  on storage.objects for select to authenticated
  using (bucket_id in ('private-files', 'public-images') and (select private.is_owner()));

create policy "The owner adds files"
  on storage.objects for insert to authenticated
  with check (bucket_id in ('private-files', 'public-images') and (select private.is_owner()));

create policy "The owner deletes files"
  on storage.objects for delete to authenticated
  using (bucket_id in ('private-files', 'public-images') and (select private.is_owner()));
