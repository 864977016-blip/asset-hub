-- Production people handover: store and shared relations only.
begin;
set local lock_timeout = '3s';

-- Recheck after acquiring a row lock, even if the INSERT snapshot predates disable.
create function public.guard_active_production_person_insert()
returns trigger language plpgsql security definer set search_path = ''
set lock_timeout = '3s'
as $$
begin
  perform 1 from public.production_people
  where id = new.production_person_id and disabled_at is null for share;
  if not found then
    raise exception 'Production person is inactive' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function public.guard_active_production_person_insert() from public, anon, authenticated;

-- The authorized conversion RPC continues to preserve historic disabled links.
create trigger guard_store_active_production_person
before insert on public.store_asset_production_people
for each row when (current_user = 'authenticated')
execute function public.guard_active_production_person_insert();
create trigger guard_shared_active_production_person
before insert on public.shared_asset_production_people
for each row when (current_user = 'authenticated')
execute function public.guard_active_production_person_insert();

create table public.production_people_handover_log (
  request_id uuid primary key,
  operated_at timestamptz not null default clock_timestamp(),
  operated_by uuid not null,
  source_id uuid not null,
  recipient_id uuid not null,
  scope text not null,
  selected_ids text[],
  disable_source boolean not null,
  moved_count bigint not null
);
alter table public.production_people_handover_log enable row level security;
revoke all on public.production_people_handover_log from public, anon, authenticated;
grant select on public.production_people_handover_log to authenticated;
create policy "active admins read handover log" on public.production_people_handover_log
for select to authenticated using (public.is_active_member() and public.is_admin());

create function public.handover_production_assets(
  p_request uuid, p_source uuid, p_recipient uuid, p_scope text,
  p_selected text[] default null, p_disable boolean default false
) returns bigint
language plpgsql security definer set search_path = '' set lock_timeout = '3s'
as $$
declare
  v_actor uuid := auth.uid();
  v_previous public.production_people_handover_log%rowtype;
  v_store bigint := 0;
  v_shared bigint := 0;
begin
  if v_actor is null or public.is_active_member() is not true or public.is_admin() is not true then
    raise exception 'Only active administrators can transfer assets' using errcode = '42501';
  end if;
  if p_request is null or p_source is null or p_recipient is null or p_source = p_recipient
     or p_scope is null or p_scope not in ('all','store','shared')
     or p_disable is null or (p_disable and (p_scope <> 'all' or p_selected is not null))
     or (p_selected is not null and (cardinality(p_selected) = 0 or array_position(p_selected,null::text) is not null)) then
    raise exception 'Invalid transfer parameters' using errcode = '22023';
  end if;
  -- Existing editors and converters lock assets before their relations.
  -- Fail fast on either lock group so reverse conversions cannot form a wait cycle.
  lock table public.store_assets, public.shared_assets in exclusive mode nowait;
  lock table public.store_asset_production_people, public.shared_asset_production_people
    in share row exclusive mode nowait;
  select * into v_previous from public.production_people_handover_log where request_id = p_request;
  if found then
    if (v_previous.operated_by,v_previous.source_id,v_previous.recipient_id,v_previous.scope,
        v_previous.selected_ids,v_previous.disable_source)
      is distinct from (v_actor,p_source,p_recipient,p_scope,p_selected,p_disable) then
      raise exception 'Transfer request already used';
    end if;
    return v_previous.moved_count;
  end if;
  perform 1 from public.production_people where id in (p_source,p_recipient) order by id for no key update;
  if not exists (select 1 from public.production_people where id = p_source)
     or not exists (select 1 from public.production_people where id = p_recipient and disabled_at is null) then
    raise exception 'Source missing or recipient inactive';
  end if;
  if p_scope in ('all','store') then
    with moved as (
      delete from public.store_asset_production_people
      where production_person_id = p_source and (p_selected is null or ('store:' || store_asset_id) = any(p_selected))
      returning store_asset_id
    ), merged as (
      insert into public.store_asset_production_people(store_asset_id,production_person_id)
      select store_asset_id,p_recipient from moved on conflict do nothing
    )
    select count(*) into v_store from moved;
  end if;
  if p_scope in ('all','shared') then
    with moved as (
      delete from public.shared_asset_production_people
      where production_person_id = p_source and (p_selected is null or ('shared:' || shared_asset_id) = any(p_selected))
      returning shared_asset_id
    ), merged as (
      insert into public.shared_asset_production_people(shared_asset_id,production_person_id)
      select shared_asset_id,p_recipient from moved on conflict do nothing
    )
    select count(*) into v_shared from moved;
  end if;
  if p_selected is not null and v_store + v_shared <> (select count(distinct id) from unnest(p_selected) as ids(id)) then
    raise exception 'Selection changed; refresh and retry';
  end if;
  if p_disable then
    update public.production_people set disabled_at = clock_timestamp()
    where id = p_source and disabled_at is null;
  end if;
  insert into public.production_people_handover_log
    (request_id,operated_by,source_id,recipient_id,scope,selected_ids,disable_source,moved_count)
  values (p_request,v_actor,p_source,p_recipient,p_scope,p_selected,p_disable,v_store+v_shared);
  return v_store+v_shared;
end;
$$;
revoke all on function public.handover_production_assets(uuid,uuid,uuid,text,text[],boolean) from public, anon, authenticated;
grant execute on function public.handover_production_assets(uuid,uuid,uuid,text,text[],boolean) to authenticated;
commit;
