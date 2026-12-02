"use client";

import { useCallback, useEffect, useState } from "react";
import { Trash2 } from "lucide-react";

type Item={id:string;category:string;name:string;quantityOnHand:number;active:boolean};
type Supplier={id:string;name:string;category:"equipment"|"pin";url:string;active:boolean};
type Route={key:string;itemIds:string[];supplierIds:string[];accessoryIds?:string[];pinMethod?:"order"|"extract"};
type Plan={accessMethod:string;pinRequired:boolean;programmingRoutes:Route[];pinRoutes:Route[];accessories:string[]};
type Service="akl"|"add_key";
type EquipmentCategory="programmer_diagnostic"|"programming_accessory"|"pin_equipment";
const blankPlan=():Plan=>({accessMethod:"",pinRequired:false,programmingRoutes:[{key:"main",itemIds:[""],supplierIds:[],accessoryIds:[]}],pinRoutes:[],accessories:[]});
const stockUpdateChannel="mish-stock-updates";
export type EquipmentCompatibilityPayload={configs:Array<{serviceType:string;accessMethod:string;pinRequired:boolean}>;requirements:Array<{serviceType:string;phase:string;groupKey:string;stockItemId:string}>;pinSupplierRequirements:Array<{serviceType:string;groupKey:string;supplierId:string}>};

function payloadFromPlans(plans:Record<Service,Plan>):EquipmentCompatibilityPayload {
  const configs=(Object.entries(plans) as Array<[Service,Plan]>).filter(([,plan])=>plan.accessMethod).map(([serviceType,plan])=>({serviceType,accessMethod:plan.accessMethod,pinRequired:plan.pinRequired}));
  const requirements=(Object.entries(plans) as Array<[Service,Plan]>).flatMap(([serviceType,plan])=>[
    ...plan.programmingRoutes.flatMap(route=>[
      ...route.itemIds.slice(0,1).filter(Boolean).map(stockItemId=>({serviceType,phase:"key_programming",groupKey:route.key,stockItemId})),
      ...(route.accessoryIds??[]).filter(Boolean).map(stockItemId=>({serviceType,phase:"accessory",groupKey:route.key,stockItemId})),
    ]),
    ...plan.pinRoutes.flatMap(route=>route.itemIds.filter(Boolean).map(stockItemId=>({serviceType,phase:"pin_reading",groupKey:route.key,stockItemId}))),
  ]);
  const pinSupplierRequirements=(Object.entries(plans) as Array<[Service,Plan]>).flatMap(([serviceType,plan])=>plan.pinRoutes.flatMap(route=>route.supplierIds.filter(Boolean).map(supplierId=>({serviceType,groupKey:route.key,supplierId}))));
  return {configs,requirements,pinSupplierRequirements};
}

