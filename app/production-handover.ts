"use server";
import { revalidatePath } from "next/cache";
import { session } from "@/lib/action-utils";

export async function handoverCounts(source:string) {
  const {s}=await session(true);
  const [store,shared]=await Promise.all([
    s.from("store_asset_production_people").select("store_asset_id",{count:"exact",head:true}).eq("production_person_id",source),
    s.from("shared_asset_production_people").select("shared_asset_id",{count:"exact",head:true}).eq("production_person_id",source),
  ]);
  if(store.error||shared.error||store.count===null||shared.count===null) return null;
  return {store:store.count,shared:shared.count};
}

export async function handoverAssets(request:string,source:string,recipient:string,scope:string,selected:string[]|null,disable:boolean) {
  const {s}=await session(true);
  const {data,error}=await s.rpc("handover_production_assets",{p_request:request,p_source:source,p_recipient:recipient,p_scope:scope,p_selected:selected,p_disable:disable});
  if(error) return {error:error.code==="55P03"?"有素材正在上传或编辑，请稍后重试。":error.message==="Selection changed; refresh and retry"?"选中的素材关联已变化，请刷新后重试。":error.message==="Source missing or recipient inactive"?"原人员不存在或接收人员已停用。":error.code==="42501"?"只有活跃管理员可以交接素材。":"交接未能确认，请重试。"};
  revalidatePath("/workstations");
  revalidatePath("/workstations/people/"+source);
  revalidatePath("/workstations/people/"+recipient);
  revalidatePath("/stores/[id]","page");
  revalidatePath("/shared");
  return {count:Number(data)};
}
