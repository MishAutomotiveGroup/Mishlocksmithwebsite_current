import { getDb } from "@/db";
import { bookings, keyRecords, quoteSearches } from "@/db/schema";
import { calculateBookingAvailability } from "@/lib/booking-availability-server";
import type { BookableKeyType } from "@/lib/booking-options";
import { requestIsSameOrigin } from "@/lib/admin-auth";
import { OUTSIDE_LOCKOUT_AREA } from "@/lib/lockout-coverage";
import { checkLockoutCoverage, LockoutCoverageError } from "@/lib/lockout-coverage-server";
import { reserveStockForBooking, restoreCancelledBookingStock } from "@/lib/stock-server";
import { eq, like } from "drizzle-orm";

export const dynamic = "force-dynamic";

function bookingReference(id: string, referenceNumber?: number | null) {
  return referenceNumber ? `#${referenceNumber}` : id.slice(0, 8).toUpperCase();
}

function normaliseContact(value: string) {
  return value.replace(/\D/g, "").replace(/^44/, "0");
}

async function createLockoutReference(vehicle: { make: string; model: string; year: number; generation: string }) {
  for(let attempt=0;attempt<5;attempt+=1){
    const [quotes,bookingRows]=await Promise.all([getDb().select({referenceNumber:quoteSearches.referenceNumber}).from(quoteSearches),getDb().select({referenceNumber:bookings.referenceNumber}).from(bookings)]);
    const used=new Set([...quotes,...bookingRows].flatMap((row)=>typeof row.referenceNumber==="number"?[row.referenceNumber]:[]));
    const available=9000-used.size;if(available<=0)throw new Error("All booking reference numbers have been used.");
    let target=crypto.getRandomValues(new Uint32Array(1))[0]%available;let referenceNumber=1000;
    for(let number=1000;number<=9999;number+=1){if(used.has(number))continue;if(target===0){referenceNumber=number;break;}target-=1;}
    try{await getDb().insert(quoteSearches).values({createdAt:new Date().toISOString(),make:vehicle.make,model:vehicle.model,year:vehicle.year,generation:vehicle.generation||null,serviceType:"vehicle_lockout",hasWorkingKey:false,resultStatus:"matched",sourcePage:"vehicle-lockout",referenceNumber});return referenceNumber;}catch(error){if(attempt===4)throw error;}
  }
  throw new Error("Unable to create a booking reference.");
}

function publicBooking(booking: typeof bookings.$inferSelect, record?: typeof keyRecords.$inferSelect) {
  const photoSlot = booking.keyType === "universal" ? "universal-key" : booking.keyType === "aftermarket" ? "oem-key" : "oem-reference";
  return {
    id: booking.id,
    reference: bookingReference(booking.id, booking.referenceNumber),
    status: booking.status,
    appointmentAt: booking.appointmentAt ?? booking.startsAt,
    customerName: booking.customerName,
    vehicleRegistration: booking.vehicleRegistration,
    vehicleLabel: booking.vehicleLabel,
    vehicleLocation: booking.vehicleLocation,
    keyName: booking.keyName,
    keyImageUrl: booking.keyRecordId ? `/api/quote-key-photo/${encodeURIComponent(booking.keyRecordId)}/${photoSlot}` : null,
    totalPricePence: booking.totalPricePence,
    jobMinutes: booking.jobMinutes,
    vehicleMake: record?.make ?? booking.vehicleLabel,
    vehicleModel: record?.model ?? "",
    vehicleYears: record ? `${record.yearFrom}${record.yearTo && record.yearTo !== record.yearFrom ? `–${record.yearTo}` : ""}` : "",
    vehicleGeneration: record?.generation ?? "",
    cancellationReason: booking.cancellationReason,
  };
}