export default function EquipmentCompatibilityEditor({recordId,onDraftChange,jobMinutes,onJobMinutesChange}:{recordId?:string;onDraftChange?:(payload:EquipmentCompatibilityPayload)=>void;jobMinutes:Record<Service,number|null>;onJobMinutesChange:(service:Service,value:number|null)=>void}){
  const[items,setItems]=useState<Item[]>([]);const[suppliers,setSuppliers]=useState<Supplier[]>([]);const[plans,setPlans]=useState<Record<Service,Plan>>({akl:blankPlan(),add_key:blankPlan()});const[loading,setLoading]=useState(true);const[message,setMessage]=useState("");
  const load=useCallback(async()=>{const response=await fetch(recordId?`/api/admin/key-record-equipment/${recordId}`:"/api/admin/stock",{cache:"no-store"});const data=await response.json();if(!response.ok)throw new Error(data.error??"Unable to load equipment.");const next={akl:blankPlan(),add_key:blankPlan()};if(recordId){for(const config of data.configs??[]){if(config.serviceType in next){next[config.serviceType as Service].accessMethod=config.accessMethod;next[config.serviceType as Service].pinRequired=Boolean(config.pinRequired);}}for(const service of ["akl","add_key"] as Service[]){const lines=(data.requirements??[]).filter((line:{serviceType:string})=>line.serviceType===service);const online=(data.pinSupplierRequirements??[]).filter((line:{serviceType:string})=>line.serviceType===service);for(const phase of ["key_programming","pin_reading"]){const keys=new Set<string>([...lines.filter((line:{phase:string})=>line.phase===phase).map((line:{groupKey:string})=>line.groupKey),...(phase==="pin_reading"?online.map((line:{groupKey:string})=>line.groupKey):[])]);const sharedAccessories=lines.filter((line:{phase:string;groupKey:string})=>line.phase==="accessory"&&line.groupKey==="required").map((line:{stockItemId:string})=>line.stockItemId);const routes=[...keys].map(key=>{const supplierIds=phase==="pin_reading"?online.filter((line:{groupKey:string})=>line.groupKey===key).map((line:{supplierId:string})=>line.supplierId):[];return {key,itemIds:lines.filter((line:{phase:string;groupKey:string})=>line.phase===phase&&line.groupKey===key).map((line:{stockItemId:string})=>line.stockItemId),supplierIds,accessoryIds:phase==="key_programming"?[...new Set([...sharedAccessories,...lines.filter((line:{phase:string;groupKey:string})=>line.phase==="accessory"&&line.groupKey===key).map((line:{stockItemId:string})=>line.stockItemId)])]:[],pinMethod:phase==="pin_reading"?(supplierIds.length?"order":"extract"):undefined} as Route;});if(phase==="key_programming"&&routes.length)next[service].programmingRoutes=routes;else if(phase==="pin_reading")next[service].pinRoutes=routes;}}}setItems((data.items??[]).filter((item:Item)=>["programmer_diagnostic","programming_accessory"].includes(item.category)));setSuppliers(data.suppliers??[]);setPlans(next);setLoading(false);},[recordId]);
  const refreshStockItems=useCallback(async()=>{const response=await fetch("/api/admin/stock",{cache:"no-store"});const data=await response.json();if(!response.ok)throw new Error(data.error??"Unable to refresh equipment.");setItems((data.items??[]).filter((item:Item)=>["programmer_diagnostic","programming_accessory"].includes(item.category)));},[]);
  useEffect(()=>{const timer=window.setTimeout(()=>void load().catch(error=>{setMessage(error instanceof Error?error.message:"Unable to load equipment.");setLoading(false);}),0);return()=>window.clearTimeout(timer);},[load]);
  useEffect(()=>{
    const refresh=()=>void refreshStockItems().catch(error=>setMessage(error instanceof Error?error.message:"Unable to refresh equipment."));
    const storageListener=(event:StorageEvent)=>{if(event.key===stockUpdateChannel)refresh();};
    const channel="BroadcastChannel" in window?new BroadcastChannel(stockUpdateChannel):null;
    if(channel)channel.onmessage=refresh;
    window.addEventListener("storage",storageListener);
    window.addEventListener("focus",refresh);
    return()=>{channel?.close();window.removeEventListener("storage",storageListener);window.removeEventListener("focus",refresh);};
  },[refreshStockItems]);
  useEffect(()=>{if(!loading)onDraftChange?.(payloadFromPlans(plans));},[loading,onDraftChange,plans]);
  function setPlan(service:Service,plan:Plan){setPlans(current=>({...current,[service]:plan}));}
  async function createSupplier(name:string,url:string){const response=await fetch("/api/admin/stock",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"create_supplier",category:"pin",name,url})});const data=await response.json();if(!response.ok)throw new Error(data.error??"Unable to add supplier.");setSuppliers(current=>[...current.filter(item=>item.id!==data.supplier.id),data.supplier]);setMessage(`${data.supplier.name} added to the PIN supplier list.`);return data.supplier.id as string;}
  if(loading)return <section className="mt-5 rounded-2xl border bg-white p-5 text-sm text-slate-500">Loading equipment compatibility…</section>;
  return <section className="mt-5 rounded-2xl border border-slate-200 bg-white shadow-sm"><div className="border-b p-5 sm:p-6"><h2 className="text-lg font-bold">Equipment and compatibility</h2></div><div className="space-y-6 p-5 sm:p-6">{(["akl","add_key"] as Service[]).map(service=><ServiceEditor key={service} service={service} plan={plans[service]} jobMinutes={jobMinutes[service]} onJobMinutesChange={value=>onJobMinutesChange(service,value)} items={items} suppliers={suppliers} onChange={plan=>setPlan(service,plan)} onCreateSupplier={createSupplier}/>)}{message?<p className="text-sm font-semibold text-blue-700">{message}</p>:null}</div></section>;
}

