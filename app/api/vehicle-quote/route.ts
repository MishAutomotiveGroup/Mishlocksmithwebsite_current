import { getDb } from "@/db";
import { keyRecordEquipmentConfigs, keyRecordEquipmentRequirements, keyRecordPinSupplierRequirements, keyRecordUniversalOptions, keyRecords, quoteSearches, shippingMethods, stockItems, stockItemSuppliers, suppliers, supplierShippingMethods, type KeyRecord } from "@/db/schema";
import { automatedPricesForVehicle, type AutomatedPricingService } from "@/lib/automated-pricing";
import { findVehicleCatalogueOption, type VehicleCatalogueOption } from "@/lib/vehicle-catalogue";
import { bookingOption, supplierLeadLabel, type DeliveryContext } from "@/lib/booking-options";
import { jobCapability, type JobCapability } from "@/lib/equipment-capability";
import { ensurePowerSupplyStockItem } from "@/lib/stock-server";

export const dynamic = "force-dynamic";

type ServiceType = "spare_key" | "all_keys_lost";
type ResultStatus = "matched" | "estimated" | "manual_check" | "not_supported" | "not_found";
type QuoteOption = {
  id: string;
  keyType: "universal" | "aftermarket" | "oem" | "estimated_range";
  priceStatus: "confirmed" | "estimated";
  displayName: string;
  priceMinPence: number | null;
  priceMaxPence: number | null;
  jobMinutesMin: number | null;
  jobMinutesMax: number | null;
  stockStatus: "in_stock" | "order_required" | "check_availability";
  leadTime: string | null;
  onlineBookingReady: boolean;
  imagePath: string | null;
};
type OemKeyChoice = {
  id: string;
  displayName: string;
  imagePath: string | null;
  options: QuoteOption[];
};

