import "server-only";

import { and, eq, gt, lt, ne } from "drizzle-orm";
import { getDb } from "@/db";
import {
  bookingBlocks, bookingHours, bookings, dispatchSettings, keyRecordEquipmentConfigs,
  keyRecordEquipmentRequirements, keyRecordPinSupplierRequirements, keyRecordUniversalOptions,
  keyRecords, shippingMethods, stockItems, stockItemSuppliers, suppliers,
  supplierShippingMethods,
} from "@/db/schema";
import { bookingOption, type BookableKeyType } from "@/lib/booking-options";
import { addBusinessDays, ukDateString, ukLocalToUtc } from "@/lib/booking-time";
import { normaliseUKPostcode, travelMinutesBetweenPostcodes } from "@/lib/travel-time-server";
import { checkPostcodeServiceArea } from "@/lib/postcode-server";
import { jobCapability } from "@/lib/equipment-capability";

export const BOOKING_INTERVAL_MINUTES = 15;
export const DEFAULT_BOOKING_BUFFER_MINUTES = 15;
export const DISPATCH_SETTINGS_ID = "default";
const SEARCH_DAYS = 28;
const LIVE_LOCATION_FRESH_MINUTES = 60;

type CalendarBooking = typeof bookings.$inferSelect;
type CalendarBlock = typeof bookingBlocks.$inferSelect;
type BookingHour = typeof bookingHours.$inferSelect;
type AnchorType = "operating_base" | "previous_appointment" | "live_location";

export type AvailabilitySlot = {
  startsAt: string;
  label: string;
  blockStartsAt: string;
  blockEndsAt: string;
  travelMinutes: number;
  anchorType: AnchorType;
  available?: boolean;
  unavailableReason?: string;
  pricePence?: number;
};

export type CandidateAssessment = { valid: boolean; reasons: string[]; slot: AvailabilitySlot | null };

function roundUp(date: Date, minutes: number) {
  const interval = minutes * 60_000;
  return new Date(Math.ceil(date.getTime() / interval) * interval);
}

function formatSlot(date: Date) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London", weekday: "short", day: "numeric", month: "short",
    hour: "numeric", minute: "2-digit",
  }).format(date);
}

export async function ensureDispatchSettings() {
  const db = getDb();
  await db.insert(dispatchSettings).values({ id: DISPATCH_SETTINGS_ID, updatedAt: new Date().toISOString() }).onConflictDoNothing();
  const [settings] = await db.select().from(dispatchSettings).where(eq(dispatchSettings.id, DISPATCH_SETTINGS_ID)).limit(1);
  return settings;
}

function openingWindow(date: string, hours: Map<number, BookingHour>) {
  const midday = ukLocalToUtc(date, "12:00");
  const weekday = midday.getUTCDay();
  const schedule = hours.get(weekday) ?? { weekday, enabled: weekday !== 0, opensAt: "10:00", closesAt: "22:00" };
  return { ...schedule, open: ukLocalToUtc(date, schedule.opensAt), close: ukLocalToUtc(date, schedule.closesAt) };
}

function overlaps(aStart: Date, aEnd: Date, item: { startsAt: string; endsAt: string }) {
  return new Date(item.startsAt) < aEnd && new Date(item.endsAt) > aStart;
}

function latestBefore<T extends { endsAt: string }>(items: T[], time: Date, date: string) {
  return items.filter((item) => ukDateString(new Date(item.endsAt)) === date && new Date(item.endsAt) <= time)
    .sort((a, b) => b.endsAt.localeCompare(a.endsAt))[0];
}

function nextAppointment(items: CalendarBooking[], time: Date, date: string) {
  return items.filter((item) => {
    const appointment = new Date(item.appointmentAt ?? item.startsAt);
    return ukDateString(appointment) === date && appointment > time;
  }).sort((a, b) => (a.appointmentAt ?? a.startsAt).localeCompare(b.appointmentAt ?? b.startsAt))[0];
}

function currentOperatingWindow(now: Date, hours: Map<number, BookingHour>) {
  const window = openingWindow(ukDateString(now), hours);
  return window.enabled && now >= window.open && now < window.close;
}

