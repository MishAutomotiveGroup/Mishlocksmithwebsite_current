import "server-only";

import { inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { spareKeyGuidePrices } from "@/db/schema";
import { normaliseVehicleMake, normaliseVehicleName, vehicleCatalogueOptions } from "@/lib/vehicle-catalogue";

export async function listSpareKeyGuidePrices() {
  return getDb().select({
    vehicleId: spareKeyGuidePrices.vehicleGenerationId,
    pricePence: spareKeyGuidePrices.sparePricePence,
  }).from(spareKeyGuidePrices);
}

export async function getSpareKeyGuidePrice(vehicle: {
  make: string;
  model: string;
  year: number;
  generation: string;
  recordId: string;
}) {
  const make = normaliseVehicleMake(vehicle.make);
  const model = normaliseVehicleName(vehicle.model);
  const generation = normaliseVehicleName(vehicle.generation);
  const matches = vehicleCatalogueOptions.filter((option) =>
    (!vehicle.recordId || option.id === vehicle.recordId)
    && normaliseVehicleMake(option.make) === make
    && normaliseVehicleName(option.model) === model
    && (!generation || normaliseVehicleName(option.generation) === generation)
    && vehicle.year >= option.yearFrom
    && (option.yearTo === null || vehicle.year <= option.yearTo),
  );
  if (matches.length === 0) return null;

  const rows = await getDb().select({ pricePence: spareKeyGuidePrices.sparePricePence })
    .from(spareKeyGuidePrices)
    .where(inArray(spareKeyGuidePrices.vehicleGenerationId, matches.map((option) => option.id)));
  const prices = new Set(rows.map((row) => row.pricePence));
  return rows.length === matches.length && prices.size === 1 ? rows[0].pricePence : null;
}
