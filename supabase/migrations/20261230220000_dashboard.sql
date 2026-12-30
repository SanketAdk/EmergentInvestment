-- What the dashboard of the managers shows: logins and visits. No network address
-- and no identifier of a visitor is stored. Days and months are those of Kathmandu.

create function private.today()
returns date
language sql
stable
set search_path = ''
as $$ select (now() at time zone 'Asia/Kathmandu')::date $$;

-- ---------------------------------------------------------------------------
-- Logins
-- ---------------------------------------------------------------------------

create table public.login_records (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  entrance text not null check (entrance in ('staff', 'investor')),
  -- For staff "ok" comes only after the code.
  outcome text not null check (outcome in ('ok', 'password', 'code', 'limit')),
  -- No foreign key, and the name is copied: the record stays after the account.
  -- All three are empty for an unknown account. What was typed is never kept.
  account uuid,
  name text,
  role text,
  device text
);
create index login_records_at_idx on public.login_records (at desc);

-- Failed logins above the daily limit, only as a number.
create table public.login_overflow (
  day date primary key,
  times integer not null
);

alter table public.login_records enable row level security;
alter table public.login_overflow enable row level security;
revoke all on public.login_records, public.login_overflow from public, anon, authenticated, service_role;
grant select on public.login_records, public.login_overflow to authenticated;
create policy "Managers read the logins"
  on public.login_records for select to authenticated using ((select private.is_manager()));
create policy "Managers read how many more failed"
  on public.login_overflow for select to authenticated using ((select private.is_manager()));

