"use client";
import { ParentSelector } from "./parent-selector";
import { editStoreAssetBatch, manageParentAssets } from "@/app/parent-asset-management";
import { ScopedTagEditor } from "./tag-tools";
import type { ProductionPerson, StoreOption, Tag } from "@/lib/types";
import {useState,useTransition} from "react";
import {batchStoreAssets} from "@/app/actions";
import {userError} from "@/lib/user-error";
import {Modal} from "./modal";
import {assetCategories, ProductionPersonSelector} from "./asset-detail-modal";
import {useToast} from "./toast";
export function BatchAssetBar({storeId,parents,active,selected,eligible,onSelect,onActive,parentScope,stores=[],people=[],tags=[]}:{storeId:string;parents:{id:string;name:string}[];active:boolean;selected:string[];eligible:string[];onSelect:(ids:string[])=>void;onActive:(value:boolean)=>void;parentScope?:{id:string|null};stores?:StoreOption[];people?:ProductionPerson[];tags?:Tag[]}){
 const [operation,setOperation]=useState(""),[error,setError]=useState(""),[pending,start]=useTransition(),toast=useToast();
 const [target,setTarget]=useState(storeId);
 const [changePeople,setChangePeople]=useState(false),[changeTags,setChangeTags]=useState(false);
 const operations=parentScope?[["edit","批量修改"],["delete","批量删除"]]:[["edit","批量修改"],["delete","批量删除"]];
 if(!active)return <div className="mb-3 flex justify-end"><button type="button" className="round-button" onClick={()=>onActive(true)}>批量管理</button></div>;
 return <><div className="sticky top-0 z-20 mb-3 flex flex-wrap items-center gap-2 rounded-xl border bg-white/95 p-3 text-sm"><span>已选择 {selected.length} 张{parentScope?"（最多100张）":""}</span><button type="button" className="round-button" onClick={()=>onSelect(eligible.slice(0,100))}>{eligible.length>100?"选择前100张可操作素材":"全选当前可操作素材"}</button><button type="button" className="round-button" onClick={()=>onSelect([])}>清空</button>{operations.map(([value,label])=><button type="button" key={value} disabled={!selected.length} className="round-button disabled:opacity-40" onClick={()=>{setTarget(storeId);setChangePeople(false);setChangeTags(false);setOperation(value);setError("")}}>{label}</button>)}<button type="button" className="round-button" onClick={()=>onActive(false)}>退出</button></div>{operation&&<Modal title={operations.find(x=>x[0]===operation)?.[1]||"批量管理"} onClose={()=>setOperation("")} pending={pending}><form onSubmit={e=>{e.preventDefault();start(async()=>{try{const form=new FormData(e.currentTarget);const count=operation==="edit"?await editStoreAssetBatch(storeId,parentScope,selected,form):parentScope?await manageParentAssets(storeId,parentScope.id,selected,form,operation==="delete"):await batchStoreAssets(storeId,selected,operation,String(form.get("value")||""),[]);onSelect([]);setOperation("");toast({message:`已更新 ${count} 张素材`})}catch(e){setError(userError(e,"批量操作失败，未对素材进行部分修改。"))}})}}><fieldset disabled={pending} className="space-y-4"><p>将处理已选择的 {selected.length} 张店铺素材。</p>{operation==="delete"&&<p className="text-red-600">确认删除这些素材？删除无法撤销，未被其他内容引用的图片将进入安全清理。</p>}{operation==="edit"&&<><label className="block text-sm">所属店铺<select name="store_id" value={target===storeId?"":target} onChange={e=>setTarget(e.target.value||storeId)} className="mt-2 w-full rounded-xl border p-3"><option value="">保持当前店铺</option>{stores.filter(store=>store.id!==storeId).map(store=><option value={store.id} key={store.id}>{store.name}</option>)}</select></label><ParentSelector key={target} storeId={target} options={target===storeId?parents:undefined} batch requireChoice={target!==storeId}/><label className="block text-sm">分类<select name="category" className="mt-2 w-full rounded-xl border p-3"><option value="">保持各素材原分类</option>{assetCategories.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
<label className="flex items-center gap-2 text-sm"><input type="checkbox" name="change_people" checked={changePeople} onChange={e=>setChangePeople(e.target.checked)}/>修改制作人员</label>
{changePeople&&<><ProductionPersonSelector people={people}/><p className="text-xs text-zinc-500">不选择人员会清空所选素材的制作人员。</p></>}
<label className="flex items-center gap-2 text-sm"><input type="checkbox" name="change_tags" checked={changeTags} onChange={e=>setChangeTags(e.target.checked)}/>修改素材标签</label>
{changeTags&&<><ScopedTagEditor tags={tags} scope="store" allowCreate={false}/><p className="text-xs text-zinc-500">不选择标签会清空所选素材的素材标签。父体产品标签保持不变。</p></>}
</>}</fieldset>{error&&<p role="alert" className="mt-4 text-red-600">{error}</p>}<div className="mt-5 flex justify-end gap-3"><button type="button" disabled={pending} className="round-button" onClick={()=>setOperation("")}>取消</button><button disabled={pending} className="round-button">{pending?"处理中…":"确认"}</button></div></form></Modal>}</>;
}