function ServiceEditor({service,plan,jobMinutes,onJobMinutesChange,items,suppliers,onChange,onCreateSupplier}:{service:Service;plan:Plan;jobMinutes:number|null;onJobMinutesChange:(value:number|null)=>void;items:Item[];suppliers:Supplier[];onChange:(plan:Plan)=>void;onCreateSupplier:(name:string,url:string)=>Promise<string>}){
  const programmers=items.filter(item=>item.category==="programmer_diagnostic"&&item.active);
  const accessories=items.filter(item=>item.category==="programming_accessory"&&item.active);
  const pinEquipment=items.filter(item=>["programmer_diagnostic","programming_accessory"].includes(item.category)&&item.active);
  return <article className="rounded-2xl border border-slate-200">
    <div className="border-b bg-slate-50 p-4"><h3 className="text-lg font-extrabold">{service==="akl"?"All keys lost (AKL)":"Add key"}</h3></div>
    <div className="space-y-5 p-4">
      <label className="block text-sm font-bold text-slate-700">Job time (minutes)<input type="number" min={1} max={480} value={jobMinutes ?? ""} onChange={event=>onJobMinutesChange(event.target.value ? Number(event.target.value) : null)} placeholder="e.g. 60" className="mt-2 h-11 w-full rounded-xl border bg-white px-3 font-normal" /></label>
      <label className="block text-sm font-bold text-slate-700">Programming method<select value={plan.accessMethod} onChange={event=>onChange({...plan,accessMethod:event.target.value})} className="mt-2 h-11 w-full rounded-xl border bg-white px-3 font-normal"><option value="">Select method</option><option value="obd">OBD</option><option value="eeprom">EEPROM</option><option value="both">Both OBD and EEPROM</option></select></label>
      <ProgrammingOptionsEditor options={plan.programmingRoutes} programmers={programmers} accessories={accessories} onChange={programmingRoutes=>onChange({...plan,programmingRoutes})}/>
      <div>
        <label className="block text-sm font-extrabold">Pin Code Required?<select value={plan.pinRequired?"yes":"no"} onChange={event=>onChange({...plan,pinRequired:event.target.value==="yes"})} className="mt-2 h-11 w-full rounded-xl border bg-white px-3 font-normal"><option value="no">No</option><option value="yes">Yes</option></select></label>
        {plan.pinRequired?<div className="mt-4"><PinRoutesEditor routes={plan.pinRoutes} items={pinEquipment} suppliers={suppliers.filter(supplier=>supplier.active&&supplier.category==="pin")} onChange={pinRoutes=>onChange({...plan,pinRoutes})} onCreateSupplier={onCreateSupplier}/></div>:null}
      </div>
    </div>
  </article>;
}

