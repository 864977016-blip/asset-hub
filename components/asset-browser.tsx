"use client";
import Link from "next/link";
import { ProductionHandover } from "./production-handover";
import { ParentSelector } from "./parent-selector";
import { ProductTagCreate, ProductTagEditor } from "./product-tag-create";
import { BatchAssetBar } from "./store-batch";
import { useTeam } from "./team-context";
import { AssetCommands } from "./asset-commands";
import { useCanManage } from "./team-context";
import { useStoreUpload } from "./image-upload-forms";
import { StoreSelector } from "@/components/store-selector";
import { AssetImage } from "@/components/asset-image";
import { sharedStoreLabel, filterSharedByStore, workstationStoreOptions, filterWorkstationByStore } from "@/lib/shared-workstation-filters";
import { arrayOrEmpty } from "@/lib/relation-values";

import { TagStrip } from "@/components/tag-tools";
import { filterClass, tagChipClass } from "@/components/tag-filter";
import { filterStoreAssetsByProductType } from "@/lib/asset-filters";
import { memo, useCallback, useEffect, useMemo, useState } from "react";
import { updateSharedAsset, updateStoreAsset } from "@/app/actions";
import { AssetDetailModal, DetailField, ProductionPersonSelector, assetCategories, savedTime } from "@/components/asset-detail-modal";
import type { AssetDetail, Tag, Workstation, StoreOption, ParentProduct, ProductTag, ProductionPerson } from "@/lib/types";

