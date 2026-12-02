import { asc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { bookingBlocks, bookingHours, bookings, bookingStockUsage, keyRecords, stockItems } from "@/db/schema";
import { getAdminApiSession, requestIsSameOrigin } from "@/lib/admin-auth";
import { reserveStockForBooking, restoreCancelledBookingStock, updateBookingStockQuantities, verifyBookingStock } from "@/lib/stock-server";
import { calculateBookingAvailability } from "@/lib/booking-availability-server";
import type { BookableKeyType } from "@/lib/booking-options";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await getAdminApiSession();
  if (auth.response) return auth.response;
  const db = getDb();
  const [bookingRows, hourRows, blockRows, recordRows, usageRows, stockRows] = await Promise.all([
    db.select().from(bookings).orderBy(asc(bookings.startsAt)),
    db.select().from(bookingHours).orderBy(asc(bookingHours.weekday)),
    db.select().from(bookingBlocks).orderBy(asc(bookingBlocks.startsAt)),
    db.select({ id:keyRecords.id, make:keyRecords.make, model:keyRecords.model, generation:keyRecords.generation, yearFrom:keyRecords.yearFrom, yearTo:keyRecords.yearTo }).from(keyRecords).orderBy(asc(keyRecords.make), asc(keyRecords.model)),
    db.select().from(bookingStockUsage),
    db.select().from(stockItems).orderBy(asc(stockItems.name)),
  ]);
  return Response.json({ bookings: bookingRows.map(booking=>({...booking,stockUsage:usageRows.filter(row=>row.bookingId===booking.id)})), hours: hourRows, blocks: blockRows, records: recordRows, stockItems:stockRows });
}

