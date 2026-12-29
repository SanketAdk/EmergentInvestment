-- Stage 7: messages from visitors, company details, the contact section, and
-- where images are used.

-- Messages. Visitors can never read one, not even their own.
create table public.messages (
  id uuid primary key default gen_random_uuid(),
  name text not null check (btrim(name) <> '' and char_length(name) <= 100),
  email text not null check (char_length(email) <= 200 and email ~ '^[^@\s]+@[^@\s]+$'),
  subject text not null check (btrim(subject) <> '' and char_length(subject) <= 150),
  body text not null check (btrim(body) <> '' and char_length(body) <= 5000),
  sent_at timestamptz not null default now()
);

create index messages_sent_at_idx on public.messages (sent_at desc);

alter table public.messages enable row level security;
revoke all on public.messages from public, anon, authenticated, service_role;
grant select, delete on public.messages to authenticated;

create policy "The owner reads messages"
  on public.messages for select to authenticated
  using ((select private.is_owner()));

create policy "The owner deletes messages"
  on public.messages for delete to authenticated
  using ((select private.is_owner()));

-- Kept apart from the messages, and only for a day.
create table private.message_attempts (
  id bigint generated always as identity primary key,
  -- HMAC-SHA256 in hex, made by the server. Never a readable address.
  ip_hash text not null check (ip_hash ~ '^[0-9a-f]{64}$'),
  attempted_at timestamptz not null default now()
);

create index message_attempts_ip_idx on private.message_attempts (ip_hash, attempted_at);
create index message_attempts_attempted_at_idx on private.message_attempts (attempted_at);

alter table private.message_attempts enable row level security;
revoke all on private.message_attempts from public, anon, authenticated, service_role;

