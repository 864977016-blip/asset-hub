begin;

create function public.batch_edit_store_assets(
  p_store uuid, p_check_parent boolean, p_source_parent uuid, p_ids uuid[],
  p_target_store uuid, p_change_parent boolean, p_target_parent uuid,
  p_category text, p_person_ids uuid[], p_tag_ids uuid[]
) returns integer language plpgsql security invoker set search_path = '' set lock_timeout = '3s' as $$
declare
  total integer;
  source_group record;
begin
  if public.is_active_member() is not true then raise exception 'permission denied' using errcode='42501'; end if;
  if p_store is null or p_check_parent is null or p_change_parent is null
    or coalesce(cardinality(p_ids),0) not between 1 and 100
    or array_position(p_ids,null::uuid) is not null then raise exception 'Invalid selection'; end if;
  select count(distinct id) into total from unnest(p_ids) ids(id);
  perform 1 from public.store_assets where id=any(p_ids) order by id for update;
  if (select count(*) from public.store_assets where id=any(p_ids) and store_id=p_store
      and (not p_check_parent or parent_product_id is not distinct from p_source_parent)
      and (created_by=auth.uid() or public.is_admin()))<>total then
    raise exception 'Selection changed or permission denied' using errcode='42501';
  end if;
  if exists(select 1 from unnest(p_person_ids) ids(id) where id is null or not exists(
    select 1 from public.production_people p where p.id=ids.id and p.disabled_at is null
  )) then raise exception 'Invalid production person' using errcode='22023'; end if;
  if exists(select 1 from unnest(p_tag_ids) ids(id) where id is null or not exists(
    select 1 from public.store_tags t where t.id=ids.id
  )) then raise exception 'Invalid store tag' using errcode='22023'; end if;

  if coalesce(p_target_store<>p_store,false) or p_change_parent or p_category is not null then
    for source_group in select parent_product_id, array_agg(id) as ids
      from public.store_assets where id=any(p_ids) group by parent_product_id
    loop
      perform public.batch_reassign_parent_assets(p_store,source_group.parent_product_id,source_group.ids,
        p_target_store,p_change_parent,p_target_parent,p_category,false);
    end loop;
  end if;

  -- NULL preserves relations; an empty array explicitly removes them.
  if p_person_ids is not null then
    delete from public.store_asset_production_people r where r.store_asset_id=any(p_ids)
      and not (r.production_person_id=any(p_person_ids));
    insert into public.store_asset_production_people(store_asset_id,production_person_id)
      select a.id,p.id from (select distinct unnest(p_ids) id) a
      cross join (select distinct unnest(p_person_ids) id) p
      where not exists(select 1 from public.store_asset_production_people r
        where r.store_asset_id=a.id and r.production_person_id=p.id);
    if exists (
      select 1 from (select distinct unnest(p_ids) id) a
      where array(select r.production_person_id from public.store_asset_production_people r
                  where r.store_asset_id=a.id order by r.production_person_id)
        is distinct from array(select distinct id from unnest(p_person_ids) ids(id) order by id)
    ) then
      raise exception 'Production people update incomplete';
    end if;
  end if;
  if p_tag_ids is not null then
    delete from public.store_asset_tags r where r.store_asset_id=any(p_ids) and not (r.tag_id=any(p_tag_ids));
    insert into public.store_asset_tags(store_asset_id,tag_id)
      select a.id,t.id from (select distinct unnest(p_ids) id) a
      cross join (select distinct unnest(p_tag_ids) id) t
      on conflict do nothing;
    if exists (
      select 1 from (select distinct unnest(p_ids) id) a
      where array(select r.tag_id from public.store_asset_tags r
                  where r.store_asset_id=a.id order by r.tag_id)
        is distinct from array(select distinct id from unnest(p_tag_ids) ids(id) order by id)
    ) then
      raise exception 'Store tag update incomplete';
    end if;
  end if;
  return total;
end $$;

revoke all on function public.batch_edit_store_assets(uuid,boolean,uuid,uuid[],uuid,boolean,uuid,text,uuid[],uuid[])
 from public,anon,authenticated,service_role;
grant execute on function public.batch_edit_store_assets(uuid,boolean,uuid,uuid[],uuid,boolean,uuid,text,uuid[],uuid[])
 to authenticated;
commit;