type Props = { item: AssetDetail; tags: Tag[]; workstations: Workstation[]; people: ProductionPerson[]; onClose: () => void; stores?: StoreOption[]; currentStore?: StoreOption; parents?: ParentProduct[] };
function AssetFields({ item, parent, onNavigate }: { item: AssetDetail; parent?: Pick<ParentProduct,"name"|"tags">; onNavigate?:()=>void }) {
  if(item.kind==="store")return <><DetailField label="分类">{assetCategories.find(([value]) => value === item.assetCategory)?.[1] || "其他"}</DetailField><DetailField label="父体">{item.store?.id&&(!item.parentProductId||parent?.name)?<Link className="text-orange-brand underline-offset-4 hover:underline focus-visible:underline" href={`/stores/${encodeURIComponent(item.store.id)}?mode=parents&parent=${encodeURIComponent(item.parentProductId||"unclassified")}`} onNavigate={onNavigate}>{parent?.name||"未归类"}</Link>:parent?.name||"未归类"}</DetailField><DetailField label="标签">{parent?.tags.map(tag=>tag.name).join("、")||"—"}</DetailField><DetailField label="制作人员">{arrayOrEmpty(item.productionPeople).map(value => value.name).join("、") || "未指定"}</DetailField><DetailField label="所属店铺">{item.store?.name || "未记录"}</DetailField></>;
  return <><DetailField label="所属店铺">{sharedStoreLabel(item)}</DetailField><DetailField label="制作人员">{arrayOrEmpty(item.productionPeople).map(value => value.name).join("、") || "未指定"}</DetailField><DetailField label="备注"><p className="whitespace-pre-wrap break-words">{item.note || "未记录"}</p></DetailField><DetailField label="保存时间">{savedTime(item.createdAt)}</DetailField></>;
}
export function SharedAssetDetail({ item, stores = [], workstations, people, currentStore, onClose }: Props) {
  return <AssetDetailModal canEdit={useCanManage(item.createdBy)} actions={<AssetCommands kind="shared" item={item} stores={stores} workstations={workstations} currentStore={currentStore} onClose={onClose}/>} title="共享素材详情" image={item.image} onClose={onClose} onSave={form => updateSharedAsset(item.id, form)} success="共享素材已更新" editor={<><StoreSelector stores={stores} selected={item.stores} /><ProductionPersonSelector people={people} selected={item.productionPeople}/>{arrayOrEmpty(item.workstations).map(value=><input key={value.id} type="hidden" name="workstation_ids" value={value.id}/>)}<label className="block text-sm font-medium">备注（可选）<textarea name="description" defaultValue={item.note || ""} placeholder="添加团队内部备注…" rows={4} className="mt-2 w-full rounded-xl border p-3 text-sm" /></label></>}><AssetFields item={item} /></AssetDetailModal>;
}
export function StoreAssetDetail({ item, tags, workstations, people, stores=[], parents, onClose }: Props) {
  const parent=parents?.find(value=>value.id===item.parentProductId)??item.parentProduct??undefined;
  return <AssetDetailModal canEdit={useCanManage(item.createdBy)} actions={<AssetCommands kind="store" item={item} stores={stores} workstations={workstations} onClose={onClose}/>} title="店铺素材详情" image={item.image} onClose={onClose} onSave={form => updateStoreAsset(item.id, form)} success="素材已更新" editor={<><label className="block text-sm font-medium">分类<select name="category" defaultValue={item.assetCategory || "other"} className="mt-2 w-full rounded-xl border p-3">{assetCategories.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><ParentSelector storeId={item.store?.id} selected={item.parentProductId} options={parents} showTag/><ProductionPersonSelector people={people} selected={item.productionPeople}/>{arrayOrEmpty(item.workstations).map(value=><input key={value.id} type="hidden" name="workstation_ids" value={value.id}/>)}</>}><AssetFields item={item} parent={parent} onNavigate={onClose}/></AssetDetailModal>;
}
const assetKey=(item:AssetDetail,kind:string)=>(item.kind||kind)+":"+item.id;
const AssetWall=memo(function AssetWall({items,kind,batch,chosen,onOpen,canManage}:{items:AssetDetail[];kind:"shared"|"store"|"workstation";batch:boolean;chosen:string[];onOpen:(key:string)=>void;canManage:(item:AssetDetail)=>boolean}){
 return <section className="asset-masonry">{items.map(item=>{
  const shared=(item.kind||kind)==="shared";
  const label=shared?kind!=="shared"?"共享":sharedStoreLabel(item):kind==="workstation"?item.store?.name||"历史店铺（信息不可见）":assetCategories.find(([value])=>value===item.assetCategory)?.[1]||"其他";
  const manageable=canManage(item),selected=chosen.includes(kind==="store"?item.id:assetKey(item,kind));
  return <button type="button" key={assetKey(item,kind)} data-asset-id={item.id} data-asset-kind={item.kind||kind} onClick={()=>{if(batch){if(manageable)onOpen(kind==="store"?item.id:assetKey(item,kind));return}onOpen(assetKey(item,kind))}} aria-label={"查看"+label+"详情"} aria-pressed={batch?selected:undefined} disabled={batch&&!manageable} className={`asset-card group ${selected?"ring-2 ring-orange-brand":""} ${batch&&!manageable?"opacity-50":""}`}><AssetImage src={item.image} alt={label} className="block h-auto w-full rounded-xl" placeholderClassName="min-h-32 w-full rounded-xl"/><span className="absolute bottom-2 left-2 rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-sm">{label}</span>{batch&&manageable&&<span aria-hidden className={`absolute right-2 top-2 grid h-6 w-6 place-items-center rounded-full border-2 border-white shadow ${selected?"bg-orange-brand":"bg-black/35"}`}>{selected&&<span className="h-2 w-2 rounded-full bg-white"/>}</span>}</button>;
 })}</section>;
});
export function AssetBrowser({ assets, tags, workstations, people = [], stores = [], kind, currentStore, initialTag = "", parents = [], productTags = [], parentOnly = false, emptyMessage, parentScope, totalCount, handoverSource }: { parentScope?:{id:string|null}; totalCount?:number; handoverSource?:ProductionPerson; parents?:ParentProduct[]; productTags?:ProductTag[]; parentOnly?:boolean; emptyMessage?:string; assets: AssetDetail[]; tags: Tag[]; workstations: Workstation[]; people?: ProductionPerson[]; stores?: StoreOption[]; kind: "shared" | "store" | "workstation"; currentStore?: StoreOption; initialTag?: string }) {
  const {profile}=useTeam();
  const [batch,setBatch]=useState(false),[chosen,setChosen]=useState<string[]>([]);
  const [handoverIds,setHandoverIds]=useState<string[]|null>(null);
  const [handoverResult,setHandoverResult]=useState("");
  const canHandover=Boolean(handoverSource&&profile.role==="admin");
  const manageable=useCallback((item:AssetDetail)=>canHandover||item.kind!=="shared"&&(profile.role==="admin"||Boolean(item.createdBy&&profile.id===item.createdBy)),[canHandover,profile.id,profile.role]);
  useEffect(()=>{setChosen([])},[assets]);
  assets = arrayOrEmpty(assets);
  stores = arrayOrEmpty(stores);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [category, setCategory] = useState("all");
  const upload = useStoreUpload();
  const [extraProductTags,setExtraProductTags]=useState<ProductTag[]>([]);
  const allProductTags=[...new Map([...arrayOrEmpty(productTags),...extraProductTags].map(tag=>[tag.id,tag])).values()];
  const [selectedProductTag, setSelectedProductTag] = useState(productTags.some(tag=>tag.id===initialTag)?initialTag:"");
  const [storeFilter, setStoreFilter] = useState("all");
  const selected = assets.find(item => assetKey(item,kind) === selectedKey);
  const workstationStores = useMemo(()=>workstationStoreOptions(assets),[assets]);
  // A filter may disappear after an asset is moved to another workstation.
  const options = kind === "workstation" ? workstationStores : stores;
  const activeFilter = ["all", "shared", "general"].includes(storeFilter) || options.some(store => store.id === storeFilter) ? storeFilter : "all";
  const visible = useMemo(()=>kind === "store" ? filterStoreAssetsByProductType(assets, category, selectedProductTag, parents) : kind === "shared" ? filterSharedByStore(assets, activeFilter) : filterWorkstationByStore(assets, activeFilter),[activeFilter,assets,category,kind,parents,selectedProductTag]);
  const openAsset=useCallback((key:string)=>{if(batch&&(kind==="store"||canHandover)){setChosen(ids=>ids.includes(key)?ids.filter(id=>id!==key):ids.length<100?[...ids,key]:ids);return}setSelectedKey(key)},[batch,kind,canHandover]);
  const Detail = (selected?.kind || kind) === "shared" ? SharedAssetDetail : StoreAssetDetail;
  return <div className="w-full min-w-0">
    {kind === "store" && <><div className="mb-3 flex min-w-0 items-center justify-between gap-3"><nav aria-label="分类筛选" className="flex min-w-0 gap-5 overflow-x-auto text-sm">{[["all", "全部"], ...assetCategories.slice(0,3), ...(parentOnly?[]:[["shared", "共享素材"]]), assetCategories[3]].map(([value, label]) => <button type="button" key={value} aria-pressed={category === value} onClick={() => { setCategory(value); if(parentScope)setChosen([]); upload?.setCategory(value); if(value==="shared")setSelectedProductTag(""); }} className={`shrink-0 rounded-md px-2.5 py-1.5 transition ${category===value?"bg-orange-brand/10 font-medium text-orange-brand":"text-zinc-500 hover:text-ink"}`}>{label}</button>)}</nav>{totalCount!==undefined&&<span className="shrink-0 text-xs text-zinc-500">共 {totalCount} 项<span className="hidden sm:inline">可用素材</span></span>}</div>{!parentOnly&&category!=="shared"&&<div aria-label="产品类型筛选" className="mb-3 flex min-w-0 items-center gap-3"><span className="shrink-0 text-sm text-zinc-500">标签：</span><div className="min-w-0 flex-1"><TagStrip><button type="button" aria-pressed={!selectedProductTag} className={tagChipClass(!selectedProductTag)} onClick={()=>setSelectedProductTag("")}>全部</button>{allProductTags.map(tag=><button type="button" key={tag.id} title={tag.name} aria-pressed={selectedProductTag===tag.id} className={tagChipClass(selectedProductTag===tag.id)+" max-w-56 truncate"} onClick={()=>setSelectedProductTag(tag.id)}>{tag.name}</button>)}<ProductTagCreate onCreated={tag=>{setExtraProductTags(items=>[...items,tag]);setSelectedProductTag(tag.id)}}/></TagStrip></div><ProductTagEditor tags={allProductTags} onSaved={()=>{setExtraProductTags([]);setSelectedProductTag("")}}/></div>}</>}
    {kind === "shared" && <nav aria-label="所属店铺筛选" className="mb-7 flex flex-wrap gap-2">{[{ id: "all", name: "全部" }, ...stores, { id: "general", name: "通用素材" }].map(option => <button type="button" key={option.id} aria-pressed={activeFilter === option.id} onClick={() => setStoreFilter(option.id)} className={filterClass(activeFilter === option.id)}>{option.name}</button>)}</nav>}
    {kind === "workstation" && <><p aria-live="polite" className="mb-5 text-sm text-zinc-500">共 {visible.length} 项素材</p><nav aria-label="所属店铺筛选" className="mb-7 flex flex-wrap gap-2">{[{ id: "all", name: "全部" }, ...workstationStores, { id: "shared", name: "共享素材" }].map(option => <button type="button" key={option.id} aria-pressed={activeFilter === option.id} onClick={() => setStoreFilter(option.id)} className={filterClass(activeFilter === option.id)}>{option.name} ({filterWorkstationByStore(assets, option.id).length})</button>)}</nav></>}
    {!visible.length && <p className="rounded-xl border border-dashed border-zinc-300 py-16 text-center text-zinc-500">{kind === "workstation" && !assets.length ? emptyMessage || "这台工作站暂时没有关联素材。" : category === "shared" ? "还没有关联的共享素材。" : !assets.length ? kind === "shared" ? "还没有共享素材。" : "还没有素材，上传第一张店铺素材开始整理。" : "暂无符合条件的素材"}</p>}
    {kind==="store"&&currentStore&&(!parentOnly||parentScope)&&<BatchAssetBar people={people} tags={tags} parentScope={parentScope} stores={stores} storeId={currentStore.id} parents={parents} active={batch} selected={chosen} eligible={visible.filter(manageable).map(a=>a.id)} onSelect={setChosen} onActive={value=>{setBatch(value);setChosen([])}}/>}
    {canHandover&&visible.length>0&&<div className="mb-4 flex flex-wrap gap-3"><button type="button" className="round-button" onClick={()=>{setBatch(!batch);setChosen([]);}}>{batch?"退出多选":"多选素材"}</button>{batch&&<button type="button" className="round-button border-orange-brand bg-orange-brand text-white" disabled={!chosen.length} onClick={()=>setHandoverIds([...chosen].sort())}>转移制作人员（{chosen.length}）</button>}</div>}
    {handoverResult&&<p role="status" className="mb-4 text-sm">{handoverResult}</p>}
    {canHandover&&handoverSource&&handoverIds&&<ProductionHandover source={handoverSource} people={people} selected={handoverIds} onClose={()=>setHandoverIds(null)} onSaved={count=>{setHandoverResult("已交接 "+count+" 张素材");setHandoverIds(null);setChosen([]);setBatch(false);}}/>}
    <AssetWall items={visible} kind={kind} batch={batch} chosen={chosen} onOpen={openAsset} canManage={manageable}/>
    {selected && <Detail key={assetKey(selected,kind)} item={selected} tags={tags} workstations={workstations} people={people} stores={stores} currentStore={currentStore} parents={parents} onClose={() => setSelectedKey(null)} />}
  </div>;
}
