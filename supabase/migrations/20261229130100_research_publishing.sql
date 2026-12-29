-- Drafts and publishing for research, with the same rules as for pages. From now
-- on an item changes only through these functions, also for the owner.

revoke insert, update on public.publications from authenticated;
drop policy "The owner adds items" on public.publications;
drop policy "The owner edits items" on public.publications;

alter table public.revisions add constraint revisions_publication_content check (
  publication_id is null or coalesce(btrim(content ->> 'title') <> '', false)
);

-- Items made before there was an editor have no saved version yet.
insert into public.revisions (publication_id, number, content, saved_by, published_at)
select p.id, 1, jsonb_build_object(
    'title', p.title,
    'summary', coalesce(p.summary, ''),
    'date', coalesce(to_char(p.published_at at time zone 'Asia/Kathmandu', 'YYYY-MM-DD'), ''),
    'category', coalesce(p.category, ''),
    'tags', to_jsonb(p.tags),
    'cover', null,
    'titleNe', coalesce(p.title_ne, ''),
    'summaryNe', coalesce(p.summary_ne, ''),
    'fileId', null,
    'body', p.body,
    'bodyNe', p.body_ne
  ), p.created_by, case when p.status = 'published' then now() end
from public.publications p
where not exists (select 1 from public.revisions r where r.publication_id = p.id);

-- The functions step around the grants, so each checks the owner first.
-- EI404 no such item, EI409 saved somewhere else since.

create function public.create_publication(
  new_kind text, new_visibility text, new_slug text, new_content jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_item uuid;
begin
  if not private.is_owner() then
    raise exception 'Not allowed' using errcode = 'insufficient_privilege';
  end if;
  insert into public.publications (kind, visibility, slug, title)
  values (new_kind, new_visibility, new_slug, new_content ->> 'title')
  returning id into new_item;
  insert into public.revisions (publication_id, number, content) values (new_item, 1, new_content);
  return new_item;
end;
$$;

create function public.save_publication_draft(
  target_publication uuid, opened_revision uuid, new_content jsonb
)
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
  -- Two saves at the same moment wait for each other here.
  perform 1 from public.publications p where p.id = target_publication for update;
  if not found then
    raise exception 'No such item' using errcode = 'EI404';
  end if;

  select r.id, r.number into latest_id, latest_number
  from public.revisions r where r.publication_id = target_publication
  order by r.number desc limit 1;
  if latest_id is distinct from opened_revision then
    raise exception 'Saved somewhere else' using errcode = 'EI409';
  end if;

  insert into public.revisions (publication_id, number, content)
  values (target_publication, coalesce(latest_number, 0) + 1, new_content)
  returning id into saved;

  -- The latest 30, and every version that was ever published.
  delete from public.revisions r
  where r.publication_id = target_publication
    and r.published_at is null
    and r.number <= coalesce(latest_number, 0) + 1 - 30;
  return saved;
end;
$$;

-- Publishes only the latest version, and only if it is the one the owner saw.
-- Who may read the item does not change here.
create function public.publish_publication(target_publication uuid, opened_revision uuid)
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
  perform 1 from public.publications p where p.id = target_publication for update;
  if not found then
    raise exception 'No such item' using errcode = 'EI404';
  end if;

  select r.* into latest
  from public.revisions r where r.publication_id = target_publication
  order by r.number desc limit 1;
  if latest.id is distinct from opened_revision then
    raise exception 'Saved somewhere else' using errcode = 'EI409';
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
      -- Only a file that was checked, and only one of this item. Without one, the
      -- rule that a published document has a file refuses all of this.
      file_path = (
        select f.path from public.pdf_files f
        where f.id = nullif(latest.content ->> 'fileId', '')::uuid
          and f.publication_id = p.id
      ),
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

create function public.unpublish_publication(target_publication uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_owner() then
    raise exception 'Not allowed' using errcode = 'insufficient_privilege';
  end if;
  update public.publications p set status = 'draft' where p.id = target_publication;
  if not found then
    raise exception 'No such item' using errcode = 'EI404';
  end if;
end;
$$;

create function public.set_publication_address(target_publication uuid, new_slug text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_owner() then
    raise exception 'Not allowed' using errcode = 'insufficient_privilege';
  end if;
  update public.publications p set slug = new_slug where p.id = target_publication;
  if not found then
    raise exception 'No such item' using errcode = 'EI404';
  end if;
end;
$$;

revoke all on function public.create_publication(text, text, text, jsonb)
  from public, anon, authenticated;
revoke all on function public.save_publication_draft(uuid, uuid, jsonb)
  from public, anon, authenticated;
revoke all on function public.publish_publication(uuid, uuid) from public, anon, authenticated;
revoke all on function public.unpublish_publication(uuid) from public, anon, authenticated;
revoke all on function public.set_publication_address(uuid, text)
  from public, anon, authenticated;
grant execute on function public.create_publication(text, text, text, jsonb) to authenticated;
grant execute on function public.save_publication_draft(uuid, uuid, jsonb) to authenticated;
grant execute on function public.publish_publication(uuid, uuid) to authenticated;
grant execute on function public.unpublish_publication(uuid) to authenticated;
grant execute on function public.set_publication_address(uuid, text) to authenticated;