function json(payload: unknown, status = 200) {
  return Response.json(payload, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

function publicPhotoPath(record: KeyRecord, slot: "oem-reference" | "oem-key" | "universal-key") {
  const key = slot === "oem-reference"
    ? record.carPhotoKey
    : slot === "oem-key"
      ? record.oemKeyPhotoKey
      : record.universalKeyPhotoKey;
  if (!key) return null;
  return `/api/quote-key-photo/${encodeURIComponent(record.id)}/${slot}?v=${encodeURIComponent(record.updatedAt)}`;
}

function automatedQuoteOptions(vehicle: VehicleCatalogueOption, serviceType: AutomatedPricingService): QuoteOption[] {
  return automatedPricesForVehicle(vehicle, serviceType).map((price) => ({
    id: `${vehicle.id}:automated:${price.keyType}`,
    keyType: price.keyType,
    priceStatus: "estimated",
    displayName: price.displayName,
    priceMinPence: price.totalPricePence,
    priceMaxPence: price.totalPricePence,
    jobMinutesMin: null,
    jobMinutesMax: null,
    stockStatus: "check_availability",
    leadTime: null,
    onlineBookingReady: false,
    imagePath: null,
  }));
}

function automatedQuoteRange(vehicle: VehicleCatalogueOption, automatedOptions: QuoteOption[]): QuoteOption {
  const prices = automatedOptions.flatMap((option) => (
    option.priceMinPence === null ? [] : [option.priceMinPence]
  ));

  return {
    id: `${vehicle.id}:automated:range`,
    keyType: "estimated_range" as const,
    priceStatus: "estimated" as const,
    displayName: "Estimated key price",
    priceMinPence: Math.min(...prices),
    priceMaxPence: Math.max(...prices),
    jobMinutesMin: null,
    jobMinutesMax: null,
    stockStatus: "check_availability" as const,
    leadTime: null,
    onlineBookingReady: false,
    imagePath: null,
  };
}

function completeJobAvailability(
  product: ReturnType<typeof bookingOption>,
  capability: JobCapability,
) {
  if (!product.stockLeadReady || product.effectiveDeliveryDays === null || !capability.compatible) {
    return {
      allComponentsInStock: false,
      leadTime: null,
      ready: false,
    };
  }
  const allComponentsInStock = product.allComponentsInStock && capability.allRequiredItemsInStock;
  const productArrival = {
    effectiveDays: product.effectiveDeliveryDays,
    deliveryTime: product.deliveryArrivalTime ?? "",
  };
  const equipmentArrival = {
    effectiveDays: capability.effectiveDeliveryDays ?? 0,
    deliveryTime: capability.deliveryTime ?? "",
  };
  const slowest = [productArrival, equipmentArrival].sort((a, b) => (
    b.effectiveDays - a.effectiveDays || b.deliveryTime.localeCompare(a.deliveryTime)
  ))[0];
  return {
    allComponentsInStock,
    leadTime: allComponentsInStock
      ? "Same day booking available"
      : supplierLeadLabel(slowest.effectiveDays, slowest.deliveryTime),
    ready: true,
  };
}

function keyOptionsForRecord(record: KeyRecord, automatedOptions: QuoteOption[], stockById: Map<string, typeof stockItems.$inferSelect>, supplierById: Map<string, typeof suppliers.$inferSelect>, deliveryContext:DeliveryContext, capability: JobCapability) {
  const options: QuoteOption[] = [];
  const automatedAftermarket = automatedOptions.find((option) => option.keyType === "aftermarket")!;
  const automatedUniversal = automatedOptions.find((option) => option.keyType === "universal")!;

  if (record.universalCanSupply) {
    const availability = bookingOption(record, "universal", stockById, supplierById, deliveryContext);
    const complete = completeJobAvailability(availability, capability);
    options.push({
      id: `${record.id}:universal`,
      keyType: "universal",
      priceStatus: record.universalPricePence !== null ? "confirmed" : "estimated",
      displayName: "Universal key",
      priceMinPence: record.universalPricePence ?? automatedUniversal.priceMinPence,
      priceMaxPence: record.universalPricePence ?? automatedUniversal.priceMaxPence,
      jobMinutesMin: record.jobMinutes,
      jobMinutesMax: record.jobMinutes,
      stockStatus: complete.allComponentsInStock ? "in_stock" : complete.ready ? "order_required" : "check_availability",
      leadTime: complete.leadTime,
      onlineBookingReady: complete.ready,
      imagePath: publicPhotoPath(record, "universal-key"),
    });
  }

  if (record.aftermarketCanSupply) {
    const availability = bookingOption(record, "aftermarket", stockById, supplierById, deliveryContext);
    const complete = completeJobAvailability(availability, capability);
    options.push({
      id: `${record.id}:aftermarket`,
      keyType: "aftermarket",
      priceStatus: record.oemPricePence !== null ? "confirmed" : "estimated",
      displayName: "Aftermarket key",
      priceMinPence: record.oemPricePence ?? automatedAftermarket.priceMinPence,
      priceMaxPence: record.oemPricePence ?? automatedAftermarket.priceMaxPence,
      jobMinutesMin: record.jobMinutes,
      jobMinutesMax: record.jobMinutes,
      stockStatus: complete.allComponentsInStock ? "in_stock" : complete.ready ? "order_required" : "check_availability",
      leadTime: complete.leadTime,
      onlineBookingReady: complete.ready,
      imagePath: publicPhotoPath(record, "oem-key"),
    });
  }

  if (record.genuineOemCanSupply) {
    const availability = bookingOption(record, "oem", stockById, supplierById, deliveryContext);
    const complete = completeJobAvailability(availability, capability);
    options.push({
      id: `${record.id}:oem`,
      keyType: "oem",
      priceStatus: record.genuineOemPricePence !== null ? "confirmed" : "estimated",
      displayName: "Genuine OEM key",
      priceMinPence: record.genuineOemPricePence,
      priceMaxPence: record.genuineOemPricePence,
      jobMinutesMin: record.jobMinutes,
      jobMinutesMax: record.jobMinutes,
      stockStatus: complete.allComponentsInStock ? "in_stock" : complete.ready ? "order_required" : "check_availability",
      leadTime: complete.leadTime,
      onlineBookingReady: complete.ready,
      imagePath: publicPhotoPath(record, "oem-reference"),
    });
  }

  return options;
}

function randomAvailableReference(used: Set<number>) {
  const availableCount = 9_000 - used.size;
  if (availableCount <= 0) throw new Error("All quote reference numbers have been used.");

  const randomValue = crypto.getRandomValues(new Uint32Array(1))[0];
  let target = randomValue % availableCount;
  for (let number = 1_000; number <= 9_999; number += 1) {
    if (used.has(number)) continue;
    if (target === 0) return number;
    target -= 1;
  }
  throw new Error("Unable to allocate a quote reference.");
}

async function recordSearch(vehicle: VehicleCatalogueOption, input: {
  hasWorkingKey: boolean;
  serviceType: ServiceType;
  resultStatus: ResultStatus;
}) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const existing = await getDb()
      .select({ referenceNumber: quoteSearches.referenceNumber })
      .from(quoteSearches);
    const used = new Set(existing.flatMap((row) => (
      typeof row.referenceNumber === "number" ? [row.referenceNumber] : []
    )));
    const referenceNumber = randomAvailableReference(used);

    try {
      await getDb().insert(quoteSearches).values({
        createdAt: new Date().toISOString(),
        make: vehicle.make,
        model: vehicle.model,
        year: vehicle.yearFrom,
        yearTo: vehicle.yearTo,
        generation: vehicle.generation,
        serviceType: input.serviceType,
        hasWorkingKey: input.hasWorkingKey,
        resultStatus: input.resultStatus,
        sourcePage: "spare-car-key",
        referenceNumber,
      });
      return referenceNumber;
    } catch (error) {
      if (attempt === 4) throw error;
    }
  }

  throw new Error("Unable to allocate a quote reference.");
}

function normalise(value: string) {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\bmark\b/g, "mk")
    .replace(/\bmk\s*iv\b/g, "mk4")
    .replace(/\bmk\s*iii\b/g, "mk3")
    .replace(/\bmk\s*ii\b/g, "mk2")
    .replace(/\bmk\s*i\b/g, "mk1")
    .replace(/[^a-z0-9]+/g, "");
}

