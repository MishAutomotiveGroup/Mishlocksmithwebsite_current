import type { KeyRecord } from "@/db/schema";

export type BookableKeyType = "universal" | "aftermarket" | "oem";

export type StockAvailabilityItem = {
  id: string;
  active: boolean;
  quantityOnHand: number;
  leadTime: string;
  deliveryArrivalTime: string;
  supplierId: string | null;
  batteryRequirement: string;
  batteryStockItemId: string | null;
  /** Reserved separately by a future allocation ledger. Current bookings deduct on reservation. */
  reservedQuantity?: number;
};

export type SupplierDelivery = {
  id: string;
  active: boolean;
  name: string;
  deliveryDays: number;
  deliveryTime: string;
  cutoffTime: string;
};

export type ShippingMethodDelivery = {
  id: string;
  active: boolean;
  name: string;
  deliveryBusinessDays: number;
  arrivalTime: string;
};

export type SupplierShippingLink = {
  supplierId: string;
  shippingMethodId: string;
  cutoffTime: string;
  active: boolean;
};

export type StockItemSupplierLink = {
  stockItemId: string;
  supplierId: string;
};

export type DeliveryContext = {
  shippingMethods: ShippingMethodDelivery[];
  supplierShippingMethods: SupplierShippingLink[];
  stockItemSuppliers: StockItemSupplierLink[];
  universalOptions?: Array<{keyRecordId:string;stockItemId:string}>;
};

export type StockItemAvailability = {
  itemId: string;
  effectiveDays: number;
  deliveryTime: string;
  cutoffTime: string;
  inStock: boolean;
};

function ukClockMinutes(date: Date) {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(date);
  const value = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? 0);
  return value("hour") * 60 + value("minute");
}

function clockMinutes(value: string) {
  const match = value.match(/^(\d{2}):(\d{2})$/);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

function ukWeekday(date: Date) {
  return new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", weekday: "short" }).format(date);
}

export function supplierLeadLabel(days: number, deliveryTime: string) {
  const dayLabel = days === 0 ? "Same day" : days === 1 ? "Next delivery day" : `${days} delivery days`;
  return `${dayLabel} by ${deliveryTime}`;
}

function londonCalendarDate(date: Date) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const value = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? 0);
  return new Date(Date.UTC(value("year"), value("month") - 1, value("day")));
}

function addBusinessDays(date: Date, days: number) {
  const result = londonCalendarDate(date);
  let remaining = Math.max(0, days);
  while (remaining > 0) {
    result.setUTCDate(result.getUTCDate() + 1);
    const weekday = result.getUTCDay();
    if (weekday !== 0 && weekday !== 6) remaining -= 1;
  }
  return result;
}

function friendlyClock(value: string) {
  const match = value.match(/^(\d{2}):(\d{2})$/);
  if (!match) return value;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  const displayHour = hour % 12 || 12;
  return `${displayHour}${minute ? `:${String(minute).padStart(2, "0")}` : ""}${hour >= 12 ? "pm" : "am"}`;
}

export function datedLeadLabel(days: number, deliveryTime: string, cutoffTime: string, now = new Date()) {
  if (days === 0) return "Same-day booking available";
  const arrivalDate = addBusinessDays(now, days);
  const weekday = new Intl.DateTimeFormat("en-GB", { weekday: "long", timeZone: "UTC" }).format(arrivalDate);
  const arrival = deliveryTime ? `, delivered by ${friendlyClock(deliveryTime)}` : "";
  const cutoff = cutoffTime ? ` · order cutoff ${friendlyClock(cutoffTime)}` : "";
  return `${weekday}${arrival}${cutoff}`;
}

export function deliveryArrivalForLeadTime(leadTime:string,storedTime:string) {
  const normalised=leadTime.trim().toLowerCase();
  if(normalised.includes("same day")) return null;
  if(normalised.includes("before 3:30pm")||normalised.includes("before 3pm")) return "08:00";
  if(normalised.includes("before 11am")) return "13:00";
  return storedTime.trim()||null;
}

