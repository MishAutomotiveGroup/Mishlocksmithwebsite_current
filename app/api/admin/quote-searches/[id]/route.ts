import { and, eq, gte, isNull, lte, or } from "drizzle-orm";
import { getDb } from "@/db";
import { keyRecordEquipmentConfigs, keyRecordEquipmentRequirements, keyRecordPinSupplierRequirements, keyRecordUniversalOptions, keyRecords, quoteSearches, shippingMethods, stockItems, stockItemSuppliers, suppliers, supplierShippingMethods } from "@/db/schema";
import { getAdminApiSession, requestIsSameOrigin } from "@/lib/admin-auth";
import { jobCapability } from "@/lib/equipment-capability";
import { keyProfileOptions } from "@/lib/key-profile-availability";
import { recordToView } from "@/lib/key-record-server";
import { ensurePowerSupplyStockItem } from "@/lib/stock-server";

export const dynamic = "force-dynamic";
type RouteContext = { params: Promise<{ id: string }> };

async function quoteDetail(id: number) {
  await ensurePowerSupplyStockItem();
  const db = getDb();
  const quote = await db.query.quoteSearches.findFirst({ where: eq(quoteSearches.id, id) });
  if (!quote) return null;
  const records = await db.select().from(keyRecords).where(and(
    eq(keyRecords.make, quote.make),
    eq(keyRecords.model, quote.model),
    lte(keyRecords.yearFrom, quote.year),
    or(isNull(keyRecords.yearTo), gte(keyRecords.yearTo, quote.year)),
  ));
  const [universalLinks, stockRows, supplierRows, shippingRows, supplierShippingRows, stockSupplierRows, configs, requirements, pinRequirements] = await Promise.all([
    db.select().from(keyRecordUniversalOptions),
    db.select().from(stockItems),
    db.select().from(suppliers),
    db.select().from(shippingMethods),
    db.select().from(supplierShippingMethods),
    db.select().from(stockItemSuppliers),
    db.select().from(keyRecordEquipmentConfigs),
    db.select().from(keyRecordEquipmentRequirements),
    db.select().from(keyRecordPinSupplierRequirements),
  ]);
  const stockById = new Map(stockRows.map((item) => [item.id, item]));
  const supplierById = new Map(supplierRows.map((supplier) => [supplier.id, supplier]));
  const deliveryContext = { shippingMethods: shippingRows, supplierShippingMethods: supplierShippingRows, stockItemSuppliers: stockSupplierRows, universalOptions: universalLinks };
  const now = new Date();
  const serviceType = quote.hasWorkingKey ? "add_key" : "akl";
  return {
    quote: { ...quote, reference: quote.referenceNumber ? `#${quote.referenceNumber}` : `#${1_000 + quote.id}` },
    records: records.map((record) => {
      const capability = jobCapability(record.id, serviceType, record.powerSupplyRequirement, configs, requirements, stockById, pinRequirements, supplierById, deliveryContext, now);
      return {
        id: record.id,
        generation: record.generation,
        yearFrom: record.yearFrom,
        yearTo: record.yearTo,
        profileName: record.profileName,
        oemKeyPhotoUrl: recordToView(record).oemKeyPhotoUrl,
        quoteOptions: keyProfileOptions(record, [capability], stockById, supplierById, deliveryContext, now),
      };
    }),
  };
}

export async function GET(_request: Request, context: RouteContext) {
  const auth = await getAdminApiSession();
  if (auth.response) return auth.response;
  const id = Number((await context.params).id);
  if (!Number.isInteger(id) || id < 1) return Response.json({ error: "Invalid quote." }, { status: 400 });
  const detail = await quoteDetail(id);
  return detail ? Response.json(detail) : Response.json({ error: "Quote not found." }, { status: 404 });
}

export async function PATCH(request: Request, context: RouteContext) {
  if (!requestIsSameOrigin(request)) return Response.json({ error: "Invalid request." }, { status: 403 });
  const auth = await getAdminApiSession();
  if (auth.response) return auth.response;
  const id = Number((await context.params).id);
  const input = await request.json() as Record<string, unknown>;
  const update: { make?: string; model?: string; year?: number; hasWorkingKey?: boolean } = {};
  if ("make" in input || "model" in input || "year" in input) {
    const make = String(input.make ?? "").trim();
    const model = String(input.model ?? "").trim();
    const year = Number(input.year);
    if (!make || !model || !Number.isInteger(year) || year < 1900 || year > new Date().getFullYear() + 1) return Response.json({ error: "Enter a valid make, model and year." }, { status: 400 });
    update.make = make; update.model = model; update.year = year;
  }
  if (typeof input.hasWorkingKey === "boolean") update.hasWorkingKey = input.hasWorkingKey;
  if (!Object.keys(update).length) return Response.json({ error: "No correction supplied." }, { status: 400 });
  await getDb().update(quoteSearches).set(update).where(eq(quoteSearches.id, id));
  const detail = await quoteDetail(id);
  return detail ? Response.json(detail) : Response.json({ error: "Quote not found." }, { status: 404 });
}