-- At most 100 rows a day for unknown accounts and 50 for each known one, so nobody
-- can fill the database, or hide guesses at one account behind many others.
create function public.record_login(
  used_entrance text, person uuid, result text, used_device text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  known public.profiles;
  start_of_day timestamptz := private.today()::timestamp at time zone 'Asia/Kathmandu';
begin
  select p.* into known from public.profiles p where p.id = person;
  if result <> 'ok' then
    perform pg_advisory_xact_lock(5, hashtext(coalesce(known.id::text, '')));
    if (
      select count(*) from public.login_records r
      where r.at >= start_of_day and r.outcome <> 'ok' and r.account is not distinct from known.id
    ) >= (case when known.id is null then 100 else 50 end) then
      insert into public.login_overflow as o (day, times) values (private.today(), 1)
      on conflict (day) do update set times = o.times + 1;
      return;
    end if;
  end if;
  insert into public.login_records (entrance, outcome, account, name, role, device)
  values (used_entrance, result, known.id, known.full_name, known.role, private.tidy_device(used_device));
  perform private.remove_old_records();
end;
$$;

-- The same rule for the text of a device, wherever it comes from.
create function private.tidy_device(given text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case when given ~ '^[A-Za-z ]{1,30} on [A-Za-z ]{1,30}, (phone|tablet|computer)$'
    then given end;
$$;
create or replace function private.device()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select private.tidy_device(
    nullif(current_setting('request.headers', true), '')::json ->> 'x-staff-device'
  );
$$;

-- ---------------------------------------------------------------------------
-- Visits
-- ---------------------------------------------------------------------------

create table private.page_views (
  day date not null,
  path text not null,
  times integer not null,
  primary key (day, path)
);
create table private.downloads (
  day date not null,
  publication_id uuid not null references public.publications (id) on delete cascade,
  times integer not null,
  primary key (day, publication_id)
);
create index downloads_publication_id_idx on private.downloads (publication_id);

-- 16384 points for a day or a month. A visit marks one of them, chosen by our
-- server from a keyed hash. Many visitors share a point, so it says nothing about
-- one of them, and how full it is gives an estimate of how many there were. Only
-- the patterns of today and of this month exist.
create table private.visitor_patterns (
  period text primary key,
  pattern bytea not null
);
create table private.visitor_days (
  day date primary key,
  visitors integer not null,
  -- The estimate for the month up to this day, to compare two months fairly.
  month_so_far integer not null
);
create table private.visitor_months (
  month date primary key,
  visitors integer not null
);
-- A keyed hash of an address, for the current hour only.
create table private.visit_limits (
  ip_hash text not null,
  hour timestamptz not null,
  times integer not null,
  primary key (ip_hash, hour)
);

alter table private.page_views enable row level security;
alter table private.downloads enable row level security;
alter table private.visitor_patterns enable row level security;
alter table private.visitor_days enable row level security;
alter table private.visitor_months enable row level security;
alter table private.visit_limits enable row level security;
revoke all on private.page_views, private.downloads, private.visitor_patterns,
  private.visitor_days, private.visitor_months, private.visit_limits
  from public, anon, authenticated, service_role;

create or replace function private.remove_old_records()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- This month and the 13 before it.
  oldest date := (date_trunc('month', private.today()::timestamp) - interval '13 months')::date;
begin
  update private.housekeeping h set last_day = private.today() where h.last_day < private.today();
  if not found then return; end if;
  delete from public.activity_log l where l.last_at < now() - interval '24 months';
  delete from public.login_records r where r.at < now() - interval '12 months';
  delete from public.login_overflow o where o.day < private.today() - interval '12 months';
  delete from private.page_views v where v.day < oldest;
  delete from private.downloads d where d.day < oldest;
  delete from private.visitor_days d where d.day < oldest;
  delete from private.visitor_months m where m.month < oldest;
  delete from private.visitor_patterns p
  where p.period not in (private.today()::text, to_char(private.today(), 'YYYY-MM'));
end;
$$;

-- False when this address has used up its hour, or the site its day.
create function private.may_count(address_hash text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  this_hour timestamptz := date_trunc('hour', now());
  already integer;
begin
  delete from private.visit_limits l where l.hour < this_hour;
  insert into private.visit_limits as l (ip_hash, hour, times) values (address_hash, this_hour, 1)
  on conflict (ip_hash, hour) do update set times = l.times + 1
  returning l.times into already;
  return already <= 300
    and coalesce((select sum(v.times) from private.page_views v where v.day = private.today()), 0) < 20000;
end;
$$;

-- Marks a point, and answers the estimate.
create function private.mark_visitor(of_period text, point integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  marked bytea;
begin
  insert into private.visitor_patterns (period, pattern)
  values (of_period, decode(repeat('00', 2048), 'hex')) on conflict (period) do nothing;
  update private.visitor_patterns p set pattern = set_bit(p.pattern, point::bigint, 1)
  where p.period = of_period returning p.pattern into marked;
  return round(-16384 * ln(greatest(16384 - bit_count(marked), 1)::numeric / 16384));
end;
$$;

-- Our server calls the next two as a visitor, like send_message(), so the secret
-- key is not needed. One page shown to one visitor. Only pages that everybody can open now are
-- counted, so nobody can add an address of their own to the list.
create function public.record_visit(
  visited text, address_hash text, day_point integer, month_point integer
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  this_day date := private.today();
  this_month date := date_trunc('month', private.today()::timestamp)::date;
  day_visitors integer;
  month_visitors integer;
begin
  if not (
    visited in ('/', '/insights', '/documents')
    or exists (
      select 1 from public.pages g
      where g.slug <> 'home' and '/' || g.slug = visited and g.status = 'published' and not g.hidden
    )
    or exists (
      select 1 from public.publications p
      where (case p.kind when 'article' then '/insights/' else '/documents/' end) || p.slug = visited
        and p.visibility = 'public' and p.status = 'published' and p.published_at <= now()
    )
  ) then return; end if;
  if not private.may_count(address_hash) then return; end if;

  insert into private.page_views as v (day, path, times) values (this_day, visited, 1)
  on conflict (day, path) do update set times = v.times + 1;
  day_visitors := private.mark_visitor(this_day::text, day_point);
  month_visitors := private.mark_visitor(to_char(this_day, 'YYYY-MM'), month_point);
  insert into private.visitor_days (day, visitors, month_so_far)
  values (this_day, day_visitors, month_visitors)
  on conflict (day) do update
  set visitors = excluded.visitors, month_so_far = excluded.month_so_far;
  insert into private.visitor_months (month, visitors) values (this_month, month_visitors)
  on conflict (month) do update set visitors = excluded.visitors;
  perform private.remove_old_records();
end;
$$;

create function public.record_download(item uuid, address_hash text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.publications p where p.id = item and p.status = 'published'
  ) or not private.may_count(address_hash) then return; end if;
  insert into private.downloads as d (day, publication_id, times) values (private.today(), item, 1)
  on conflict (day, publication_id) do update set times = d.times + 1;
end;
$$;

-- Everything on the screen of visits. This month is compared with the same number
-- of days of last month.
create function public.traffic_report()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  this_day date := private.today();
  this_month date := date_trunc('month', this_day::timestamp)::date;
  last_month date := (this_month - interval '1 month')::date;
  last_until date := least(last_month + (this_day - this_month), this_month - 1);
begin
  if not private.is_manager() then
    raise exception 'Not allowed' using errcode = 'insufficient_privilege';
  end if;
  return jsonb_build_object(
    'since', (select min(v.day) from private.page_views v),
    'today', jsonb_build_object(
      'views', (select coalesce(sum(v.times), 0) from private.page_views v where v.day = this_day),
      'visitors', coalesce((select d.visitors from private.visitor_days d where d.day = this_day), 0),
      'downloads', (select coalesce(sum(d.times), 0) from private.downloads d where d.day = this_day)
    ),
    'thisMonth', jsonb_build_object(
      'views', (select coalesce(sum(v.times), 0) from private.page_views v where v.day >= this_month),
      'visitors', coalesce((select m.visitors from private.visitor_months m where m.month = this_month), 0),
      'downloads', (select coalesce(sum(d.times), 0) from private.downloads d where d.day >= this_month)
    ),
    'lastMonth', jsonb_build_object(
      'views', (select coalesce(sum(v.times), 0) from private.page_views v
        where v.day between last_month and last_until),
      'visitors', coalesce((select d.month_so_far from private.visitor_days d
        where d.day between last_month and last_until order by d.day desc limit 1), 0),
      'downloads', (select coalesce(sum(d.times), 0) from private.downloads d
        where d.day between last_month and last_until)
    ),
    'months', (
      select jsonb_agg(jsonb_build_object(
        'month', to_char(s.month, 'YYYY-MM'),
        'views', (select coalesce(sum(v.times), 0) from private.page_views v
          where v.day >= s.month and v.day < s.month + interval '1 month'),
        'visitors', coalesce((select m.visitors from private.visitor_months m where m.month = s.month::date), 0)
      ) order by s.month)
      from generate_series(this_month - interval '11 months', this_month::timestamp, interval '1 month') as s (month)
    ),
    'pages', (
      select coalesce(jsonb_agg(jsonb_build_object('path', t.path, 'times', t.times) order by t.times desc, t.path), '[]')
      from (
        select v.path, sum(v.times) as times from private.page_views v where v.day >= this_month
        group by v.path order by 2 desc, 1 limit 20
      ) t
    ),
    'files', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'title', t.title, 'isPublic', t.is_public, 'times', t.times
      ) order by t.times desc, t.title), '[]')
      from (
        select p.title, p.visibility = 'public' as is_public, sum(d.times) as times
        from private.downloads d join public.publications p on p.id = d.publication_id
        where d.day >= this_month
        group by p.id order by 3 desc, 1 limit 20
      ) t
    )
  );
end;
$$;

revoke all on function private.today() from public;
revoke all on function private.tidy_device(text) from public;
revoke all on function private.may_count(text) from public;
revoke all on function private.mark_visitor(text, integer) from public;
revoke all on function public.record_login(text, uuid, text, text) from public, anon, authenticated;
revoke all on function public.record_visit(text, text, integer, integer) from public, anon, authenticated;
revoke all on function public.record_download(uuid, text) from public, anon, authenticated;
revoke all on function public.traffic_report() from public, anon, authenticated;
grant execute on function public.record_login(text, uuid, text, text) to service_role;
grant execute on function public.record_visit(text, text, integer, integer) to anon;
grant execute on function public.record_download(uuid, text) to anon;
grant execute on function public.traffic_report() to authenticated;
