"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { handoverAssets, handoverCounts } from "@/app/production-handover";
import type { ProductionPerson } from "@/lib/types";

export function ProductionHandover({source,people,selected,onClose,onSaved}:{source:ProductionPerson;people:ProductionPerson[];selected?:string[];onClose:()=>void;onSaved:(count:number)=>void}) {
  const dialog=useRef<HTMLDialogElement>(null);
  const busy=useRef(false);
  const request=useRef<{key:string;id:string}|null>(null);
  const router=useRouter();
  const [scope,setScope]=useState<"all"|"store"|"shared">("all");
  const [counts,setCounts]=useState<{store:number;shared:number}|null>(null);
  const [pending,setPending]=useState(false);
  const [error,setError]=useState("");
  const [recipient,setRecipient]=useState("");
  const [disable,setDisable]=useState(false);
  useEffect(()=>{
    dialog.current?.showModal();
    let active=true;
    if(!selected) handoverCounts(source.id).then(result=>{
      if(active) {setCounts(result);if(!result)setError("无法读取素材数量，请关闭后重试。");}
    }).catch(()=>{if(active)setError("无法读取素材数量，请关闭后重试。");});
    return ()=>{active=false;};
  },[source.id,selected]);
  const count=selected?.length??(counts?(scope==="all"?counts.store+counts.shared:counts[scope]):null);
  return <dialog ref={dialog} aria-label="素材交接" onCancel={event=>{event.preventDefault();if(!busy.current)onClose();}} className="m-auto w-[calc(100%_-_2rem)] max-w-md rounded-2xl bg-white p-6 text-ink shadow-float backdrop:bg-black/40">
    <h2 className="text-xl font-bold">素材交接</h2>
    <p className="mt-3 text-sm">当前制作人员：{source.name}</p>
    <p className="mt-2 text-sm" aria-live="polite">待交接素材：{count===null?(error?"无法读取":"读取中…"):count+" 张"}</p>
    <form className="mt-5 space-y-4" onSubmit={async event=>{
      event.preventDefault();
      if(busy.current||!recipient||count===null)return;
      busy.current=true;setPending(true);setError("");
      try {
        const stop=Boolean(!selected&&scope==="all"&&disable);
        const key=JSON.stringify([recipient,scope,stop]);
        if(request.current?.key!==key)request.current={key,id:crypto.randomUUID()};
        const result=await handoverAssets(request.current.id,source.id,recipient,scope,selected??null,stop);
        if(result.error){setError(result.error);return;}
        onSaved(result.count??0);router.refresh();
      }catch{setError("交接未能确认，请重试。");}
      finally{busy.current=false;setPending(false);}
    }}>
      <label className="block text-sm">接收人员<select required disabled={pending} value={recipient} onChange={event=>setRecipient(event.target.value)} className="mt-2 w-full rounded-xl border p-3"><option value="">请选择</option>{people.filter(person=>person.id!==source.id&&!person.disabled_at).map(person=><option key={person.id} value={person.id}>{person.name}</option>)}</select></label>
      {selected?<p className="text-sm">交接范围：仅选中的素材</p>:<label className="block text-sm">交接范围<select disabled={pending} value={scope} onChange={event=>setScope(event.target.value as typeof scope)} className="mt-2 w-full rounded-xl border p-3"><option value="all">全部素材</option><option value="store">仅店铺素材</option><option value="shared">仅共享素材</option></select></label>}
      {!selected&&scope==="all"&&!source.disabled_at&&<label className="flex gap-2 text-sm"><input disabled={pending} type="checkbox" checked={disable} onChange={event=>setDisable(event.target.checked)}/>全部交接完成后停用原制作人员</label>}
      {error&&<p role="alert" className="text-sm text-red-600">{error}</p>}
      <div className="flex justify-end gap-3"><button type="button" disabled={pending} className="round-button" onClick={onClose}>取消</button><button disabled={pending||!recipient||count===null||(count===0&&!(!selected&&scope==="all"&&disable))} className="round-button border-orange-brand bg-orange-brand text-white">{pending?"交接中…":"确认交接"}</button></div>
    </form>
  </dialog>;
}
