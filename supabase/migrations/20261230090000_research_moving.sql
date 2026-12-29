-- Images of exclusive research never become public, and moving an item between
-- public and exclusive. EI420 means that the other side uses the same image.

create function private.images_in(content jsonb)
returns uuid[]
language sql
immutable
set search_path = ''
as $$
  select array(
    select distinct (i.value #>> '{}')::uuid
    from jsonb_path_query(content, '$.**.mediaId') as i (value)
    where i.value #>> '{}' ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
  );
$$;

-- Where these images are used, on one of the two sides.
-- Exclusive: every saved version counts, because an old draft is a secret too.
-- Public: what is published, also when it is hidden or its date is still to come.
create function private.image_places(images uuid[], in_exclusive boolean, except_item uuid)
returns table (place text, title text)
language sql
stable
security definer
set search_path = ''
as $$
  select 'research', p.title
  from public.publications p
  where cardinality(images) > 0
    and p.id is distinct from except_item
    and (p.visibility <> 'public') = in_exclusive
    and (in_exclusive or p.status = 'published')
    and (
      p.image_ids && images
      or (in_exclusive and exists (
        select 1 from public.revisions r
        where r.publication_id = p.id and private.images_in(r.content) && images
      ))
    )
  union all
  select 'page', g.title
  from public.pages g
  where cardinality(images) > 0 and not in_exclusive
    and g.status = 'published' and private.images_in(g.sections) && images
  union all
  select 'settings', s.key
  from public.site_settings s
  where cardinality(images) > 0 and not in_exclusive
    and private.images_in(s.value) && images;
$$;

create function private.refuse_shared_images(images uuid[], in_exclusive boolean, except_item uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from private.image_places(images, in_exclusive, except_item)) then
    -- No title here: this text may end up in a log.
    raise exception 'An image is used on the other side' using errcode = 'EI420';
  end if;
end;
$$;

create function private.guard_page_images()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'published' then
    perform private.refuse_shared_images(private.images_in(new.sections), true, null);
  end if;
  return new;
end;
$$;

create trigger pages_guard_images
  before insert or update of sections, status, hidden on public.pages
  for each row execute function private.guard_page_images();

create function private.guard_publication_images()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'published' then
    perform private.refuse_shared_images(new.image_ids, new.visibility = 'public', new.id);
  end if;
  return new;
end;
$$;

create trigger publications_guard_images
  before insert or update of image_ids, status, visibility on public.publications
  for each row execute function private.guard_publication_images();

create function private.guard_setting_images()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.refuse_shared_images(private.images_in(new.value), true, null);
  return new;
end;
$$;

create trigger site_settings_guard_images
  before insert or update of value on public.site_settings
  for each row execute function private.guard_setting_images();

create function private.guard_public_image()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.visibility = 'public' and old.visibility <> 'public' then
    perform private.refuse_shared_images(array[new.id], true, null);
  end if;
  return new;
end;
$$;

create trigger media_guard_public
  before update of visibility on public.media
  for each row execute function private.guard_public_image();

-- The last door: the file itself cannot be copied to the public bucket.
create function private.is_exclusive_image(file_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.media m
    where m.path = file_name
      and exists (select 1 from private.image_places(array[m.id], true, null))
  );
$$;

revoke all on function private.images_in(jsonb) from public;
revoke all on function private.image_places(uuid[], boolean, uuid) from public;
revoke all on function private.refuse_shared_images(uuid[], boolean, uuid) from public;
revoke all on function private.guard_page_images() from public;
revoke all on function private.guard_publication_images() from public;
revoke all on function private.guard_setting_images() from public;
revoke all on function private.guard_public_image() from public;
revoke all on function private.is_exclusive_image(text) from public;
grant execute on function private.is_exclusive_image(text) to authenticated;

alter policy "The owner adds files" on storage.objects
  with check (
    bucket_id in ('private-files', 'public-images', 'private-pdfs')
    and (select private.is_owner())
    and (bucket_id <> 'public-images' or not private.is_exclusive_image(name))
  );

-- For the message to the owner: which exclusive items use these images.
create function public.exclusive_image_uses(images uuid[])
returns table (title text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_owner() then
    raise exception 'Not allowed' using errcode = 'insufficient_privilege';
  end if;
  return query
    select distinct u.title from private.image_places(images, true, null) u order by 1;
end;
$$;

-- Moves an item to the other side, all or nothing: off the site or out of the
-- portal, without readers, and as a draft that the owner publishes again.
-- Answers with the places that use one of its images. If there are any, or if a
-- public copy of an image is left, nothing was changed.
create function public.move_publication(target_publication uuid, to_public boolean)
returns table (place text, title text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  item public.publications;
  images uuid[];
begin
  if not private.is_owner() then
    raise exception 'Not allowed' using errcode = 'insufficient_privilege';
  end if;
  if to_public is null then
    raise exception 'Say where to' using errcode = 'null_value_not_allowed';
  end if;
  select p.* into item from public.publications p where p.id = target_publication for update;
  -- An old screen asks for a move that was already made.
  if not found or (item.visibility = 'public') = to_public then
    raise exception 'No such item' using errcode = 'EI404';
  end if;

  images := item.image_ids || array(
    select distinct i.id from public.revisions r, unnest(private.images_in(r.content)) as i (id)
    where r.publication_id = item.id
  );
  return query
    select distinct u.place, u.title
    from private.image_places(images, to_public, item.id) u order by 1, 2;
  if found then return; end if;

  if not to_public then
    return query
      select distinct 'public copy', ''
      from public.media m
      where m.id = any (images) and (m.visibility = 'public' or exists (
        select 1 from storage.objects o where o.bucket_id = 'public-images' and o.name = m.path
      ));
    if found then return; end if;
  end if;

  delete from public.publication_access a where a.publication_id = item.id;
  update public.publications p
  set visibility = case when to_public then 'public' else 'selected' end, status = 'draft'
  where p.id = item.id;
  -- A new saved version, so that a tab from before the move cannot publish.
  insert into public.revisions (publication_id, number, content)
  select item.id, r.number + 1, r.content
  from public.revisions r where r.publication_id = item.id
  order by r.number desc limit 1;
end;
$$;

revoke all on function public.exclusive_image_uses(uuid[]) from public, anon, authenticated;
revoke all on function public.move_publication(uuid, boolean) from public, anon, authenticated;
grant execute on function public.exclusive_image_uses(uuid[]) to authenticated;
grant execute on function public.move_publication(uuid, boolean) to authenticated;