export async function GET(request: Request) {
  try {
    const params = new URL(request.url).searchParams;
    const id = params.get("bookingId")?.trim() ?? "";
    const referenceInput = params.get("reference")?.trim() ?? "";
    const legacyReference = referenceInput.toLowerCase().replace(/[^a-f0-9]/g, "");
    const referenceNumber = Number(referenceInput.replace(/\D/g, ""));
    const contactNumber = normaliseContact(params.get("contactNumber") ?? "");
    let booking: typeof bookings.$inferSelect | undefined;

    if (id) {
      [booking] = await getDb().select().from(bookings).where(eq(bookings.id, id)).limit(1);
    } else {
      if ((!Number.isInteger(referenceNumber) || referenceNumber < 1000) && legacyReference.length < 6 || !contactNumber) throw new Error("Enter your booking reference and contact number.");
      const matches = Number.isInteger(referenceNumber) && referenceNumber >= 1000
        ? await getDb().select().from(bookings).where(eq(bookings.referenceNumber, referenceNumber)).limit(5)
        : await getDb().select().from(bookings).where(like(bookings.id, `${legacyReference}%`)).limit(5);
      booking = matches.find((item) => normaliseContact(item.contactNumber) === contactNumber);
    }

    if (!booking) return Response.json({ error: "We could not find a booking with those details." }, { status: 404 });
    const [record] = booking.keyRecordId ? await getDb().select().from(keyRecords).where(eq(keyRecords.id, booking.keyRecordId)).limit(1) : [];
    return Response.json({ booking: publicBooking(booking, record) });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Unable to find that booking." }, { status: 400 });
  }
}

export async function POST(request: Request) {
  if (!requestIsSameOrigin(request)) return Response.json({ error: "Invalid request." }, { status: 403 });
  try {
    const input = await request.json() as Record<string, unknown>;
    const lockout=input.bookingType==="lockout";
    const recordId = String(input.recordId ?? "");
    const keyType = String(input.keyType ?? "") as BookableKeyType;
    const appointmentAt = new Date(String(input.startsAt ?? ""));
    if ((!lockout&&(!recordId||!["universal", "aftermarket", "oem"].includes(keyType))) || Number.isNaN(appointmentAt.getTime())) throw new Error("Choose a valid service and appointment.");
    const required = lockout ? ["customerName", "contactNumber"] as const : ["customerName", "contactNumber", "vehicleRegistration", "vehicleLocation", "vehiclePostcode"] as const;
    for (const field of required) if (!String(input[field] ?? "").trim()) throw new Error("Complete all required booking details.");
    let referenceNumber=Number(String(input.quoteReference??"").replace(/\D/g,""));
    if(!lockout){
      if (!Number.isInteger(referenceNumber) || referenceNumber < 1000 || referenceNumber > 9999) throw new Error("Return to your quote and select Book now again so we can retain your quote reference.");
      const [quote] = await getDb().select({ referenceNumber: quoteSearches.referenceNumber }).from(quoteSearches).where(eq(quoteSearches.referenceNumber, referenceNumber)).limit(1);
      if (!quote) throw new Error("We could not verify that quote reference. Please create a new quote.");
      const [existingReference] = await getDb().select({ id: bookings.id }).from(bookings).where(eq(bookings.referenceNumber, referenceNumber)).limit(1);
      if (existingReference) return Response.json({ error: "This quote has already been booked. Open Manage Booking to view it.", code: "QUOTE_ALREADY_BOOKED" }, { status: 409 });
    }

    const serviceType=input.serviceType==="akl"?"akl":"add_key";
    const coverage = lockout ? await checkLockoutCoverage(input.vehiclePlaceId) : null;
    if (coverage?.covered === false) return Response.json({ error: OUTSIDE_LOCKOUT_AREA }, { status: 422 });
    const availability = await calculateBookingAvailability(lockout?"vehicle-lockout":recordId, lockout?"universal":keyType, coverage?.location.postcode ?? String(input.vehiclePostcode), null, serviceType);
    if (!availability.bookable) throw new Error(lockout
      ? "Vehicle lockout booking is not available right now."
      : "This key is not available for online booking yet. Complete its stock supplier shipping, exact price and job time first.");
    const chosenSlot = availability.slots.find((item) => item.startsAt === appointmentAt.toISOString());
    if (!chosenSlot) return Response.json({ error: "That appointment is no longer available. Choose another time.", code: "SLOT_UNAVAILABLE" }, { status: 409 });
    const lockoutVehicle={make:String(input.vehicleMake??"").trim(),model:String(input.vehicleModel??"").trim(),year:Math.floor(Number(input.vehicleYear)),generation:String(input.vehicleGeneration??"").trim()};
    if(lockout){if(!lockoutVehicle.make||!lockoutVehicle.model||!Number.isInteger(lockoutVehicle.year)||lockoutVehicle.year<1950)throw new Error("Complete the vehicle make, model and year.");referenceNumber=await createLockoutReference(lockoutVehicle);}

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    await getDb().insert(bookings).values({
      id,
      referenceNumber,
      status: "confirmed",
      startsAt: chosenSlot.blockStartsAt,
      appointmentAt: chosenSlot.startsAt,
      endsAt: chosenSlot.blockEndsAt,
      customerName: String(input.customerName).trim(),
      contactNumber: String(input.contactNumber).trim(),
      email: String(input.email ?? "").trim() || null,
      vehicleRegistration: String(input.vehicleRegistration).trim().toUpperCase() || "Not provided",
      vehicleLocation: coverage?.location.address ?? `${String(input.vehicleLocation).trim()} · ${availability.postcode}`,
      vehiclePostcode: availability.postcode,
      vehicleLabel: lockout?`${lockoutVehicle.make} ${lockoutVehicle.model} — ${lockoutVehicle.year}${lockoutVehicle.generation?` (${lockoutVehicle.generation})`:""}`:`${availability.record.make} ${availability.record.model} — ${availability.record.yearFrom}${availability.record.yearTo && availability.record.yearTo !== availability.record.yearFrom ? `–${availability.record.yearTo}` : ""}${availability.record.generation ? ` (${availability.record.generation})` : ""}`,
      keyRecordId: lockout?null:availability.record.id,
      keyType:lockout?"lockout":keyType,
      keyName: lockout?"Vehicle lockout":availability.option.name,
      totalPricePence: lockout?chosenSlot.pricePence??9000:availability.option.pricePence!,
      depositPence: 0,
      travelMinutes: chosenSlot.travelMinutes,
      jobMinutes: availability.jobMinutes,
      bufferMinutes: availability.bufferMinutes,
      paymentStatus: "not_required",
      notes: String(input.notes ?? "").trim() || null,
      createdAt: now,
      updatedAt: now,
    });
    if(!lockout)await reserveStockForBooking(id, availability.record.id, keyType, availability.option.selectedStockItemId);
    return Response.json({ bookingId: id, bookingReference: bookingReference(id, referenceNumber), appointmentAt: chosenSlot.startsAt, paymentRequired: false }, { status: 201 });
  } catch (error) {
    if (error instanceof LockoutCoverageError) return Response.json({ error: error.message }, { status: error.status });
    return Response.json({ error: error instanceof Error ? error.message : "Unable to create booking." }, { status: 400 });
  }
}

