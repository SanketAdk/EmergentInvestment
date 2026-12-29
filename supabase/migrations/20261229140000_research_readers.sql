-- Who may read an exclusive item. It is not part of the draft: it works at once.
-- Only this function changes it together, so that nobody is left over by mistake.
-- EI404 no such exclusive item, EI409 changed somewhere else since.

create function public.set_publication_readers(
  target_publication uuid,
  -- What the owner saw. An old screen must never bring back a reader who was removed.
  opened_everyone boolean,
  opened_investors uuid[],
  new_everyone boolean,
  new_investors uuid[]
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_visibility text;
  current_investors uuid[];
begin
  if not private.is_owner() then
    raise exception 'Not allowed' using errcode = 'insufficient_privilege';
  end if;
  if new_everyone is null or new_investors is null then
    raise exception 'Say who may read it' using errcode = 'null_value_not_allowed';
  end if;
  -- Two changes at the same moment wait for each other here.
  select p.visibility into current_visibility
  from public.publications p where p.id = target_publication for update;
  -- A public item never becomes exclusive here, nor the other way round.
  if not found or current_visibility = 'public' then
    raise exception 'No such item' using errcode = 'EI404';
  end if;

  current_investors := array(
    select a.investor_id from public.publication_access a
    where a.publication_id = target_publication order by a.investor_id
  );
  if (current_visibility = 'investors') is distinct from opened_everyone
    or current_investors is distinct from
      array(select distinct i.id from unnest(opened_investors) as i (id) order by i.id)
  then
    raise exception 'Changed somewhere else' using errcode = 'EI409';
  end if;

  -- For all investors no names are kept, so that none come back by surprise later.
  delete from public.publication_access a
  where a.publication_id = target_publication
    and (new_everyone or a.investor_id <> all (new_investors));
  if not new_everyone then
    insert into public.publication_access (publication_id, investor_id)
    select distinct target_publication, i.id from unnest(new_investors) as i (id)
    on conflict do nothing;
  end if;
  update public.publications p
  set visibility = case when new_everyone then 'investors' else 'selected' end
  where p.id = target_publication;
end;
$$;

revoke all on function public.set_publication_readers(uuid, boolean, uuid[], boolean, uuid[])
  from public, anon, authenticated;
grant execute on function public.set_publication_readers(uuid, boolean, uuid[], boolean, uuid[])
  to authenticated;
