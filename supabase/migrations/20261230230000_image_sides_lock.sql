-- Which side an image is on, public or exclusive, is checked by looking at what the
-- other side uses. Two people at the same moment could both look before either had
-- finished: one publishes a page, the other an exclusive item with the same image,
-- and both pass. Now the second one waits for the first, and then looks.
--
-- Only functions change. No table, grant or policy does.

create function private.lock_image_sides()
returns void
language sql
volatile
set search_path = ''
as $$
  select pg_catalog.pg_advisory_xact_lock(6, 0);
$$;
revoke all on function private.lock_image_sides() from public;

-- Each statement in here sees what was finished before it began, so the check
-- after the lock sees the work of whoever held it.
create or replace function private.refuse_shared_images(images uuid[], in_exclusive boolean, except_item uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(cardinality(images), 0) = 0 then return; end if;
  perform private.lock_image_sides();
  if exists (select 1 from private.image_places(images, in_exclusive, except_item)) then
    -- No title here: this text may end up in a log.
    raise exception 'An image is used on the other side' using errcode = 'EI420';
  end if;
end;
$$;

-- As it was, with the lock before it looks.
CREATE OR REPLACE FUNCTION public.move_publication(target_publication uuid, to_public boolean)
 RETURNS TABLE(place text, title text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  item public.publications;
  images uuid[];
begin
  if not private.is_staff() then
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

  -- After the row, as when something is published, so that two people never block each other.
  perform private.lock_image_sides();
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
$function$;