export async function PATCH(request: Request) {
  if (!requestIsSameOrigin(request)) return Response.json({ error: "Invalid request." }, { status: 403 });
  try {
    const input = await request.json() as { bookingId?: string; cancellationReason?: string };
    const bookingId = input.bookingId?.trim() ?? "";
    const cancellationReason = input.cancellationReason?.trim() ?? "";
    if (!bookingId || cancellationReason.length < 3) return Response.json({ error: "Tell us why you need to cancel the booking." }, { status: 400 });
    const [existing] = await getDb().select().from(bookings).where(eq(bookings.id, bookingId)).limit(1);
    if (!existing) return Response.json({ error: "We could not find that booking." }, { status: 404 });
    if (existing.status === "completed") return Response.json({ error: "A completed appointment cannot be cancelled online. Message us if you need help." }, { status: 409 });
    if (existing.status === "cancelled") return Response.json({ saved: true, status: "cancelled" });
    const now = new Date().toISOString();
    await getDb().update(bookings).set({ status: "cancelled", cancellationReason: cancellationReason.slice(0, 500), cancelledAt: now, updatedAt: now }).where(eq(bookings.id, bookingId));
    await restoreCancelledBookingStock(bookingId);
    return Response.json({ saved: true, status: "cancelled" });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Unable to cancel that booking." }, { status: 400 });
  }
}
