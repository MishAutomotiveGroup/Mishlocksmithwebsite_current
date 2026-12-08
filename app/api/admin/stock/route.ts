import { and, asc, eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { keyRecords, keyRecordUniversalOptions, shippingMethods, stockItems, stockItemSuppliers, stockItemVehicleCompatibilities, stockMovements, suppliers, supplierShippingMethods } from "@/db/schema";
import { getAdminApiSession, requestIsSameOrigin } from "@/lib/admin-auth";
import { automaticStockSku, ensurePowerSupplyStockItem, isConsumableStockCategory, isRemoteStockCategory, STOCK_CATEGORIES } from "@/lib/stock-server";
import { vehicleCatalogueOptions } from "@/lib/vehicle-catalogue";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await getAdminApiSession(); if (auth.response) return auth.response;
  const db = getDb();
  await ensurePowerSupplyStockItem();
  const [rawItems, supplierRows, shippingMethodRows, supplierShippingRows, stockSupplierRows, compatibilityRows, recordRows, universalRows] = await Promise.all([
    db.select().from(stockItems).orderBy(asc(stockItems.category), asc(stockItems.name)),
    db.select().from(suppliers).orderBy(asc(suppliers.name)),
    db.select().from(shippingMethods).orderBy(asc(shippingMethods.name)),
    db.select().from(supplierShippingMethods),
    db.select().from(stockItemSuppliers),
    db.select().from(stockItemVehicleCompatibilities),
    db.select({universalStockItemId:keyRecords.universalStockItemId,aftermarketStockItemId:keyRecords.aftermarketStockItemId,genuineOemStockItemId:keyRecords.genuineOemStockItemId}).from(keyRecords),
    db.select({stockItemId:keyRecordUniversalOptions.stockItemId}).from(keyRecordUniversalOptions),
  ]);
  const normalizedItems=[];
  for(const item of rawItems){
    const sku=item.sku||automaticStockSku(item.category,item.id);
    const deductOnBooking=isConsumableStockCategory(item.category);
    const quantityOnHand=Math.max(0,item.quantityOnHand);
    if(sku!==item.sku||deductOnBooking!==item.deductOnBooking||quantityOnHand!==item.quantityOnHand) {
      await db.update(stockItems).set({sku,deductOnBooking,quantityOnHand}).where(eq(stockItems.id,item.id));
      if(quantityOnHand!==item.quantityOnHand) await db.insert(stockMovements).values({id:crypto.randomUUID(),stockItemId:item.id,quantityChange:quantityOnHand-item.quantityOnHand,reason:"inventory_floor_correction",createdAt:new Date().toISOString()});
    }
    normalizedItems.push({...item,sku,deductOnBooking,quantityOnHand});
  }
  const universalIds=new Set([...universalRows.map(row=>row.stockItemId),...recordRows.map(row=>row.universalStockItemId).filter(Boolean)]);
  const aftermarketIds=new Set(recordRows.map(row=>row.aftermarketStockItemId).filter(Boolean));
  const oemIds=new Set(recordRows.map(row=>row.genuineOemStockItemId).filter(Boolean));
  const items=normalizedItems.map(item=>item.category!=="key_remote"?item:{...item,category:universalIds.has(item.id)?"key_remote_universal":aftermarketIds.has(item.id)?"key_remote_aftermarket":oemIds.has(item.id)?"key_remote_oem":item.category});
  return Response.json({ items, suppliers: supplierRows, shippingMethods: shippingMethodRows, supplierShippingMethods: supplierShippingRows, stockItemSuppliers: stockSupplierRows, stockItemVehicleCompatibilities: compatibilityRows, categories: STOCK_CATEGORIES });
}