function locationAnchor(input: {
  appointmentAt: Date; date: string; dayReadyAt: Date; now: Date;
  previous?: CalendarBooking; previousBlock?: CalendarBlock; basePostcode: string;
  livePostcode: string | null; liveIsRelevant: boolean; materialCollectionAtBase: boolean;
}) {
  const { appointmentAt, date, dayReadyAt, now, previous, previousBlock, basePostcode, livePostcode, liveIsRelevant, materialCollectionAtBase } = input;
  const blockIsLatest = previousBlock && (!previous || new Date(previousBlock.endsAt) >= new Date(previous.endsAt));
  const materialsBecomeLatestAnchor = materialCollectionAtBase && ukDateString(dayReadyAt) === date && (!previous || dayReadyAt >= new Date(previous.endsAt));
  if (blockIsLatest || materialsBecomeLatestAnchor) {
    return { type: "operating_base" as const, postcode: basePostcode, readyAt: new Date(Math.max(dayReadyAt.getTime(), previousBlock ? new Date(previousBlock.endsAt).getTime() : 0)) };
  }
  if (previous?.vehiclePostcode) {
    const appointmentStart = new Date(previous.appointmentAt ?? previous.startsAt);
    const appointmentEnd = new Date(previous.endsAt);
    const previousStillPredictive = now <= appointmentEnd || now <= appointmentStart || ukDateString(now) !== date;
    if (previousStillPredictive) return { type: "previous_appointment" as const, postcode: previous.vehiclePostcode, readyAt: new Date(Math.max(dayReadyAt.getTime(), appointmentEnd.getTime())) };
  }
  if (liveIsRelevant && livePostcode && ukDateString(appointmentAt) === ukDateString(now)) {
    return { type: "live_location" as const, postcode: livePostcode, readyAt: new Date(Math.max(dayReadyAt.getTime(), now.getTime())) };
  }
  if (previous?.vehiclePostcode) return { type: "previous_appointment" as const, postcode: previous.vehiclePostcode, readyAt: new Date(Math.max(dayReadyAt.getTime(), new Date(previous.endsAt).getTime())) };
  return { type: "operating_base" as const, postcode: basePostcode, readyAt: dayReadyAt };
}