function ProgrammingOptionsEditor({options,programmers,accessories,onChange}:{options:Route[];programmers:Item[];accessories:Item[];onChange:(options:Route[])=>void}){
  return <div>
    <h4 className="text-sm font-extrabold">Key programming *</h4>
    <div className="mt-3 space-y-3">{options.map((option,index)=>{
      const accessoryIds=option.accessoryIds??[];
      return <div key={option.key} className="rounded-xl border border-blue-100 bg-blue-50/50 p-3">
        <div className="mb-2 flex items-center justify-between gap-3"><span className="text-xs font-extrabold uppercase tracking-wide text-blue-800">Route {index+1}</span>{index>0?<button type="button" onClick={()=>onChange(options.filter(entry=>entry.key!==option.key))} className="text-xs font-bold text-red-600">Remove programmer</button>:null}</div>
        <label className="block text-xs font-bold text-slate-700">Main programmer<div className="mt-1"><EquipmentSelect value={option.itemIds[0]??""} items={programmers} category="programmer_diagnostic" onChange={value=>onChange(options.map(entry=>entry.key===option.key?{...entry,itemIds:[value]}:entry))}/></div></label>
        <div className="mt-3 space-y-2">{accessoryIds.map((accessoryId,accessoryIndex)=><div key={`${option.key}-accessory-${accessoryIndex}`} className="flex items-center gap-2"><EquipmentSelect value={accessoryId} items={accessories} category="programming_accessory" onChange={value=>onChange(options.map(entry=>entry.key===option.key?{...entry,accessoryIds:accessoryIds.map((item,n)=>n===accessoryIndex?value:item)}:entry))}/><button type="button" aria-label="Remove required accessory" onClick={()=>onChange(options.map(entry=>entry.key===option.key?{...entry,accessoryIds:accessoryIds.filter((_,n)=>n!==accessoryIndex)}:entry))} className="rounded-xl border bg-white px-3 py-3 text-red-600"><Trash2 className="h-4 w-4"/></button></div>)}</div>
        <button type="button" onClick={()=>onChange(options.map(entry=>entry.key===option.key?{...entry,accessoryIds:[...accessoryIds,""]}:entry))} className="mt-2 text-xs font-bold text-blue-700">Add required accessory</button>
      </div>;
    })}</div>
    <button type="button" onClick={()=>onChange([...options,{key:crypto.randomUUID(),itemIds:[""],supplierIds:[],accessoryIds:[]}])} className="mt-2 rounded-lg border px-3 py-2 text-sm font-bold">Add other compatible programmer</button>
  </div>;
}

function PinRoutesEditor({routes,items,suppliers,onChange,onCreateSupplier}:{routes:Route[];items:Item[];suppliers:Supplier[];onChange:(routes:Route[])=>void;onCreateSupplier:(name:string,url:string)=>Promise<string>}){
  return <div><h4 className="text-sm font-extrabold">PIN code source *</h4><div className="mt-3 space-y-3">{routes.map((route,routeIndex)=><div key={route.key} className="rounded-xl border border-blue-100 bg-blue-50/50 p-3">
    <div className="mb-3 flex items-center justify-between"><span className="text-xs font-extrabold uppercase tracking-wide text-blue-800">Option {routeIndex+1}</span><button type="button" onClick={()=>onChange(routes.filter(entry=>entry.key!==route.key))} className="text-xs font-bold text-red-600">Remove option</button></div>
    <label className="block text-xs font-bold text-slate-700">How will you get the PIN?<select value={route.pinMethod??""} onChange={event=>{const pinMethod=event.target.value as "order"|"extract";onChange(routes.map(entry=>entry.key===route.key?{...entry,pinMethod,itemIds:pinMethod==="extract"?[""]:[],supplierIds:pinMethod==="order"?[""]:[]}:entry));}} className="mt-1 h-11 w-full rounded-xl border bg-white px-3 text-sm font-normal"><option value="">Select method</option><option value="order">Order PIN</option><option value="extract">Extract PIN</option></select></label>
    {route.pinMethod==="order"?<div className="mt-3"><SupplierSelect value={route.supplierIds[0]??""} suppliers={suppliers} onChange={value=>onChange(routes.map(entry=>entry.key===route.key?{...entry,supplierIds:[value]}:entry))} onCreate={onCreateSupplier}/></div>:null}
    {route.pinMethod==="extract"?<div className="mt-3 space-y-2">{route.itemIds.map((itemId,itemIndex)=><div key={`item-${itemIndex}`} className="flex items-center gap-2"><EquipmentSelect value={itemId} items={items} category="pin_equipment" onChange={value=>onChange(routes.map(entry=>entry.key===route.key?{...entry,itemIds:entry.itemIds.map((item,n)=>n===itemIndex?value:item)}:entry))}/>{itemIndex>0?<button type="button" aria-label="Remove extraction equipment" onClick={()=>onChange(routes.map(entry=>entry.key===route.key?{...entry,itemIds:entry.itemIds.filter((_,n)=>n!==itemIndex)}:entry))} className="rounded-xl border bg-white px-3 py-3 text-red-600"><Trash2 className="h-4 w-4"/></button>:null}</div>)}<button type="button" onClick={()=>onChange(routes.map(entry=>entry.key===route.key?{...entry,itemIds:[...entry.itemIds,""]}:entry))} className="text-xs font-bold text-blue-700">Add extraction equipment</button></div>:null}
  </div>)}</div><button type="button" onClick={()=>onChange([...routes,{key:crypto.randomUUID(),itemIds:[],supplierIds:[]}])} className="mt-2 rounded-lg border px-3 py-2 text-sm font-bold">Add {routes.length?"another PIN option":"PIN option"}</button></div>;
}

