-- The public menu. Its order, its web links and the label of the login are in
-- site_settings. For a page that row holds only the id: the title, address and
-- label stay in pages, where a visitor reads live pages only. So a draft or a
-- hidden page can never show up in the menu.

alter table public.pages
  add column in_menu boolean not null default true,
  -- Null means the title of the page.
  add column menu_label text
    check (menu_label is null or (btrim(menu_label) <> '' and char_length(menu_label) <= 40));

-- The logo already links to the home page.
update public.pages set in_menu = false where slug = 'home';
alter table public.pages
  add constraint pages_home_not_in_menu check (slug <> 'home' or not in_menu);

-- menu_label changes only through save_menu.
grant update (in_menu) on public.pages to authenticated;

-- "Contact" pointed to a place that no longer exists. This is "Get in touch" on
-- the home page. A unit test checks this value against its schema.
update public.site_settings
set value = $menu$
{
  "items": [
    {
      "kind": "link",
      "label": "Contact",
      "href": "/#heading-5f0c1c5e-3b0e-4f0a-9c55-0d6a4b1f0003"
    }
  ],
  "login": "Investor Login"
}
$menu$::jsonb
where key = 'menu';

-- As before, and also whether the page goes in the menu once it is published.
drop function public.create_page(text, text);
create function public.create_page(
  new_slug text, new_title text, show_in_menu boolean default true
)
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

  insert into public.pages (slug, title, in_menu)
  values (new_slug, new_title, show_in_menu) returning id into new_page;
  insert into public.revisions (page_id, number, content)
  values (new_page, 1, jsonb_build_object(
    'title', new_title, 'searchTitle', '', 'searchDescription', '', 'sections', '[]'::jsonb
  ));
  return new_page;
end;
$$;

-- Saves the whole menu screen, or nothing. opened is the updated_at that the
-- screen started from. page_labels is an object of page id and label, and an
-- empty label means the title. Answers with the new updated_at.
create function public.save_menu(
  opened timestamptz, new_menu jsonb, page_labels jsonb, removed_pages uuid[]
)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  latest timestamptz;
begin
  if not private.is_owner() then
    raise exception 'Not allowed' using errcode = 'insufficient_privilege';
  end if;
  select s.updated_at into latest
  from public.site_settings s where s.key = 'menu' for update;
  if latest is distinct from opened then
    raise exception 'Saved somewhere else' using errcode = 'EI409';
  end if;

  update public.site_settings s set value = new_menu where s.key = 'menu'
  returning s.updated_at into latest;
  update public.pages p set menu_label = nullif(btrim(l.value), '')
  from jsonb_each_text(page_labels) l
  where p.id = l.key::uuid
    and p.slug <> 'home'
    and p.menu_label is distinct from nullif(btrim(l.value), '');
  update public.pages p set in_menu = false where p.id = any (removed_pages) and p.in_menu;
  return latest;
end;
$$;

revoke all on function public.create_page(text, text, boolean) from public, anon, authenticated;
revoke all on function public.save_menu(timestamptz, jsonb, jsonb, uuid[])
  from public, anon, authenticated;
grant execute on function public.create_page(text, text, boolean) to authenticated;
grant execute on function public.save_menu(timestamptz, jsonb, jsonb, uuid[]) to authenticated;
