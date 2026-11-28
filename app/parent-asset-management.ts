"use server";

import { after } from "next/server";
import { drainCleanup, refreshAssets, session } from "@/lib/action-utils";

export async function manageParentAssets(store:string,source:string|null,ids:string[],form:FormData,remove:boolean) {
  const {s}=await session();
  const parent=String(form.get("parent_product_id")||"");
  const {data,error}=await s.rpc("batch_reassign_parent_assets",{
    p_store:store,p_source_parent:source,p_ids:ids,
    p_target_store:form.get("store_id")||null,p_change_parent:parent!=="",
    p_target_parent:parent&&parent!=="none"?parent:null,p_category:form.get("category")||null,p_delete:remove,
  });
  if(error) throw new Error(error.code==="42501"?"素材归属已变化或你没有操作权限，请刷新后重试。":"操作未能确认，请刷新后检查。");
  refreshAssets();
  if(remove) after(drainCleanup);
  return Number(data);
}

export async function deleteParentAndAssets(parent:string,count:number) {
  const {s}=await session();
  const {error}=await s.rpc("delete_parent_with_assets",{p_parent:parent,p_expected_count:count});
  if(error) throw new Error(error.code==="42501"?"你没有权限删除父体或其中的素材。":"删除未能确认，请刷新后检查素材数量。");
  refreshAssets();
  after(drainCleanup);
}