-- The only way to write a message. The server calls it as a visitor, without the
-- secret key. False means: too many. 5 in an hour and 20 in a day for one
-- address, and 200 in a day for everyone, so that nobody can fill the database.
create function public.send_message(
  ip_hash text, sender_name text, sender_email text, message_subject text, message_body text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Messages at the same moment wait for each other, so none slips past.
  perform pg_advisory_xact_lock(3, 0);
  delete from private.message_attempts a where a.attempted_at < now() - interval '24 hours';
  if (select count(*) from private.message_attempts) >= 200
    or (select count(*) from private.message_attempts a
        where a.ip_hash = send_message.ip_hash) >= 20
    or (select count(*) from private.message_attempts a
        where a.ip_hash = send_message.ip_hash
          and a.attempted_at > now() - interval '1 hour') >= 5
  then
    return false;
  end if;
  insert into private.message_attempts (ip_hash) values (send_message.ip_hash);
  insert into public.messages (name, email, subject, body)
  values (sender_name, sender_email, message_subject, message_body);
  return true;
end;
$$;

revoke all on function public.send_message(text, text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.send_message(text, text, text, text, text) to anon;

-- Where each image is used, in any saved version. For the owner's list of images.
create function public.image_uses()
returns table (image uuid, place text, item uuid, title text)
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
    select i.id, 'page', g.id, g.title
    from public.pages g
    left join public.revisions r on r.page_id = g.id
    cross join lateral unnest(private.images_in(g.sections) || private.images_in(r.content)) as i (id)
    union
    select i.id, case when p.visibility = 'public' then 'public' else 'exclusive' end, p.id, p.title
    from public.publications p
    left join public.revisions r on r.publication_id = p.id
    cross join lateral unnest(p.image_ids || private.images_in(r.content)) as i (id)
    union
    select i.id, 'settings', null::uuid, s.key
    from public.site_settings s
    cross join lateral unnest(private.images_in(s.value)) as i (id);
end;
$$;

revoke all on function public.image_uses() from public, anon, authenticated;
grant execute on function public.image_uses() to authenticated;

-- Company details. A unit test checks these against their schemas.
update public.site_settings set value = value || '{"mapLink": ""}'::jsonb
where key = 'company' and not value ? 'mapLink';
update public.site_settings
set value = '{
  "facebook": "https://www.facebook.com/profile.php?id=61597985291026",
  "linkedin": "https://www.linkedin.com/company/emergent-investment/",
  "instagram": ""
}'::jsonb
where key = 'social' and value = '{"facebook": "", "instagram": "", "linkedin": ""}'::jsonb;

-- "Get in touch" on the home page becomes the contact section. Its place name,
-- #contact, never changes, also when the owner makes the section again.
create function private.with_contact(sections jsonb)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  contact constant jsonb := $contact$
{
  "id": "5f0c1c5e-3b0e-4f0a-9c55-0d6a4b1f0004",
  "type": "contact",
  "version": 1,
  "hidden": false,
  "theme": "light",
  "arrangement": "form-right",
  "content": { "heading": "Get in touch", "intro": "" }
}
$contact$::jsonb;
  old_place constant text := '5f0c1c5e-3b0e-4f0a-9c55-0d6a4b1f0003';
begin
  if exists (select 1 from jsonb_array_elements(sections) s where s.value ->> 'type' = 'contact') then
    return sections;
  end if;
  if exists (select 1 from jsonb_array_elements(sections) s where s.value ->> 'id' = old_place) then
    return (
      select jsonb_agg(case when s.value ->> 'id' = old_place then contact else s.value end
        order by s.ordinality)
      from jsonb_array_elements(sections) with ordinality s
    );
  end if;
  return sections || jsonb_build_array(contact);
end;
$$;

update public.pages set sections = private.with_contact(sections) where slug = 'home';
-- The newest saved version too, or the next publish would bring the old section back.
insert into public.revisions (page_id, number, content, saved_by, published_at)
select r.page_id, r.number + 1,
  jsonb_set(r.content, '{sections}', private.with_contact(r.content -> 'sections')),
  r.saved_by, case when r.published_at is not null then now() end
from public.revisions r
join public.pages g on g.id = r.page_id
where g.slug = 'home'
order by r.number desc limit 1;

drop function private.with_contact(jsonb);

-- The menu at launch, if it still is the one from before. Otherwise only the
-- old link to "Get in touch" changes.
update public.site_settings
set value = $menu$
{
  "items": [
    { "kind": "link", "label": "Home", "href": "/" },
    { "kind": "link", "label": "Insights", "href": "/insights" },
    { "kind": "link", "label": "Documents", "href": "/documents" },
    { "kind": "link", "label": "Contact", "href": "/#contact" }
  ],
  "login": "Investor Login"
}
$menu$::jsonb
where key = 'menu' and value = '{
  "items": [
    { "kind": "link", "label": "Contact", "href": "/#heading-5f0c1c5e-3b0e-4f0a-9c55-0d6a4b1f0003" }
  ],
  "login": "Investor Login"
}'::jsonb;
update public.site_settings
set value = replace(value::text, '/#heading-5f0c1c5e-3b0e-4f0a-9c55-0d6a4b1f0003', '/#contact')::jsonb
where key = 'menu';

-- Two pages that wait for Rabin's text. They are drafts, and the editor refuses
-- to publish a page that still holds the word PLACEHOLDER in square brackets.
with wanted (slug, title, words) as (
  values
    ('disclaimer', 'Disclaimer',
      '[PLACEHOLDER: the disclaimer is not written yet. Replace this text with the real one before publishing.]'),
    ('privacy', 'Privacy',
      '[PLACEHOLDER: the privacy text is not written yet. Replace this text with the real one before publishing.]')
), made as (
  insert into public.pages (slug, title, in_menu)
  select slug, title, false from wanted
  on conflict (slug) do nothing
  returning id, slug
)
insert into public.revisions (page_id, number, content)
select made.id, 1, jsonb_build_object(
  'title', wanted.title, 'searchTitle', '', 'searchDescription', '',
  'sections', jsonb_build_array(jsonb_build_object(
    'id', gen_random_uuid(), 'type', 'text', 'version', 1, 'hidden', false,
    'theme', 'light', 'arrangement', 'above',
    'content', jsonb_build_object('heading', '', 'body', jsonb_build_object(
      'type', 'doc', 'content', jsonb_build_array(jsonb_build_object(
        'type', 'paragraph', 'content', jsonb_build_array(jsonb_build_object(
          'type', 'text', 'text', wanted.words
        ))
      ))
    ))
  ))
)
from made join wanted using (slug);
