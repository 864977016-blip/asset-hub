begin;

-- These helpers elevate only the necessary read and row lock, never asset writes.
create function public.lock_active_asset_destination(p_store uuid)
returns void language plpgsql security definer set search_path = '' set lock_timeout = '3s' as $$
begin
  if public.is_active_member() is not true then raise exception 'permission denied' using errcode='42501'; end if;
  perform 1 from public.stores where id=p_store and archived_at is null for share;
  if not found then raise exception 'Target store unavailable'; end if;
end $$;

create function public.count_all_parent_assets_for_delete(p_parent uuid)
returns integer language plpgsql security definer set search_path = '' as $$
begin
  if public.is_active_member() is not true or not exists(
    select 1 from public.parent_products where id=p_parent and (created_by=auth.uid() or public.is_admin())
  ) then raise exception 'permission denied' using errcode='42501'; end if;
  return (select count(*) from public.store_assets where parent_product_id=p_parent);
end $$;

revoke all on function public.lock_active_asset_destination(uuid),
 public.count_all_parent_assets_for_delete(uuid) from public,anon,authenticated,service_role;
grant execute on function public.lock_active_asset_destination(uuid),
 public.count_all_parent_assets_for_delete(uuid) to authenticated;


create function public.batch_reassign_parent_assets(
  p_store uuid, p_source_parent uuid, p_ids uuid[], p_target_store uuid,
  p_change_parent boolean, p_target_parent uuid, p_category text, p_delete boolean
) returns integer language plpgsql security invoker set search_path = '' set lock_timeout = '3s' as $$
declare
  ids uuid[];
  total integer;
  updated integer;
  target_store uuid := coalesce(p_target_store,p_store);
  asset_id uuid;
begin
  if public.is_active_member() is not true then raise exception 'permission denied' using errcode='42501'; end if;
  if p_store is null or p_change_parent is null or p_delete is null or cardinality(p_ids)>100
      or array_position(p_ids,null::uuid) is not null then raise exception 'Invalid selection'; end if;
  select array_agg(distinct x) into ids from unnest(p_ids) x;
  total := coalesce(cardinality(ids),0);
  if total=0 then raise exception 'Select assets first'; end if;
  perform 1 from public.store_assets where id=any(ids) order by id for update;
  if (select count(*) from public.store_assets where id=any(ids) and store_id=p_store
      and parent_product_id is not distinct from p_source_parent
      and (created_by=auth.uid() or public.is_admin()))<>total then
    raise exception 'Selection changed or permission denied' using errcode='42501';
  end if;

  if p_delete then
    foreach asset_id in array ids loop perform public.v1_delete_asset('store',asset_id,null); end loop;
    if exists(select 1 from public.store_assets where id=any(ids)) then
      raise exception 'Not all selected assets were deleted';
    end if;
    return total;
  end if;
  if target_store<>p_store and not p_change_parent then raise exception 'Confirm target parent'; end if;
  if target_store<>p_store then
    perform public.lock_active_asset_destination(target_store);
  end if;
  if p_change_parent and p_target_parent is not null and not exists(
    select 1 from public.parent_products where id=p_target_parent and store_id=target_store
  ) then raise exception 'Invalid target parent'; end if;
  if p_category is not null and p_category not in ('main','scene','a_plus','other') then raise exception 'Invalid category'; end if;

  -- store_tags is a global vocabulary; its FK remains valid across stores.
  update public.store_assets set store_id=target_store,
    parent_product_id=case when p_change_parent then p_target_parent else parent_product_id end,
    asset_category=coalesce(p_category,asset_category)
  where id=any(ids);
  get diagnostics updated = row_count;
  if updated<>total then raise exception 'Not all assets updated'; end if;
  return total;
end $$;

create function public.delete_parent_with_assets(p_parent uuid,p_expected_count integer)
returns integer language plpgsql security invoker set search_path = '' set lock_timeout = '3s' as $$
declare ids uuid[]; asset_id uuid; total integer;
begin
  if public.is_active_member() is not true then raise exception 'permission denied' using errcode='42501'; end if;
  perform 1 from public.parent_products where id=p_parent and
    (created_by=auth.uid() or public.is_admin()) for update;
  if not found then raise exception 'permission denied' using errcode='42501'; end if;
  select array_agg(id) into ids from (
    select id from public.store_assets where parent_product_id=p_parent order by id for update nowait
  ) locked;
  total := coalesce(cardinality(ids),0);
  if p_expected_count is distinct from total or total<>public.count_all_parent_assets_for_delete(p_parent) then
    raise exception 'Parent assets changed or not all assets are visible';
  end if;
  if exists(select 1 from public.store_assets where id=any(ids)
    and created_by is distinct from auth.uid() and not public.is_admin()) then
    raise exception 'permission denied' using errcode='42501';
  end if;
  foreach asset_id in array coalesce(ids,'{}'::uuid[]) loop
    perform public.v1_delete_asset('store',asset_id,null);
  end loop;
  if public.count_all_parent_assets_for_delete(p_parent)<>0 then
    raise exception 'Not all parent assets were deleted';
  end if;
  perform public.v4_delete_parent(p_parent);
  if exists(select 1 from public.parent_products where id=p_parent) then raise exception 'Parent was not deleted'; end if;
  return total;
end $$;

revoke all on function public.batch_reassign_parent_assets(uuid,uuid,uuid[],uuid,boolean,uuid,text,boolean),
 public.delete_parent_with_assets(uuid,integer) from public,anon,authenticated;
grant execute on function public.batch_reassign_parent_assets(uuid,uuid,uuid[],uuid,boolean,uuid,text,boolean),
 public.delete_parent_with_assets(uuid,integer) to authenticated;

commit;
