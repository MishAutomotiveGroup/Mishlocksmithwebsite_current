import { desc } from "drizzle-orm";
import { getDb } from "@/db";
import { keyRecordEquipmentConfigs, keyRecordEquipmentRequirements, keyRecordPinSupplierRequirements, keyRecordUniversalOptions, keyRecords, shippingMethods, stockItems, stockItemSuppliers, suppliers, supplierShippingMethods } from "@/db/schema";
import { getAdminApiSession, requestIsSameOrigin } from "@/lib/admin-auth";
import { parseKeyRecordPayload } from "@/lib/key-record-validation";
import { resolveKeyProfile } from "@/lib/key-profile-server";
import {
  deletePhotos,
  recordToView,
  storePhoto,
} from "@/lib/key-record-server";
import { jobCapability } from "@/lib/equipment-capability";
import { ensurePowerSupplyStockItem } from "@/lib/stock-server";
import { keyProfileOptions } from "@/lib/key-profile-availability";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await getAdminApiSession();
  if (auth.response) return auth.response;

  await ensurePowerSupplyStockItem();
  const db = getDb();
  const [records, configs, requirements, pinRequirements, itemRows, supplierRows, shippingRows, supplierShippingRows, stockSupplierRows, universalOptions] = await Promise.all([
    db.select().from(keyRecords).orderBy(desc(keyRecords.updatedAt)),
    db.select().from(keyRecordEquipmentConfigs),
    db.select().from(keyRecordEquipmentRequirements),
    db.select().from(keyRecordPinSupplierRequirements),
    db.select().from(stockItems),
    db.select().from(suppliers),
    db.select().from(shippingMethods),
    db.select().from(supplierShippingMethods),
    db.select().from(stockItemSuppliers),
    db.select().from(keyRecordUniversalOptions),
  ]);
  const itemById = new Map(itemRows.map((item) => [item.id, item]));
  const supplierById = new Map(supplierRows.map((supplier) => [supplier.id, supplier]));
  const deliveryContext = {
    shippingMethods: shippingRows,
    supplierShippingMethods: supplierShippingRows,
    stockItemSuppliers: stockSupplierRows,
    universalOptions,
  };
  const now = new Date();
  return Response.json({
    records: records.map((record) => {
      const aklCapability = jobCapability(record.id, "akl", record.powerSupplyRequirement, configs, requirements, itemById, pinRequirements, supplierById, deliveryContext, now);
      const addKeyCapability = jobCapability(record.id, "add_key", record.powerSupplyRequirement, configs, requirements, itemById, pinRequirements, supplierById, deliveryContext, now);
      return {
        ...recordToView(record),
        aklCapability: {
          compatible: aklCapability.compatible,
          leadTime: aklCapability.leadTime,
          allRequiredItemsInStock: aklCapability.allRequiredItemsInStock,
          missing: aklCapability.missing,
        },
        addKeyCapability: {
          compatible: addKeyCapability.compatible,
          leadTime: addKeyCapability.leadTime,
          allRequiredItemsInStock: addKeyCapability.allRequiredItemsInStock,
          missing: addKeyCapability.missing,
        },
        quoteOptions: keyProfileOptions(record, [addKeyCapability, aklCapability], itemById, supplierById, deliveryContext, now),
      };
    }),
  });
}

export async function POST(request: Request) {
  if (!requestIsSameOrigin(request)) return Response.json({ error: "Invalid request." }, { status: 403 });
  const auth = await getAdminApiSession();
  if (auth.response || !auth.user) return auth.response!;

  const uploaded: string[] = [];
  try {
    const formData = await request.formData();
    const rawPayload = formData.get("payload");
    if (typeof rawPayload !== "string") throw new Error("Record details are missing.");
    const payload = parseKeyRecordPayload(JSON.parse(rawPayload));
    const profileId = await resolveKeyProfile(payload.profileName);
    const id = crypto.randomUUID();
    const now = new Date().toISOString();

    const carPhotoKey = await storePhoto(id, "car", formData.get("carPhoto"));
    if (carPhotoKey) uploaded.push(carPhotoKey);
    const oemKeyPhotoKey = await storePhoto(id, "oem-key", formData.get("oemKeyPhoto"));
    if (oemKeyPhotoKey) uploaded.push(oemKeyPhotoKey);
    const universalKeyPhotoKey = await storePhoto(
      id,
      "universal-key",
      formData.get("universalKeyPhoto"),
    );
    if (universalKeyPhotoKey) uploaded.push(universalKeyPhotoKey);
    const obdLocationPhotoKey = await storePhoto(id, "obd-location", formData.get("obdLocationPhoto"));
    if (obdLocationPhotoKey) uploaded.push(obdLocationPhotoKey);
    const immobiliserLocationPhotoKey = await storePhoto(id, "immobiliser-location", formData.get("immobiliserLocationPhoto"));
    if (immobiliserLocationPhotoKey) uploaded.push(immobiliserLocationPhotoKey);

    const record = {
      id,
      ...payload,
      profileId,
      leadTime: null,
      carPhotoKey,
      oemKeyPhotoKey,
      universalKeyPhotoKey,
      obdLocationPhotoKey,
      immobiliserLocationPhotoKey,
      createdBy: auth.user.email,
      updatedBy: auth.user.email,
      createdAt: now,
      updatedAt: now,
    };
    await getDb().insert(keyRecords).values(record);
    return Response.json({ record: recordToView(record) }, { status: 201 });
  } catch (error) {
    await deletePhotos(uploaded);
    const message = error instanceof Error ? error.message : "Unable to save the record.";
    return Response.json({ error: message }, { status: 400 });
  }
}