export function onlineBookingReadyForLeadTime(leadTime:string,storedTime:string) {
  const days=leadTimeBusinessDays(leadTime);
  return days!==null&&(days===0||Boolean(deliveryArrivalForLeadTime(leadTime,storedTime)));
}

export function stockItemAvailability(
  itemId: string,
  stockById: Map<string, StockAvailabilityItem>,
  supplierById: Map<string, SupplierDelivery>,
  deliveryContext?: DeliveryContext,
  now = new Date(),
): StockItemAvailability | null {
  const item = stockById.get(itemId);
  if (!item?.active) return null;
  if (item.quantityOnHand - (item.reservedQuantity ?? 0) > 0) {
    return { itemId: item.id, effectiveDays: 0, deliveryTime: "", cutoffTime: "", inStock: true };
  }

  const linkedSupplierIds = deliveryContext?.stockItemSuppliers
    .filter((link) => link.stockItemId === item.id)
    .map((link) => link.supplierId) ?? [];
  const supplierIds = linkedSupplierIds.length
    ? linkedSupplierIds
    : item.supplierId
      ? [item.supplierId]
      : [];
  const options = supplierIds.flatMap((supplierId) => {
    const supplier = supplierById.get(supplierId);
    if (!supplier?.active) return [];
    const links = deliveryContext?.supplierShippingMethods
      .filter((link) => link.supplierId === supplierId && link.active) ?? [];
    const modern = links.flatMap((link) => {
      const method = deliveryContext?.shippingMethods.find((row) => row.id === link.shippingMethodId);
      if (!method?.active) return [];
      const cutoff = clockMinutes(link.cutoffTime);
      const missed = ukWeekday(now) === "Sun" || (cutoff !== null && ukClockMinutes(now) >= cutoff);
      return [{
        effectiveDays: method.deliveryBusinessDays + (missed ? 1 : 0),
        deliveryTime: method.arrivalTime,
        cutoffTime: link.cutoffTime,
      }];
    });
    if (modern.length) return modern;
    if (!supplier.deliveryTime) return [];
    const cutoff = clockMinutes(supplier.cutoffTime);
    const missed = ukWeekday(now) === "Sun" || (cutoff !== null && ukClockMinutes(now) >= cutoff);
    return [{
      effectiveDays: supplier.deliveryDays + (missed ? 1 : 0),
      deliveryTime: supplier.deliveryTime,
      cutoffTime: supplier.cutoffTime,
    }];
  });
  const fastest = options.sort((a, b) => (
    a.effectiveDays - b.effectiveDays || a.deliveryTime.localeCompare(b.deliveryTime)
  ))[0];
  return fastest
    ? { itemId: item.id, effectiveDays: fastest.effectiveDays, deliveryTime: fastest.deliveryTime, cutoffTime: fastest.cutoffTime, inStock: false }
    : null;
}