export async function POST(request: Request) {
  if (!requestIsSameOrigin(request)) return Response.json({ error: "Invalid request." }, { status: 403 });
  const auth = await getAdminApiSession(); if (auth.response) return auth.response;
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const input = await request.json() as any; const db = getDb(); const now = new Date().toISOString();
    if (input.action === "restock") {
      for (const line of input.lines ?? []) {
        const qty = Math.max(0, Math.floor(Number(line.quantity))); if (!qty) continue;
        let item = line.itemId ? (await db.select().from(stockItems).where(eq(stockItems.id, String(line.itemId))).limit(1))[0] : undefined;
        if (!item) {
          const category = STOCK_CATEGORIES.includes(line.category) ? line.category : "other";
          const name = String(line.name ?? "").trim(); if (!name) continue;
          if(isRemoteStockCategory(category)) throw new Error("Add the remote as a product first so its required battery can be selected.");
          item = (await db.select().from(stockItems).where(eq(stockItems.name, name)).limit(1))[0];
          if (!item) { const id = crypto.randomUUID(); await db.insert(stockItems).values({ id, category, name, sku:automaticStockSku(category,id), quantityOnHand: 0, deductOnBooking:isConsumableStockCategory(category), createdAt: now, updatedAt: now }); item = (await db.select().from(stockItems).where(eq(stockItems.id, id)).limit(1))[0]; }
        }
        await db.update(stockItems).set({ quantityOnHand: Math.max(0,item.quantityOnHand) + qty, updatedAt: now }).where(eq(stockItems.id, item.id));
        await db.insert(stockMovements).values({ id: crypto.randomUUID(), stockItemId: item.id, quantityChange: qty, reason: "restock", createdAt: now });
      }
      return Response.json({ saved: true });
    }
    if(input.action==="create_item") {
      const category=STOCK_CATEGORIES.includes(input.category)?input.category:"other"; const name=String(input.name??"").trim(); if(!name) throw new Error("Enter a product name.");
      const purchaseUrl=String(input.purchaseUrl??"").trim(); if(purchaseUrl&&!/^https?:\/\//i.test(purchaseUrl)) throw new Error("Enter a full product listing URL beginning with https://.");
      let batteryRequirement="unconfigured"; let batteryStockItemId:string|null=null;
      if(isRemoteStockCategory(category)){
        const batterySelection=String(input.batterySelection??"");
        if(!batterySelection) throw new Error("Select the battery this remote uses, Battery included, or No battery required.");
        if(batterySelection==="none"||batterySelection==="included") batteryRequirement=batterySelection;
        else {
          const [battery]=await db.select().from(stockItems).where(eq(stockItems.id,batterySelection)).limit(1);
          if(!battery||battery.category!=="battery"||!battery.active) throw new Error("Select a valid battery stock product.");
          batteryRequirement="stock_item"; batteryStockItemId=battery.id;
        }
      }
      const validVehicleIds=new Set(vehicleCatalogueOptions.map(vehicle=>vehicle.id));
      const compatibleVehicleIds=[...new Set<string>((input.compatibleVehicleIds??[]).map((value:unknown)=>String(value)))].filter(id=>validVehicleIds.has(id));
      if((category==="key_remote_aftermarket"||category==="key_remote_oem")&&!compatibleVehicleIds.length) throw new Error("Add at least one compatible vehicle generation.");
      const existing=(await db.select().from(stockItems).where(and(eq(stockItems.category,category),eq(stockItems.name,name))).limit(1))[0];
      const id=existing?.id??crypto.randomUUID();
      // PostgreSQL accepts 1 and 0 as input for both integer and boolean stock flags.
      if(!existing) await db.insert(stockItems).values({id,category,name,sku:automaticStockSku(category,id),purchaseUrl,quantityOnHand:Math.max(0,Math.floor(Number(input.quantityOnHand)||0)),deductOnBooking:sql`${isConsumableStockCategory(category) ? "1" : "0"}`,batteryRequirement,batteryStockItemId,createdAt:now,updatedAt:now});
      else await db.update(stockItems).set({...(input.purchaseUrl!==undefined?{purchaseUrl}:{}),...(isRemoteStockCategory(category)?{batteryRequirement,batteryStockItemId}:{}),updatedAt:now}).where(eq(stockItems.id,id));
      const validSuppliers = new Set((await db.select({id:suppliers.id}).from(suppliers).where(eq(suppliers.category,"equipment"))).map(row=>row.id));
      for (const supplierId of [...new Set<string>((input.supplierIds??[]).map((value:unknown)=>String(value)))].filter(id=>validSuppliers.has(id))) {
        await db.insert(stockItemSuppliers).values({id:crypto.randomUUID(),stockItemId:id,supplierId,createdAt:now,updatedAt:now}).onConflictDoNothing();
      }
      for(const vehicleGenerationId of compatibleVehicleIds) await db.insert(stockItemVehicleCompatibilities).values({id:crypto.randomUUID(),stockItemId:id,vehicleGenerationId,createdAt:now,updatedAt:now}).onConflictDoNothing();
      const [item]=await db.select().from(stockItems).where(eq(stockItems.id,id)).limit(1);
      const savedCompatibilities=await db.select({vehicleGenerationId:stockItemVehicleCompatibilities.vehicleGenerationId}).from(stockItemVehicleCompatibilities).where(eq(stockItemVehicleCompatibilities.stockItemId,id));
      return Response.json({item,compatibleVehicleIds:savedCompatibilities.map(row=>row.vehicleGenerationId)},{status:existing?200:201});
    }
    if(input.action==="create_supplier") {
      const name=String(input.name??"").trim(); const url=String(input.url??"").trim(); const category=input.category==="pin"?"pin":"equipment";
      if(!name) throw new Error("Enter the supplier name."); if(!/^https?:\/\//i.test(url)) throw new Error("Enter the full supplier URL, beginning with https://.");
      const existing=(await db.select().from(suppliers).where(eq(suppliers.name,name)).limit(1))[0];
      const id=existing?.id??crypto.randomUUID();
      if(!existing) await db.insert(suppliers).values({id,name,category,url,deliveryDays:0,deliveryTime:"",cutoffTime:"",createdAt:now,updatedAt:now});
      const availableMethods=await db.select().from(shippingMethods);
      for(const row of input.shippingMethods??[]){
        const cutoffTime=String(row.cutoffTime??"");
        if(!/^\d{2}:\d{2}$/.test(cutoffTime)) throw new Error("Every selected shipping method needs an order cutoff time.");
        let method=availableMethods.find(entry=>entry.id===String(row.shippingMethodId??""));
        if(!method){
          const methodName=String(row.name??"").trim();
          const deliveryBusinessDays=Math.floor(Number(row.deliveryBusinessDays));
          const arrivalTime=String(row.arrivalTime??"");
          if(!methodName) throw new Error("Enter the new shipping method name.");
          if(!Number.isInteger(deliveryBusinessDays)||deliveryBusinessDays<0||deliveryBusinessDays>30) throw new Error("Enter business days as a number from 0 to 30.");
          if(!/^\d{2}:\d{2}$/.test(arrivalTime)) throw new Error("Enter the arrival time for every new shipping method.");
          method=availableMethods.find(entry=>entry.name===methodName);
          if(!method){const methodId=crypto.randomUUID();await db.insert(shippingMethods).values({id:methodId,name:methodName,deliveryBusinessDays,arrivalTime,createdAt:now,updatedAt:now});[method]=await db.select().from(shippingMethods).where(eq(shippingMethods.id,methodId)).limit(1);availableMethods.push(method);}
        }
        const [link]=await db.select().from(supplierShippingMethods).where(and(eq(supplierShippingMethods.supplierId,id),eq(supplierShippingMethods.shippingMethodId,method.id))).limit(1);
        if(link) await db.update(supplierShippingMethods).set({cutoffTime,active:true,updatedAt:now}).where(eq(supplierShippingMethods.id,link.id));
        else await db.insert(supplierShippingMethods).values({id:crypto.randomUUID(),supplierId:id,shippingMethodId:method.id,cutoffTime,active:true,createdAt:now,updatedAt:now});
      }
      const [supplier]=await db.select().from(suppliers).where(eq(suppliers.id,id)).limit(1); return Response.json({supplier},{status:existing?200:201});
    }
    if(input.action==="create_shipping_method") {
      const name=String(input.name??"").trim(); const deliveryBusinessDays=Math.floor(Number(input.deliveryBusinessDays)); const arrivalTime=String(input.arrivalTime??"");
      if(!name) throw new Error("Enter the shipping method name.");
      if(!Number.isInteger(deliveryBusinessDays)||deliveryBusinessDays<0||deliveryBusinessDays>30) throw new Error("Enter business days as a number from 0 to 30.");
      if(!/^\d{2}:\d{2}$/.test(arrivalTime)) throw new Error("Enter the arrival time.");
      const existing=(await db.select().from(shippingMethods).where(eq(shippingMethods.name,name)).limit(1))[0];
      if(existing) return Response.json({shippingMethod:existing});
      const id=crypto.randomUUID(); await db.insert(shippingMethods).values({id,name,deliveryBusinessDays,arrivalTime,createdAt:now,updatedAt:now});
      const [shippingMethod]=await db.select().from(shippingMethods).where(eq(shippingMethods.id,id)).limit(1); return Response.json({shippingMethod},{status:201});
    }
    if(input.action==="create_supplier_shipping_method") {
      const supplierId=String(input.supplierId??"");
      const name=String(input.name??"").trim();
      const deliveryBusinessDays=Math.floor(Number(input.deliveryBusinessDays));
      const arrivalTime=String(input.arrivalTime??"");
      const cutoffTime=String(input.cutoffTime??"");
      const [supplier]=await db.select().from(suppliers).where(eq(suppliers.id,supplierId)).limit(1);
      if(!supplier) throw new Error("Supplier not found.");
      if(!name) throw new Error("Enter the shipping method name.");
      if(!Number.isInteger(deliveryBusinessDays)||deliveryBusinessDays<0||deliveryBusinessDays>30) throw new Error("Enter business days as a number from 0 to 30.");
      if(!/^\d{2}:\d{2}$/.test(arrivalTime)) throw new Error("Enter the arrival time.");
      if(!/^\d{2}:\d{2}$/.test(cutoffTime)) throw new Error("Enter the order cutoff time.");
      let [shippingMethod]=await db.select().from(shippingMethods).where(eq(shippingMethods.name,name)).limit(1);
      if(!shippingMethod){
        const id=crypto.randomUUID();
        await db.insert(shippingMethods).values({id,name,deliveryBusinessDays,arrivalTime,createdAt:now,updatedAt:now});
        [shippingMethod]=await db.select().from(shippingMethods).where(eq(shippingMethods.id,id)).limit(1);
      }
      const [existingLink]=await db.select().from(supplierShippingMethods).where(and(eq(supplierShippingMethods.supplierId,supplierId),eq(supplierShippingMethods.shippingMethodId,shippingMethod.id))).limit(1);
      if(existingLink) await db.update(supplierShippingMethods).set({cutoffTime,active:true,updatedAt:now}).where(eq(supplierShippingMethods.id,existingLink.id));
      else await db.insert(supplierShippingMethods).values({id:crypto.randomUUID(),supplierId,shippingMethodId:shippingMethod.id,cutoffTime,active:true,createdAt:now,updatedAt:now});
      return Response.json({shippingMethod,supplierShippingMethod:{supplierId,shippingMethodId:shippingMethod.id,cutoffTime,active:true}},{status:existingLink?200:201});
    }
    if(input.action==="adjust_item") {
      const quantity = Math.max(0, Math.floor(Number(input.quantityOnHand) || 0));
      const saved = await db.transaction(async (tx) => {
        const [old] = await tx.select().from(stockItems).where(eq(stockItems.id, String(input.itemId))).limit(1).for("update");
        if (!old) throw new Error("Stock product not found.");
        if (input.expectedQuantity !== undefined && input.expectedQuantity !== old.quantityOnHand) return false;

        await tx.update(stockItems).set({ quantityOnHand: quantity, updatedAt: now }).where(eq(stockItems.id, old.id));
        if (quantity !== old.quantityOnHand) {
          await tx.insert(stockMovements).values({
            id: crypto.randomUUID(), stockItemId: old.id, quantityChange: quantity - old.quantityOnHand,
            reason: "key_record_adjustment", createdAt: now,
          });
        }
        return true;
      });
      return saved ? Response.json({ saved: true }) : Response.json({ error: "The stock quantity changed." }, { status: 409 });
    }
    if(input.action==="configure_item") {
      const [old]=await db.select().from(stockItems).where(eq(stockItems.id,String(input.itemId))).limit(1); if(!old) throw new Error("Stock product not found.");
      const quantity=Math.max(0,Math.floor(Number(input.quantityOnHand)||0));
      const configurePatch:{quantityOnHand:number;updatedAt:string;purchaseUrl?:string;batteryRequirement?:string;batteryStockItemId?:string|null}={quantityOnHand:quantity,updatedAt:now};
      if(input.purchaseUrl!==undefined){const purchaseUrl=String(input.purchaseUrl??"").trim();if(purchaseUrl&&!/^https?:\/\//i.test(purchaseUrl))throw new Error("Enter a full product listing URL beginning with https://.");configurePatch.purchaseUrl=purchaseUrl;}
      if(isRemoteStockCategory(old.category)&&input.batterySelection!==undefined){
        const batterySelection=String(input.batterySelection??"");
        if(!batterySelection) throw new Error("Select the battery this remote uses, Battery included, or No battery required.");
        if(batterySelection==="none"||batterySelection==="included"){configurePatch.batteryRequirement=batterySelection;configurePatch.batteryStockItemId=null;}
        else {const [battery]=await db.select().from(stockItems).where(eq(stockItems.id,batterySelection)).limit(1);if(!battery||battery.category!=="battery"||!battery.active)throw new Error("Select a valid battery stock product.");configurePatch.batteryRequirement="stock_item";configurePatch.batteryStockItemId=battery.id;}
      }
      await db.update(stockItems).set(configurePatch).where(eq(stockItems.id,old.id));
      if(quantity!==old.quantityOnHand) await db.insert(stockMovements).values({id:crypto.randomUUID(),stockItemId:old.id,quantityChange:quantity-old.quantityOnHand,reason:"key_record_adjustment",createdAt:now});
      const validSuppliers=new Set((await db.select({id:suppliers.id}).from(suppliers).where(eq(suppliers.category,"equipment"))).map(row=>row.id));
      await db.delete(stockItemSuppliers).where(eq(stockItemSuppliers.stockItemId,old.id));
      for(const supplierId of [...new Set<string>((input.supplierIds??[]).map((value:unknown)=>String(value)))].filter(id=>validSuppliers.has(id))) await db.insert(stockItemSuppliers).values({id:crypto.randomUUID(),stockItemId:old.id,supplierId,createdAt:now,updatedAt:now});
      return Response.json({saved:true});
    }
    if (input.action === "save_items") {
      const batteries=new Set((await db.select({id:stockItems.id}).from(stockItems).where(eq(stockItems.category,"battery"))).map(row=>row.id));
      const compatibilities = Array.isArray(input.stockItemVehicleCompatibilities) ? input.stockItemVehicleCompatibilities as Array<{ stockItemId?: string; vehicleGenerationId?: string }> : [];
      for (const row of input.items ?? []) {
        const [old] = await db.select().from(stockItems).where(eq(stockItems.id, String(row.id))).limit(1); if (!old) continue;
        const quantity = Math.max(0,Math.floor(Number(row.quantityOnHand)||0));
        const category=STOCK_CATEGORIES.includes(row.category)?row.category:old.category;
        if(category==="key_remote_oem"&&!compatibilities.some(link=>String(link.stockItemId)===old.id&&vehicleCatalogueOptions.some(vehicle=>vehicle.id===String(link.vehicleGenerationId)))) throw new Error(`${String(row.name||old.name)} needs at least one compatible vehicle generation.`);
        let batteryRequirement="unconfigured";let batteryStockItemId:string|null=null;
        if(isRemoteStockCategory(category)){
          batteryRequirement=String(row.batteryRequirement??old.batteryRequirement);
          batteryStockItemId=row.batteryStockItemId?String(row.batteryStockItemId):null;
          if(batteryRequirement==="none"||batteryRequirement==="included") batteryStockItemId=null;
          else if(batteryRequirement!=="stock_item"||!batteryStockItemId||!batteries.has(batteryStockItemId)) throw new Error(`${String(row.name||old.name)} needs an associated battery, Battery included, or No battery required.`);
        }
        const purchaseUrl=String(row.purchaseUrl??"").trim();if(purchaseUrl&&!/^https?:\/\//i.test(purchaseUrl))throw new Error(`${String(row.name||old.name)} needs a full product listing URL beginning with https://.`);
        await db.update(stockItems).set({ category, name: String(row.name).trim(), sku:old.sku||automaticStockSku(category,old.id), purchaseUrl, quantityOnHand: quantity, deductOnBooking:isConsumableStockCategory(category), batteryRequirement, batteryStockItemId, active: old.active, notes: String(row.notes ?? "").trim(), updatedAt: now }).where(eq(stockItems.id, old.id));
        if (quantity !== old.quantityOnHand) await db.insert(stockMovements).values({ id: crypto.randomUUID(), stockItemId: old.id, quantityChange: quantity - old.quantityOnHand, reason: "manual_adjustment", createdAt: now });
      }
      for (const row of input.suppliers ?? []) {
        await db.update(suppliers).set({name:String(row.name??"").trim(),category:row.category==="pin"?"pin":"equipment",url:String(row.url??"").trim(),active:Boolean(row.active),updatedAt:now}).where(eq(suppliers.id,String(row.id)));
      }
      for (const row of input.shippingMethods ?? []) {
        const days=Math.max(0,Math.min(30,Math.floor(Number(row.deliveryBusinessDays)))); const arrivalTime=String(row.arrivalTime??"");
        if(!/^\d{2}:\d{2}$/.test(arrivalTime)) throw new Error("Every shipping method needs an arrival time.");
        await db.update(shippingMethods).set({name:String(row.name??"").trim(),deliveryBusinessDays:days,arrivalTime,active:Boolean(row.active),updatedAt:now}).where(eq(shippingMethods.id,String(row.id)));
      }
      if(Array.isArray(input.stockItemSuppliers)){
        const equipmentSupplierIds=new Set((await db.select({id:suppliers.id}).from(suppliers).where(eq(suppliers.category,"equipment"))).map(row=>row.id));
        await db.delete(stockItemSuppliers);
        for(const row of input.stockItemSuppliers){if(!row.stockItemId||!equipmentSupplierIds.has(String(row.supplierId)))continue;await db.insert(stockItemSuppliers).values({id:crypto.randomUUID(),stockItemId:String(row.stockItemId),supplierId:String(row.supplierId),createdAt:now,updatedAt:now});}
      }
      if(Array.isArray(input.stockItemVehicleCompatibilities)){
        const validVehicleIds=new Set(vehicleCatalogueOptions.map(vehicle=>vehicle.id));
        const compatibleRemoteIds=new Set((await db.select({id:stockItems.id}).from(stockItems).where(eq(stockItems.category,"key_remote_aftermarket"))).map(row=>row.id));
        for(const row of await db.select({id:stockItems.id}).from(stockItems).where(eq(stockItems.category,"key_remote_oem"))) compatibleRemoteIds.add(row.id);
        await db.delete(stockItemVehicleCompatibilities);
        for(const row of input.stockItemVehicleCompatibilities){const stockItemId=String(row.stockItemId??"");const vehicleGenerationId=String(row.vehicleGenerationId??"");if(!compatibleRemoteIds.has(stockItemId)||!validVehicleIds.has(vehicleGenerationId))continue;await db.insert(stockItemVehicleCompatibilities).values({id:crypto.randomUUID(),stockItemId,vehicleGenerationId,createdAt:now,updatedAt:now}).onConflictDoNothing();}
      }
      if(Array.isArray(input.supplierShippingMethods)){
        await db.delete(supplierShippingMethods);
        for(const row of input.supplierShippingMethods){const cutoffTime=String(row.cutoffTime??"");if(!/^\d{2}:\d{2}$/.test(cutoffTime))throw new Error("Every supplier shipping method needs a cutoff time.");await db.insert(supplierShippingMethods).values({id:crypto.randomUUID(),supplierId:String(row.supplierId),shippingMethodId:String(row.shippingMethodId),cutoffTime,active:row.active!==false,createdAt:now,updatedAt:now});}
      }
      return Response.json({ saved: true });
    }
    throw new Error("Unknown stock action.");
  } catch (error) { return Response.json({ error: error instanceof Error ? error.message : "Unable to update stock." }, { status: 400 }); }
}