function normaliseMake(value: string) {
  const normalised = normalise(value);
  if (normalised === "opel" || normalised === "vauxhall") return "vauxhall";
  if (normalised === "kgm" || normalised === "ssangyong") return "kgm";
  if (normalised === "ds" || normalised === "dsautomobiles") return "ds";
  return normalised;
}

function sameYearRange(record: KeyRecord, vehicle: VehicleCatalogueOption) {
  return record.yearFrom === vehicle.yearFrom && (record.yearTo ?? 2026) === vehicle.yearTo;
}

function matchingKeyRecords(records: KeyRecord[], vehicle: VehicleCatalogueOption) {
  return records.filter((record) => (
    normaliseMake(record.make) === normaliseMake(vehicle.make)
    && normalise(record.model) === normalise(vehicle.model)
    && (
      normalise(record.generation) === normalise(vehicle.generation)
      || sameYearRange(record, vehicle)
    )
  ));
}

export async function POST(request: Request) {
  try {
    const payload = (await request.json()) as {
      recordId?: unknown;
      hasWorkingKey?: unknown;
    };
    const recordId = typeof payload.recordId === "string" ? payload.recordId.trim() : "";
    const hasWorkingKey = payload.hasWorkingKey;

    if (!recordId || recordId.length > 300) {
      return json({ error: "Choose a vehicle generation." }, 400);
    }
    if (typeof hasWorkingKey !== "boolean") {
      return json({ error: "Tell us whether you have a working key." }, 400);
    }

    const vehicle = findVehicleCatalogueOption(recordId);
    if (!vehicle) return json({ error: "That vehicle generation is no longer available. Please choose again." }, 404);

    await ensurePowerSupplyStockItem();
    const [databaseRecords, stockRows, supplierRows, shippingRows, supplierShippingRows, stockSupplierRows, universalOptions, equipmentConfigs, equipmentRequirements, pinSupplierRequirements] = await Promise.all([
      getDb().select().from(keyRecords),
      getDb().select().from(stockItems),
      getDb().select().from(suppliers),
      getDb().select().from(shippingMethods),
      getDb().select().from(supplierShippingMethods),
      getDb().select().from(stockItemSuppliers),
      getDb().select().from(keyRecordUniversalOptions),
      getDb().select().from(keyRecordEquipmentConfigs),
      getDb().select().from(keyRecordEquipmentRequirements),
      getDb().select().from(keyRecordPinSupplierRequirements),
    ]);
    const stockById = new Map(stockRows.map((item) => [item.id, item]));
    const supplierById = new Map(supplierRows.map((supplier) => [supplier.id, supplier]));
    const deliveryContext={shippingMethods:shippingRows,supplierShippingMethods:supplierShippingRows,stockItemSuppliers:stockSupplierRows,universalOptions};
    const matchingRecords = matchingKeyRecords(databaseRecords, vehicle);

    const serviceType: ServiceType = hasWorkingKey ? "spare_key" : "all_keys_lost";
    const automatedOptions = automatedQuoteOptions(vehicle, serviceType);
    const fallbackOption = automatedQuoteRange(vehicle, automatedOptions);
    const equipmentService=serviceType==="all_keys_lost"?"akl":"add_key";
    const keyChoices: OemKeyChoice[] = matchingRecords.flatMap((record) => {
      const capability = jobCapability(
        record.id,
        equipmentService,
        record.powerSupplyRequirement,
        equipmentConfigs,
        equipmentRequirements,
        stockById,
        pinSupplierRequirements,
        supplierById,
        deliveryContext,
      );
      if (!capability.compatible) return [];
      const recordOptions = keyOptionsForRecord(record, automatedOptions, stockById, supplierById, deliveryContext, capability)
        .filter((option) => option.leadTime && option.priceMinPence !== null);
      if (!recordOptions.length) return [];
      return [{
        id: record.id,
        displayName: record.profileName.trim() || "OEM key",
        imagePath: publicPhotoPath(record, "oem-reference"),
        options: recordOptions,
      }];
    });
    const options = matchingRecords.length === 0 ? [fallbackOption] : [];
    const resultStatus: ResultStatus = matchingRecords.length === 0
      ? "estimated"
      : keyChoices.length === 0
        ? "not_supported"
        : "matched";

    const referenceNumber = await recordSearch(vehicle, {
      hasWorkingKey,
      serviceType,
      resultStatus,
    });

    return json({
      status: resultStatus,
      quoteReference: `#${referenceNumber}`,
      serviceType,
      vehicle: {
        make: vehicle.make,
        model: vehicle.model,
        yearFrom: vehicle.yearFrom,
        yearTo: vehicle.yearTo,
        generation: vehicle.generation,
        workingKeyRequired: serviceType === "spare_key",
      },
      options,
      keyChoices,
      fallbackOption,
    });
  } catch (error) {
    console.error("Vehicle quote lookup failed", error);
    return json({ error: "We couldn't check this vehicle right now. Please call or WhatsApp us." }, 500);
  }
}