export function bookingOption(record: KeyRecord, keyType: BookableKeyType, stockById?: Map<string, StockAvailabilityItem>, supplierById?: Map<string, SupplierDelivery>, deliveryContext?: DeliveryContext, now = new Date()) {
  const base = keyType === "universal" ? {
    canSupply: record.universalCanSupply,
    name: "Universal key",
    pricePence: record.universalPricePence,
    jobMinutes: record.jobMinutes,
    remoteStockItemId: record.universalStockItemId,
  } : keyType === "aftermarket" ? {
    canSupply: record.aftermarketCanSupply,
    name: "Aftermarket key",
    pricePence: record.oemPricePence,
    jobMinutes: record.jobMinutes,
    remoteStockItemId: record.aftermarketStockItemId,
  } : {
    canSupply: record.genuineOemCanSupply,
    name: "Genuine OEM key",
    pricePence: record.genuineOemPricePence,
    jobMinutes: record.jobMinutes,
    remoteStockItemId: record.genuineOemStockItemId,
  };

  if (!stockById || !supplierById) return { ...base, selectedStockItemId:null, leadTime: "", deliveryArrivalTime: null, orderCutoffTime: null, effectiveDeliveryDays: null, stockConfigured: false, stockLeadReady: false, allComponentsInStock: false };
  const universalIds=deliveryContext?.universalOptions?.filter(option=>option.keyRecordId===record.id).map(option=>option.stockItemId)??[];
  const remoteIds=keyType==="universal"?(universalIds.length?universalIds:(base.remoteStockItemId?[base.remoteStockItemId]:[])):(base.remoteStockItemId?[base.remoteStockItemId]:[]);
  const remoteChoices=remoteIds.flatMap<{ remote: StockItemAvailability; battery: StockItemAvailability | null; effective: StockItemAvailability }>((id)=>{
    const remote=stockItemAvailability(id,stockById,supplierById,deliveryContext,now);
    const item=stockById.get(id);
    if(!remote||!item)return [];
    if(item.batteryRequirement==="none"||item.batteryRequirement==="included")return [{remote,battery:null,effective:remote}];
    if(item.batteryRequirement!=="stock_item"||!item.batteryStockItemId)return [];
    const battery=stockItemAvailability(item.batteryStockItemId,stockById,supplierById,deliveryContext,now);
    if(!battery)return [];
    const effective=[remote,battery].sort((a,b)=>b.effectiveDays-a.effectiveDays||b.deliveryTime.localeCompare(a.deliveryTime))[0];
    return [{remote,battery,effective}];
  }).sort((a,b)=>a.effective.effectiveDays-b.effective.effectiveDays||a.effective.deliveryTime.localeCompare(b.effective.deliveryTime));
  const selectedChoice=remoteChoices[0];
  const selectedRemote=selectedChoice?.remote;
  const battery=selectedChoice?.battery??null;
  const blank=keyType==="universal"?stockItemAvailability(record.keyBlankStockItemId||"",stockById,supplierById,deliveryContext,now):null;
  const configured=remoteIds.length>0&&Boolean(selectedRemote)&&(keyType!=="universal"||Boolean(record.keyBlankStockItemId&&blank));
  if(!configured)return {...base,selectedStockItemId:selectedRemote?.itemId??null,leadTime:"",deliveryArrivalTime:null,orderCutoffTime:null,effectiveDeliveryDays:null,stockConfigured:remoteIds.length>0,stockLeadReady:false,allComponentsInStock:false};
  const components=[selectedRemote,...(keyType==="universal"?[blank!]:[]),...(battery?[battery]:[])];
  const longest=[...components].sort((a,b)=>b.effectiveDays-a.effectiveDays||b.deliveryTime.localeCompare(a.deliveryTime))[0];
  const allComponentsInStock=components.every(component=>component.inStock);
  return {...base,selectedStockItemId:selectedRemote.itemId,leadTime:allComponentsInStock?"Same day":supplierLeadLabel(longest.effectiveDays,longest.deliveryTime),deliveryArrivalTime:allComponentsInStock?null:longest.deliveryTime,orderCutoffTime:allComponentsInStock?null:longest.cutoffTime,effectiveDeliveryDays:longest.effectiveDays,stockConfigured:true,stockLeadReady:true,allComponentsInStock};
}

export function leadTimeCutoffMinutes(value:string) {
  const normalised=value.trim().toLowerCase();
  const match=normalised.match(/before\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)/);
  if(!match) return null;
  let hour=Number(match[1])%12;
  if(match[3]==="pm") hour+=12;
  return hour*60+Number(match[2]??0);
}

export function leadTimeBusinessDays(value: string) {
  const normalised = value.trim().toLowerCase();
  if (!normalised) return null;
  if (normalised.includes("same day")) return 0;
  if (normalised.includes("next business day")) return 1;
  const match = normalised.match(/(\d+)\s*business\s*days?/);
  return match ? Number(match[1]) : null;
}
