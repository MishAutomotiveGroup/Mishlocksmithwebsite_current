import type {
  keyRecordEquipmentConfigs,
  keyRecordEquipmentRequirements,
  keyRecordPinSupplierRequirements,
  stockItems,
  suppliers,
} from "@/db/schema";
import {
  stockItemAvailability,
  supplierLeadLabel,
  type DeliveryContext,
  type StockItemAvailability,
} from "@/lib/booking-options";

type Config = typeof keyRecordEquipmentConfigs.$inferSelect;
type Requirement = typeof keyRecordEquipmentRequirements.$inferSelect;
type Item = typeof stockItems.$inferSelect;
type PinSupplierRequirement = typeof keyRecordPinSupplierRequirements.$inferSelect;
type Supplier = typeof suppliers.$inferSelect;

type RouteAvailability = {
  effectiveDays: number;
  deliveryTime: string;
  cutoffTime: string;
  allItemsInStock: boolean;
};

export type JobCapability = {
  compatible: boolean;
  leadTime: string | null;
  effectiveDeliveryDays: number | null;
  deliveryTime: string | null;
  cutoffTime: string | null;
  allRequiredItemsInStock: boolean;
  missing: string[];
};

function fastest(routes: RouteAvailability[]) {
  return [...routes].sort((a, b) => (
    a.effectiveDays - b.effectiveDays || a.deliveryTime.localeCompare(b.deliveryTime)
  ))[0] ?? null;
}

function longest(items: StockItemAvailability[]) {
  return [...items].sort((a, b) => (
    b.effectiveDays - a.effectiveDays || b.deliveryTime.localeCompare(a.deliveryTime)
  ))[0] ?? null;
}

function routeForItems(
  itemIds: string[],
  itemById: Map<string, Item>,
  supplierById: Map<string, Supplier>,
  deliveryContext: DeliveryContext,
  now: Date,
): RouteAvailability | null {
  const uniqueIds = [...new Set(itemIds.filter(Boolean))];
  if (!uniqueIds.length) return null;
  const availability = uniqueIds.map((itemId) => (
    stockItemAvailability(itemId, itemById, supplierById, deliveryContext, now)
  ));
  if (availability.some((item) => !item)) return null;
  const available = availability as StockItemAvailability[];
  const slowest = longest(available)!;
  return {
    effectiveDays: slowest.effectiveDays,
    deliveryTime: slowest.deliveryTime,
    cutoffTime: slowest.cutoffTime,
    allItemsInStock: available.every((item) => item.inStock),
  };
}

function incompatible(missing: string[]): JobCapability {
  return {
    compatible: false,
    leadTime: null,
    effectiveDeliveryDays: null,
    deliveryTime: null,
    cutoffTime: null,
    allRequiredItemsInStock: false,
    missing,
  };
}

export function jobCapability(
  recordId: string,
  serviceType: "akl" | "add_key",
  powerSupplyRequirement: string | null,
  configs: Config[],
  requirements: Requirement[],
  itemById: Map<string, Item>,
  pinSupplierRequirements: PinSupplierRequirement[] = [],
  supplierById: Map<string, Supplier> = new Map(),
  deliveryContext: DeliveryContext = {
    shippingMethods: [],
    supplierShippingMethods: [],
    stockItemSuppliers: [],
  },
  now = new Date(),
): JobCapability {
  const config = configs.find((row) => row.keyRecordId === recordId && row.serviceType === serviceType);
  if (!config) return incompatible(["Programming route not configured"]);
  if (config.accessMethod === "eeprom") {
    return incompatible(["EEPROM-only programming is not supported"]);
  }

  const serviceLines = requirements.filter((line) => (
    line.keyRecordId === recordId && line.serviceType === serviceType
  ));
  const programmingLines = serviceLines.filter((line) => line.phase === "key_programming");
  const accessoryLines = serviceLines.filter((line) => line.phase === "accessory");
  const sharedAccessoryIds = accessoryLines
    .filter((line) => line.groupKey === "required")
    .map((line) => line.stockItemId);
  const programmingGroups = new Set(programmingLines.map((line) => line.groupKey));
  const programmingRoutes = [...programmingGroups].flatMap((groupKey) => {
    const route = routeForItems([
      ...programmingLines.filter((line) => line.groupKey === groupKey).map((line) => line.stockItemId),
      ...sharedAccessoryIds,
      ...accessoryLines.filter((line) => line.groupKey === groupKey).map((line) => line.stockItemId),
    ], itemById, supplierById, deliveryContext, now);
    return route ? [route] : [];
  });
  const programming = fastest(programmingRoutes);
  if (!programming) return incompatible(["No complete programming route is available"]);

  let pin: RouteAvailability = { effectiveDays: 0, deliveryTime: "", cutoffTime: "", allItemsInStock: true };
  if (config.pinRequired) {
    const pinLines = serviceLines.filter((line) => line.phase === "pin_reading");
    const onlineLines = pinSupplierRequirements.filter((line) => (
      line.keyRecordId === recordId && line.serviceType === serviceType
    ));
    const pinGroups = new Set([
      ...pinLines.map((line) => line.groupKey),
      ...onlineLines.map((line) => line.groupKey),
    ]);
    const pinRoutes = [...pinGroups].flatMap((groupKey) => {
      const equipmentIds = pinLines
        .filter((line) => line.groupKey === groupKey)
        .map((line) => line.stockItemId);
      const supplierIds = onlineLines
        .filter((line) => line.groupKey === groupKey)
        .map((line) => line.supplierId);
      if (!equipmentIds.length && !supplierIds.length) return [];
      if (supplierIds.some((supplierId) => !supplierById.get(supplierId)?.active)) return [];
      if (!equipmentIds.length) {
        return [{ effectiveDays: 0, deliveryTime: "", cutoffTime: "", allItemsInStock: true }];
      }
      const route = routeForItems(equipmentIds, itemById, supplierById, deliveryContext, now);
      return route ? [route] : [];
    });
    const selectedPin = fastest(pinRoutes);
    if (!selectedPin) return incompatible(["No complete PIN code acquisition route is available"]);
    pin = selectedPin;
  }

  if (powerSupplyRequirement === "required") {
    const powerSupplyAvailable = [...itemById.values()].some((item) => (
      item.category === "power_supply" && item.active && item.quantityOnHand > 0
    ));
    if (!powerSupplyAvailable) return incompatible(["An in-stock power supply is required"]);
  }

  const allRequiredItemsInStock = programming.allItemsInStock && pin.allItemsInStock;
  const slowest = [programming, pin].sort((a, b) => (
    b.effectiveDays - a.effectiveDays || b.deliveryTime.localeCompare(a.deliveryTime)
  ))[0];
  return {
    compatible: true,
    leadTime: allRequiredItemsInStock
      ? "Same day booking available"
      : supplierLeadLabel(slowest.effectiveDays, slowest.deliveryTime),
    effectiveDeliveryDays: slowest.effectiveDays,
    deliveryTime: slowest.deliveryTime || null,
    cutoffTime: slowest.cutoffTime || null,
    allRequiredItemsInStock,
    missing: [],
  };
}