export async function POST(request: Request) {
  if (!requestIsSameOrigin(request)) return Response.json({ error: "Invalid request." }, { status: 403 });
  const auth = await getAdminApiSession();
  if (auth.response) return auth.response;
  try {
    const input = await request.json() as Record<string, unknown>;
    const db = getDb();
    if(input.action==="verify_stock"){
      await verifyBookingStock(String(input.bookingId),Array.isArray(input.lines)?input.lines as Array<{usageId?:string;stockItemId:string;quantity:number}>:[]);
      return Response.json({saved:true});
    }
    if(input.action==="update_stock_quantities"){
      const bookingId=String(input.bookingId??"");
      if(!bookingId) throw new Error("Booking not found.");
      await updateBookingStockQuantities(bookingId,Array.isArray(input.lines)?input.lines as Array<{usageId:string;quantity:number}>:[]);
      return Response.json({saved:true});
    }
    if (input.action === "hours") {
      const rows = input.hours as Array<{ weekday: number; enabled: boolean; opensAt: string; closesAt: string }>;
      for (const row of rows) await db.insert(bookingHours).values(row).onConflictDoUpdate({ target: bookingHours.weekday, set: { enabled: row.enabled, opensAt: row.opensAt, closesAt: row.closesAt } });
      return Response.json({ saved: true });
    }
    if (input.action === "block") {
      const startsAt = new Date(String(input.startsAt)); const endsAt = new Date(String(input.endsAt));
      if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime()) || endsAt <= startsAt) throw new Error("Enter a valid blocked time range.");
      await db.insert(bookingBlocks).values({ id: crypto.randomUUID(), startsAt: startsAt.toISOString(), endsAt: endsAt.toISOString(), reason: String(input.reason ?? "Unavailable").trim() || "Unavailable", createdAt: new Date().toISOString() });
      return Response.json({ saved: true }, { status: 201 });
    }
    if (input.action === "manual_booking") {
      const recordId=String(input.recordId??""); const keyType=String(input.keyType??"") as BookableKeyType;
      if(!recordId) throw new Error("Choose an existing key record. Create it in the key database first if it is missing.");
      const force=Boolean(input.force); const requestedStartsAt=String(input.startsAt??"");
      const serviceType=input.serviceType==="akl"?"akl":"add_key";
      const availability=await calculateBookingAvailability(recordId,keyType,String(input.vehiclePostcode??""),force?requestedStartsAt:null,serviceType);
      if(!availability.bookable) throw new Error("Complete the key option’s stock, supplier, exact price and job duration before booking it.");
      const assessment=force?availability.candidateAssessment:null;
      const slot=force?assessment?.slot:availability.slots.find(s=>s.startsAt===requestedStartsAt);
      if(!slot) throw new Error("Choose a valid appointment time.");
      const overrideReason=String(input.overrideReason??"").trim();
      if(force&&!assessment?.valid&&!overrideReason) throw new Error("Explain why this normally invalid time is being overridden.");
      const required=["customerName","contactNumber","vehicleRegistration","vehicleLocation"] as const; for(const field of required) if(!String(input[field]??"").trim()) throw new Error("Complete all customer and vehicle details.");
      const id=crypto.randomUUID(); const now=new Date().toISOString();
      const normalNotes=String(input.notes??"").trim();
      const overrideNote=force&&!assessment?.valid?`Manual availability override: ${overrideReason}. Normal checks: ${assessment?.reasons.join(" ")}`:"";
      await db.insert(bookings).values({id,status:"confirmed",startsAt:slot.blockStartsAt,appointmentAt:slot.startsAt,endsAt:slot.blockEndsAt,customerName:String(input.customerName).trim(),contactNumber:String(input.contactNumber).trim(),email:String(input.email??"").trim()||null,vehicleRegistration:String(input.vehicleRegistration).trim().toUpperCase(),vehicleLocation:`${String(input.vehicleLocation).trim()} · ${availability.postcode}`,vehiclePostcode:availability.postcode,vehicleLabel:`${availability.record.make} ${availability.record.model} ${availability.record.generation}`.trim(),keyRecordId:recordId,keyType,keyName:availability.option.name,totalPricePence:availability.option.pricePence!,depositPence:0,travelMinutes:slot.travelMinutes,jobMinutes:availability.jobMinutes,bufferMinutes:availability.bufferMinutes,paymentStatus:"not_required",notes:[normalNotes,overrideNote].filter(Boolean).join("\n")||null,createdAt:now,updatedAt:now});
      await reserveStockForBooking(id,recordId,keyType,availability.option.selectedStockItemId); return Response.json({saved:true},{status:201});
    }
    throw new Error("Unknown calendar action.");
  } catch (error) { return Response.json({ error: error instanceof Error ? error.message : "Unable to update calendar." }, { status: 400 }); }
}

export async function PATCH(request: Request) {
  if (!requestIsSameOrigin(request)) return Response.json({ error: "Invalid request." }, { status: 403 });
  const auth = await getAdminApiSession();
  if (auth.response) return auth.response;
  const input = await request.json() as { id?: string; status?: string; cancellationReason?: string };
  if (!input.id || !["confirmed", "completed", "cancelled", "deposit_pending"].includes(input.status ?? "")) return Response.json({ error: "Invalid booking update." }, { status: 400 });
  const db = getDb();
  const [existing] = await db.select().from(bookings).where(eq(bookings.id, input.id)).limit(1);
  if(!existing) return Response.json({error:"Booking not found."},{status:404});
  if(existing.status==="completed"&&input.status==="cancelled") return Response.json({error:"A completed appointment cannot be cancelled."},{status:409});
  const now=new Date().toISOString();
  const cancellation=input.status==="cancelled"?{cancellationReason:String(input.cancellationReason??"Cancelled manually by admin").trim().slice(0,500)||"Cancelled manually by admin",cancelledAt:now,paymentStatus:existing.depositPence>0&&existing.paymentStatus!=="not_required"?"refund_pending":existing.paymentStatus}:{};
  await db.update(bookings).set({ status: input.status!, ...cancellation, updatedAt: now }).where(eq(bookings.id, input.id));
  if (input.status === "cancelled" && existing?.status !== "cancelled") await restoreCancelledBookingStock(input.id);
  return Response.json({ saved: true });
}
