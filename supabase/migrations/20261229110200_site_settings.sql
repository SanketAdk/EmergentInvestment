-- One row per group. src/lib/settings/schema.ts says what each value holds.
-- Until stage 7 the menu and footer still come from src/lib/site.ts.

create table public.site_settings (
  key text primary key check (key in ('menu', 'footer', 'company', 'social', 'logo', 'portal')),
  value jsonb not null check (jsonb_typeof(value) = 'object'),
  updated_at timestamptz not null default now()
);

alter table public.site_settings enable row level security;
revoke all on public.site_settings from public, anon, authenticated, service_role;

-- All six rows are made here, so nobody needs to add or delete one.
grant select on public.site_settings to anon, authenticated;
grant update (value) on public.site_settings to authenticated;

create trigger site_settings_set_updated_at
  before update on public.site_settings
  for each row execute function private.set_updated_at();

create policy "Anyone reads the public groups"
  on public.site_settings for select to anon, authenticated
  using (key <> 'portal');

create policy "Investors read the portal group"
  on public.site_settings for select to authenticated
  using (key = 'portal' and (select private.is_active_investor()));

create policy "The owner reads all groups"
  on public.site_settings for select to authenticated
  using ((select private.is_owner()));

create policy "The owner edits settings"
  on public.site_settings for update to authenticated
  using ((select private.is_owner()))
  with check ((select private.is_owner()));

insert into public.site_settings (key, value)
select key, value from jsonb_each($settings$
{
  "menu": { "items": [{ "label": "Contact", "href": "/#contact" }] },
  "footer": { "note": "" },
  "company": {
    "name": "Emergent Investment",
    "address": "Dillibazar Height, Kathmandu",
    "email": "investmentemergent@gmail.com",
    "phone": "+977 9840329488"
  },
  "social": { "facebook": "", "instagram": "", "linkedin": "" },
  "logo": { "mediaId": null },
  "portal": { "welcome": "" }
}
$settings$::jsonb);
