import { asc, eq, or } from "drizzle-orm";
import { getDb } from "@/db";
import { keyRecordUniversalOptions, keyRecords, stockItems } from "@/db/schema";
import { getAdminApiSession, requestIsSameOrigin } from "@/lib/admin-auth";

export async function GET(_request:Request,{params}:{params:Promise<{id:string}>}){
  const auth=await getAdminApiSession();if(auth.response)return auth.response;
  const{id}=await params;const db=getDb();
  const[record]=await db.select({id:keyRecords.id,legacyStockItemId:keyRecords.universalStockItemId}).from(keyRecords).where(eq(keyRecords.id,id)).limit(1);
  if(!record)return Response.json({error:"Key record not found."},{status:404});
  const[options,items]=await Promise.all([
    db.select().from(keyRecordUniversalOptions).where(eq(keyRecordUniversalOptions.keyRecordId,id)),
    db.select().from(stockItems).where(or(eq(stockItems.category,"key_remote_universal"),eq(stockItems.category,"key_remote"))).orderBy(asc(stockItems.name)),
  ]);
  const stockItemIds=options.length?options.map(option=>option.stockItemId):(record.legacyStockItemId?[record.legacyStockItemId]:[]);
  return Response.json({stockItemIds,options:options.map(option=>({stockItemId:option.stockItemId,compatibleIds:parseIds(option.compatibleIds)})),items});
}

function parseIds(value:string|null|undefined):string[]{try{const parsed=JSON.parse(value??"[]");return Array.isArray(parsed)?parsed.filter((item):item is string=>typeof item==="string").map(item=>item.trim()).filter(Boolean):[];}catch{return[];}}

export async function PUT(request:Request,{params}:{params:Promise<{id:string}>}){
  if(!requestIsSameOrigin(request))return Response.json({error:"Invalid request."},{status:403});
  const auth=await getAdminApiSession();if(auth.response)return auth.response;
  try{
    const{id}=await params;const input=await request.json() as {stockItemIds?:string[];options?:Array<{stockItemId?:string;compatibleIds?:string[]}>};const db=getDb();const now=new Date().toISOString();
    const[record]=await db.select({id:keyRecords.id}).from(keyRecords).where(eq(keyRecords.id,id)).limit(1);if(!record)throw new Error("Save the key record first.");
    const itemRows=await db.select({id:stockItems.id,category:stockItems.category}).from(stockItems);
    const valid=new Set(itemRows.filter(item=>item.category==="key_remote_universal"||item.category==="key_remote").map(item=>item.id));
    const entries=input.options?.map(option=>({stockItemId:option.stockItemId??"",compatibleIds:[...new Set((option.compatibleIds??[]).filter((value):value is string=>typeof value==="string").map(value=>value.trim()).filter(Boolean))]}))??(input.stockItemIds??[]).map(stockItemId=>({stockItemId,compatibleIds:[]}));
    const options=entries.filter(option=>valid.has(option.stockItemId)).filter((option,index,all)=>all.findIndex(candidate=>candidate.stockItemId===option.stockItemId)===index);
    const ids=options.map(option=>option.stockItemId);
    await db.delete(keyRecordUniversalOptions).where(eq(keyRecordUniversalOptions.keyRecordId,id));
    for(const option of options)await db.insert(keyRecordUniversalOptions).values({id:crypto.randomUUID(),keyRecordId:id,stockItemId:option.stockItemId,compatibleIds:JSON.stringify(option.compatibleIds),createdAt:now,updatedAt:now});
    await db.update(keyRecords).set({universalStockItemId:ids[0]??"",updatedAt:now}).where(eq(keyRecords.id,id));
    return Response.json({saved:true});
  }catch(error){return Response.json({error:error instanceof Error?error.message:"Unable to save universal key options."},{status:400});}
}
