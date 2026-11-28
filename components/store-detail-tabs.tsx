import Link from "next/link";

export function StoreDetailTabs({storeId,parentMode}:{storeId:string;parentMode:boolean}) {
  return <nav aria-label="店铺内容" className="mb-5 flex gap-8 border-b border-zinc-200">
    {[{label:"素材",suffix:"",active:!parentMode},{label:"父体",suffix:"?mode=parents",active:parentMode}].map(tab=>
      <Link key={tab.label} href={`/stores/${storeId}${tab.suffix}`} aria-current={tab.active?"page":undefined} className={`-mb-px border-b-[3px] pb-2 text-lg font-semibold ${tab.active?"border-orange-brand text-orange-brand":"border-transparent text-zinc-700 hover:text-orange-brand"}`}>{tab.label}</Link>
    )}
  </nav>;
}
