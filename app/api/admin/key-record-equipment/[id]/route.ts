import { asc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { keyRecordEquipmentConfigs, keyRecordEquipmentRequirements, keyRecordPinSupplierRequirements, keyRecords, stockItems, suppliers } from "@/db/schema";
import { getAdminApiSession, requestIsSameOrigin } from "@/lib/admin-auth";

const services = ["akl", "add_key"] as const;
const methods = ["obd", "eeprom", "both"] as const;
const phases = ["key_programming", "pin_reading", "accessory"] as const;

export async function GET(_request:Request,{params}:{params:Promise<{id:string}>}) {
  const auth=await getAdminApiSession(); if(auth.response)return auth.response;
  const {id}=await params; const db=getDb();
  const [record]=await db.select({id:keyRecords.id}).from(keyRecords).where(eq(keyRecords.id,id)).limit(1); if(!record)return Response.json({error:"Key record not found."},{status:404});
  const [configs,requirements,pinSupplierRequirements,items,supplierRows]=await Promise.all([
    db.select().from(keyRecordEquipmentConfigs).where(eq(keyRecordEquipmentConfigs.keyRecordId,id)),
    db.select().from(keyRecordEquipmentRequirements).where(eq(keyRecordEquipmentRequirements.keyRecordId,id)),
    db.select().from(keyRecordPinSupplierRequirements).where(eq(keyRecordPinSupplierRequirements.keyRecordId,id)),
    db.select().from(stockItems).orderBy(asc(stockItems.name)),
    db.select().from(suppliers).orderBy(asc(suppliers.name)),
  ]);
  return Response.json({configs,requirements,pinSupplierRequirements,items:items.filter(item=>["programmer_diagnostic","programming_accessory"].includes(item.category)),suppliers:supplierRows});
}

export async function PUT(request:Request,{params}:{params:Promise<{id:string}>}) {
  if(!requestIsSameOrigin(request))return Response.json({error:"Invalid request."},{status:403});
  const auth=await getAdminApiSession(); if(auth.response)return auth.response;
  try {
    const {id}=await params; const input=await request.json() as {configs?:Array<{serviceType:string;accessMethod:string;pinRequired?:boolean}>;requirements?:Array<{serviceType:string;phase:string;groupKey:string;stockItemId:string}>;pinSupplierRequirements?:Array<{serviceType:string;groupKey:string;supplierId:string}>}; const db=getDb(); const now=new Date().toISOString();
    const [record]=await db.select({id:keyRecords.id}).from(keyRecords).where(eq(keyRecords.id,id)).limit(1); if(!record)throw new Error("Save the key record first.");
    const itemRows=await db.select().from(stockItems); const itemById=new Map(itemRows.map(item=>[item.id,item]));
    const supplierRows=await db.select().from(suppliers);const supplierIds=new Set(supplierRows.filter(row=>row.category==="pin").map(row=>row.id));
    const cleanConfigs=(input.configs??[]).filter(config=>services.includes(config.serviceType as typeof services[number])&&methods.includes(config.accessMethod as typeof methods[number]));
    const cleanRequirements=(input.requirements??[]).filter(line=>services.includes(line.serviceType as typeof services[number])&&phases.includes(line.phase as typeof phases[number])&&line.groupKey&&itemById.has(line.stockItemId));
    const cleanPinSuppliers=(input.pinSupplierRequirements??[]).filter(line=>services.includes(line.serviceType as typeof services[number])&&line.groupKey&&supplierIds.has(line.supplierId));
    for(const line of cleanRequirements){const item=itemById.get(line.stockItemId)!;const validCategory=line.phase==="accessory"?item.category==="programming_accessory":line.phase==="key_programming"?item.category==="programmer_diagnostic":["programmer_diagnostic","programming_accessory"].includes(item.category);if(!validCategory)throw new Error("One selected item is in the wrong stock category.");}
    await db.delete(keyRecordEquipmentRequirements).where(eq(keyRecordEquipmentRequirements.keyRecordId,id));
    await db.delete(keyRecordPinSupplierRequirements).where(eq(keyRecordPinSupplierRequirements.keyRecordId,id));
    await db.delete(keyRecordEquipmentConfigs).where(eq(keyRecordEquipmentConfigs.keyRecordId,id));
    for(const config of cleanConfigs)await db.insert(keyRecordEquipmentConfigs).values({id:crypto.randomUUID(),keyRecordId:id,serviceType:config.serviceType,accessMethod:config.accessMethod,pinRequired:Boolean(config.pinRequired),createdAt:now,updatedAt:now});
    for(const line of cleanRequirements)await db.insert(keyRecordEquipmentRequirements).values({id:crypto.randomUUID(),keyRecordId:id,serviceType:line.serviceType,phase:line.phase,groupKey:line.groupKey,stockItemId:line.stockItemId,createdAt:now,updatedAt:now});
    for(const line of cleanPinSuppliers)await db.insert(keyRecordPinSupplierRequirements).values({id:crypto.randomUUID(),keyRecordId:id,serviceType:line.serviceType,groupKey:line.groupKey,supplierId:line.supplierId,createdAt:now,updatedAt:now});
    return Response.json({saved:true});
  } catch(error){return Response.json({error:error instanceof Error?error.message:"Unable to save equipment compatibility."},{status:400});}
}