function EquipmentSelect({value,items,category,onChange}:{value:string;items:Item[];category:EquipmentCategory;onChange:(value:string)=>void}){
  const isProgrammer=category==="programmer_diagnostic";
  const isCombined=category==="pin_equipment";
  function select(nextValue:string){
    if(!nextValue.startsWith("__add")){onChange(nextValue);return;}
    const addCategory=nextValue==="__add_accessory"?"programming_accessory":"programmer_diagnostic";
    window.open(`/stock-control?addCategory=${isCombined?addCategory:category}#add-product`,"_blank","noopener,noreferrer");
  }
  return <select value={value} onChange={event=>select(event.target.value)} className="min-w-0 flex-1 rounded-xl border bg-white px-3 py-3 text-sm"><option value="">{isCombined?"Select programmer or programming accessory":isProgrammer?"Select programmer":"Select programming accessory"}</option>{isCombined?<><optgroup label="Programmers">{items.filter(item=>item.category==="programmer_diagnostic").map(item=><option key={item.id} value={item.id}>{item.name} · {item.quantityOnHand} in stock</option>)}</optgroup><optgroup label="Programming accessories">{items.filter(item=>item.category==="programming_accessory").map(item=><option key={item.id} value={item.id}>{item.name} · {item.quantityOnHand} in stock</option>)}</optgroup><option value="__add_programmer">+ Add new programmer</option><option value="__add_accessory">+ Add new programming accessory</option></>:<>{items.map(item=><option key={item.id} value={item.id}>{item.name} · {item.quantityOnHand} in stock</option>)}<option value="__add">+ {isProgrammer?"Add new programmer":"Add new programming accessory"}</option></>}</select>;
}

function SupplierSelect({value,suppliers,onChange,onCreate}:{value:string;suppliers:Supplier[];onChange:(value:string)=>void;onCreate:(name:string,url:string)=>Promise<string>}){
  const[adding,setAdding]=useState(false);const[name,setName]=useState("");const[url,setUrl]=useState("");const[busy,setBusy]=useState(false);const[error,setError]=useState("");
  async function add(){setBusy(true);setError("");try{const id=await onCreate(name.trim(),url.trim());onChange(id);setAdding(false);setName("");setUrl("");}catch(value){setError(value instanceof Error?value.message:"Unable to add supplier.");}finally{setBusy(false);}}
  if(adding)return <div className="min-w-0 flex-1"><div className="grid gap-2 sm:grid-cols-2"><input value={name} onChange={event=>setName(event.target.value)} placeholder="Supplier name" className="rounded-xl border bg-white px-3"/><input type="url" value={url} onChange={event=>setUrl(event.target.value)} placeholder="https://supplier.co.uk" className="rounded-xl border bg-white px-3"/></div><div className="mt-2 flex gap-2"><button type="button" disabled={busy||!name.trim()||!url.trim()} onClick={add} className="rounded-xl bg-slate-900 px-3 py-2 text-sm font-bold text-white">Add supplier</button><button type="button" onClick={()=>setAdding(false)} className="rounded-xl border px-3">Cancel</button></div>{error?<p className="mt-1 text-xs text-red-600">{error}</p>:null}</div>;
  return <select value={value} onChange={event=>event.target.value==="__add"?setAdding(true):onChange(event.target.value)} className="min-w-0 flex-1 rounded-xl border bg-white px-3 py-3 text-sm"><option value="">Select PIN supplier</option>{suppliers.map(supplier=><option key={supplier.id} value={supplier.id}>{supplier.name}</option>)}<option value="__add">+ Add new PIN supplier</option></select>;
}