export async function calculateBookingAvailability(recordId: string, keyType: BookableKeyType, rawPostcode: string, candidateStartsAt?: string | null, serviceType: "akl" | "add_key" = "add_key") {
  const isLockout = recordId === "vehicle-lockout";
  if (!recordId || (!isLockout && !["universal", "aftermarket", "oem"].includes(keyType))) throw new Error("Invalid key option.");
  const postcode = normaliseUKPostcode(rawPostcode);
  const db = getDb();
  const now = new Date();
  const settings = await ensureDispatchSettings();
  if (!isLockout) {
    const serviceArea = await checkPostcodeServiceArea(postcode, settings.operatingBasePostcode);
    if (!serviceArea.withinServiceArea) throw new Error("Sorry, we don’t service your area yet. Online booking is currently available for locations up to 1 hour 5 minutes from the operating base.");
  }

  const [record, stockRows, supplierRows, shippingRows, supplierShippingRows, stockSupplierRows, universalOptions, hoursRows, equipmentConfigs, equipmentRequirements, pinSupplierRequirements] = await Promise.all([
    db.query.keyRecords.findFirst({ where: eq(keyRecords.id, recordId) }), db.select().from(stockItems),
    db.select().from(suppliers), db.select().from(shippingMethods), db.select().from(supplierShippingMethods),
    db.select().from(stockItemSuppliers), db.select().from(keyRecordUniversalOptions), db.select().from(bookingHours),
    db.select().from(keyRecordEquipmentConfigs), db.select().from(keyRecordEquipmentRequirements), db.select().from(keyRecordPinSupplierRequirements),
  ]);
  if (!record && !isLockout) throw new Error("Key record not found.");
  const stockById = new Map(stockRows.map((item) => [item.id, item]));
  const supplierById = new Map(supplierRows.map((supplier) => [supplier.id, supplier]));
  const deliveryContext = { shippingMethods: shippingRows, supplierShippingMethods: supplierShippingRows, stockItemSuppliers: stockSupplierRows, universalOptions };
  const option = isLockout ? { canSupply:true, name:"Vehicle lockout", pricePence:9000, jobMinutes:45, selectedStockItemId:null, deliveryArrivalTime:null, effectiveDeliveryDays:0, stockConfigured:true, stockLeadReady:true, allComponentsInStock:true } : bookingOption(record!, keyType, stockById, supplierById, deliveryContext, now);
  const capability = isLockout ? { compatible:true, effectiveDeliveryDays:0, deliveryTime:null, allRequiredItemsInStock:true } : jobCapability(record!.id, serviceType, record!.powerSupplyRequirement, equipmentConfigs, equipmentRequirements, stockById, pinSupplierRequirements, supplierById, deliveryContext, now);
  if (!capability.compatible || !option.canSupply || !option.stockConfigured || !option.stockLeadReady || option.pricePence === null || option.effectiveDeliveryDays === null || (option.effectiveDeliveryDays > 0 && !option.deliveryArrivalTime) || !option.jobMinutes) {
    return { bookable: false as const, slots: [] as AvailabilitySlot[], candidateAssessment: null };
  }

  const readiness = [
    { days: option.effectiveDeliveryDays, time: option.deliveryArrivalTime ?? "", inStock: option.allComponentsInStock },
    { days: capability.effectiveDeliveryDays ?? 0, time: capability.deliveryTime ?? "", inStock: capability.allRequiredItemsInStock },
  ].sort((a, b) => b.days - a.days || b.time.localeCompare(a.time))[0];
  const allRequiredItemsInStock = option.allComponentsInStock && capability.allRequiredItemsInStock;
  const deliveryDate = ukDateString(addBusinessDays(now, readiness.days));
  const deliveryReadyAt = allRequiredItemsInStock ? now : ukLocalToUtc(deliveryDate, readiness.time || "23:59");
  const end = new Date(now.getTime() + SEARCH_DAYS * 86_400_000);
  const hours = new Map(hoursRows.map((row) => [row.weekday, row]));
  const [busyBookings, blocks] = await Promise.all([
    db.select().from(bookings).where(and(ne(bookings.status, "cancelled"), lt(bookings.startsAt, end.toISOString()), gt(bookings.endsAt, now.toISOString()))),
    db.select().from(bookingBlocks).where(and(lt(bookingBlocks.startsAt, end.toISOString()), gt(bookingBlocks.endsAt, now.toISOString()))),
  ]);

  const basePostcode = normaliseUKPostcode(settings.operatingBasePostcode);
  const liveUpdatedAt = settings.liveLocationUpdatedAt ? new Date(settings.liveLocationUpdatedAt) : null;
  const liveFresh = Boolean(liveUpdatedAt && now.getTime() - liveUpdatedAt.getTime() <= LIVE_LOCATION_FRESH_MINUTES * 60_000);
  const liveIsRelevant = Boolean(settings.liveLocationTrackingEnabled && settings.livePostcode && liveFresh && currentOperatingWindow(now, hours));
  const originPostcodes = [...new Set([basePostcode, liveIsRelevant ? settings.livePostcode : null, ...busyBookings.map((item) => item.vehiclePostcode)].filter((value): value is string => Boolean(value)))];
  const [originTravelRows, onwardTravelRows] = await Promise.all([
    Promise.all(originPostcodes.map(async (origin) => ({ origin, minutes: await travelMinutesBetweenPostcodes(origin, postcode) }))),
    Promise.all([...new Set(busyBookings.map((item) => item.vehiclePostcode).filter(Boolean))].map(async (destination) => ({ destination, minutes: await travelMinutesBetweenPostcodes(postcode, destination) }))),
  ]);
  const travelToCustomer = new Map(originTravelRows.map((row) => [row.origin, row.minutes]));
  const travelFromCustomer = new Map(onwardTravelRows.map((row) => [row.destination, row.minutes]));
  const bufferMinutes = Math.max(0, Math.min(120, settings.defaultBufferMinutes));
  const materialCollectionAtBase = !allRequiredItemsInStock && deliveryReadyAt > now;

  function evaluate(appointmentAt: Date): CandidateAssessment {
    const reasons: string[] = [];
    const date = ukDateString(appointmentAt);
    const window = openingWindow(date, hours);
    if (!window.enabled || appointmentAt < window.open || appointmentAt >= window.close) reasons.push("The requested time is outside operating hours.");
    if (appointmentAt < now) reasons.push("The requested time has already passed.");
    if (appointmentAt < deliveryReadyAt) reasons.push(`Required materials are not ready until ${formatSlot(deliveryReadyAt)}.`);
    if (appointmentAt.getTime() % (BOOKING_INTERVAL_MINUTES * 60_000) !== 0) reasons.push("Normal appointment starts use 15-minute intervals.");

    const dayReadyAt = new Date(Math.max(window.open.getTime(), now.getTime(), deliveryReadyAt.getTime()));
    const previous = latestBefore(busyBookings, appointmentAt, date);
    const previousBlock = latestBefore(blocks, appointmentAt, date);
    const anchor = locationAnchor({ appointmentAt, date, dayReadyAt, now, previous, previousBlock, basePostcode, livePostcode: settings.livePostcode, liveIsRelevant, materialCollectionAtBase: materialCollectionAtBase && ukDateString(deliveryReadyAt) === date });
    const travelMinutes = travelToCustomer.get(anchor.postcode) ?? travelToCustomer.get(basePostcode) ?? 0;
    const blockStartsAt = new Date(appointmentAt.getTime() - (travelMinutes + bufferMinutes) * 60_000);
    const blockEndsAt = new Date(appointmentAt.getTime() + option.jobMinutes! * 60_000);
    if (blockStartsAt < anchor.readyAt) reasons.push(`There is not enough time to travel from the ${anchor.type === "operating_base" ? "operating base" : anchor.type === "live_location" ? "current detected location" : "previous appointment"} and include the ${bufferMinutes}-minute buffer.`);
    if (blockEndsAt > window.close) reasons.push("The job would finish after operating hours.");
    const conflictingBooking = busyBookings.find((item) => overlaps(blockStartsAt, blockEndsAt, item));
    if (conflictingBooking) reasons.push(`It conflicts with ${conflictingBooking.customerName}’s existing appointment or its outbound travel time.`);
    const conflictingBlock = blocks.find((item) => overlaps(blockStartsAt, blockEndsAt, item));
    if (conflictingBlock) reasons.push(`It overlaps the blocked period “${conflictingBlock.reason}”.`);
    const next = nextAppointment(busyBookings, appointmentAt, date);
    if (next) {
      const nextStartsAt = new Date(next.appointmentAt ?? next.startsAt);
      const onward = next.vehiclePostcode ? (travelFromCustomer.get(next.vehiclePostcode) ?? 0) : 0;
      if (blockEndsAt.getTime() + (bufferMinutes + onward) * 60_000 > nextStartsAt.getTime()) reasons.push(`The job would not leave enough time to reach ${next.customerName}’s next appointment.`);
    }
    const londonClock=new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/London",hour:"2-digit",minute:"2-digit",hour12:false}).formatToParts(appointmentAt);
    const clockPart=(type:string)=>Number(londonClock.find((part)=>part.type===type)?.value??0);
    const afterNine=clockPart("hour")>21||(clockPart("hour")===21&&clockPart("minute")>0);
    const pricePence=isLockout?9000+(travelMinutes>30?1000:0)+(afterNine?1000:0):option.pricePence!;
    return { valid: reasons.length === 0, reasons, slot: { startsAt: appointmentAt.toISOString(), blockStartsAt: blockStartsAt.toISOString(), blockEndsAt: blockEndsAt.toISOString(), travelMinutes, anchorType: anchor.type, label: formatSlot(appointmentAt), pricePence } };
  }

  const slots: AvailabilitySlot[] = [];
  const unavailableSlots: AvailabilitySlot[] = [];
  for (let day = 0; day < SEARCH_DAYS; day += 1) {
    const date = ukDateString(new Date(now.getTime() + day * 86_400_000));
    const window = openingWindow(date, hours);
    if (!window.enabled) continue;
    const first = roundUp(new Date(Math.max(window.open.getTime(), now.getTime(), deliveryReadyAt.getTime())), BOOKING_INTERVAL_MINUTES);
    for (let appointmentAt = first; appointmentAt < window.close; appointmentAt = new Date(appointmentAt.getTime() + BOOKING_INTERVAL_MINUTES * 60_000)) {
      const assessment = evaluate(appointmentAt);
      if (assessment.valid && assessment.slot) slots.push({ ...assessment.slot, available: true });
      else if (assessment.slot && assessment.reasons.some((reason) => reason.includes("existing appointment") || reason.includes("blocked period") || reason.includes("next appointment"))) {
        unavailableSlots.push({ ...assessment.slot, available: false, unavailableReason: "Unavailable" });
      }
    }
  }

  let candidateAssessment: CandidateAssessment | null = null;
  if (candidateStartsAt) {
    const candidate = new Date(candidateStartsAt);
    candidateAssessment = Number.isNaN(candidate.getTime()) ? { valid: false, reasons: ["Enter a valid date and time."], slot: null } : evaluate(candidate);
  }
  return { bookable: true as const, record: record!, option, postcode, travelMinutes: slots[0]?.travelMinutes ?? travelToCustomer.get(basePostcode) ?? 0, deliveryReadyAt: deliveryReadyAt.toISOString(), jobMinutes: option.jobMinutes, bufferMinutes, slots, unavailableSlots, candidateAssessment, bookingType:isLockout?"lockout":"key" };
}
