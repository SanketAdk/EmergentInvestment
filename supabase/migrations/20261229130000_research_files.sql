-- PDFs, and who may open the files of an item: whoever may read the item itself.

-- Fails if one of the owner's pages has the address /insights. Change that first.
-- Keep in step with reservedAddresses in src/lib/pages/address.ts.
alter table public.pages drop constraint pages_slug_not_reserved;
alter table public.pages add constraint pages_slug_not_reserved check (slug not in (
  'admin', 'investors', 'portal', 'login', 'files', 'research', 'insights', 'documents', 'api', 'dev'
));

alter table public.publications
  -- The image as it is used here: mediaId, alt and decorative.
  add column cover jsonb check (jsonb_typeof(cover) = 'object'),
  -- Every image of the live version, the cover too. Only publishing sets it, so
  -- an image that is only in a draft never opens for a reader.
  add column image_ids uuid[] not null default '{}',
  add constraint publications_slug_length check (char_length(slug) <= 80);

create index publications_image_ids_idx on public.publications using gin (image_ids);
create index publications_file_path_idx on public.publications (file_path);

grant select (cover, image_ids) on public.publications to anon, authenticated;

-- A row here means that the server has looked inside the file.
create table public.pdf_files (
  id uuid primary key default gen_random_uuid(),
  -- Empty once the item is deleted. The clean-up then removes the file.
  publication_id uuid references public.publications (id) on delete set null,
  path text not null unique check (path ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.pdf$'),
  -- The name it had on the owner's computer, for the owner only.
  name text not null check (btrim(name) <> '' and char_length(name) <= 200),
  size_bytes integer not null check (size_bytes between 1 and 52428800),
  created_at timestamptz not null default now()
);

create index pdf_files_publication_id_idx on public.pdf_files (publication_id);

alter table public.pdf_files enable row level security;
revoke all on public.pdf_files from public, anon, authenticated, service_role;
grant select, delete on public.pdf_files to authenticated;
grant insert (publication_id, path, name, size_bytes) on public.pdf_files to authenticated;

create policy "The owner reads PDF files"
  on public.pdf_files for select to authenticated
  using ((select private.is_owner()));

create policy "The owner adds PDF files"
  on public.pdf_files for insert to authenticated
  with check ((select private.is_owner()));

create policy "The owner deletes PDF files"
  on public.pdf_files for delete to authenticated
  using ((select private.is_owner()));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('private-pdfs', 'private-pdfs', false, 52428800, array['application/pdf']);

alter policy "The owner reads files" on storage.objects
  using (
    bucket_id in ('private-files', 'public-images', 'private-pdfs')
    and (select private.is_owner())
  );

alter policy "The owner adds files" on storage.objects
  with check (
    bucket_id in ('private-files', 'public-images', 'private-pdfs')
    and (select private.is_owner())
  );

alter policy "The owner deletes files" on storage.objects
  using (
    bucket_id in ('private-files', 'public-images', 'private-pdfs')
    and (select private.is_owner())
  );

-- The part about publications runs as the reader, so the policies on that table
-- decide. The rules for an item are written once, and its files follow them.
create policy "Readers see the images of items they can read"
  on public.media for select to anon, authenticated
  using (exists (
    select 1 from public.publications p where p.image_ids @> array[media.id]
  ));

create policy "Readers open the files of items they can read"
  on storage.objects for select to anon, authenticated
  using (
    (
      bucket_id = 'private-pdfs'
      and exists (select 1 from public.publications p where p.file_path = objects.name)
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

-- How much of the plan's space all files use, in bytes.
create function public.storage_used()
returns bigint
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_owner() then
    raise exception 'Not allowed' using errcode = 'insufficient_privilege';
  end if;
  return (
    select coalesce(sum((o.metadata ->> 'size')::bigint), 0) from storage.objects o
  );
end;
$$;

revoke all on function public.storage_used() from public, anon, authenticated;
grant execute on function public.storage_used() to authenticated;
