import type { KeyRecord } from "@/db/schema";
import { bookingOption, datedLeadLabel, type BookableKeyType, type DeliveryContext, type StockAvailabilityItem, type SupplierDelivery } from "@/lib/booking-options";
import type { JobCapability } from "@/lib/equipment-capability";

export type KeyProfileOption = {
  keyType: BookableKeyType;
  label: string;
  pricePence: number | null;
  available: boolean;
  leadTime: string;
};

function completeOption(product: ReturnType<typeof bookingOption>, capability: JobCapability, now: Date) {
  if (!product.canSupply || !product.stockLeadReady || product.effectiveDeliveryDays === null || !capability.compatible) return null;
  const arrivals = [
    { days: product.effectiveDeliveryDays, time: product.deliveryArrivalTime ?? "", cutoff: product.orderCutoffTime ?? "" },
    { days: capability.effectiveDeliveryDays ?? 0, time: capability.deliveryTime ?? "", cutoff: capability.cutoffTime ?? "" },
  ];
  const slowest = arrivals.sort((a, b) => b.days - a.days || b.time.localeCompare(a.time))[0];
  const allInStock = product.allComponentsInStock && capability.allRequiredItemsInStock;
  return {
    days: slowest.days,
    time: slowest.time,
    leadTime: allInStock ? "Same-day booking available" : datedLeadLabel(slowest.days, slowest.time, slowest.cutoff, now),
  };
}

export function keyProfileOptions(
  record: KeyRecord,
  capabilities: JobCapability[],
  stockById: Map<string, StockAvailabilityItem>,
  supplierById: Map<string, SupplierDelivery>,
  deliveryContext: DeliveryContext,
  now = new Date(),
): KeyProfileOption[] {
  return (["universal", "aftermarket", "oem"] as const).map((keyType) => {
    const product = bookingOption(record, keyType, stockById, supplierById, deliveryContext, now);
    const complete = capabilities.flatMap((capability) => {
      const result = completeOption(product, capability, now);
      return result ? [result] : [];
    }).sort((a, b) => a.days - b.days || a.time.localeCompare(b.time))[0];
    return {
      keyType,
      label: keyType === "universal" ? "Universal" : keyType === "aftermarket" ? "Aftermarket" : "OEM",
      pricePence: product.pricePence,
      available: Boolean(complete),
      leadTime: complete?.leadTime ?? "Unavailable",
    };
  });
}
