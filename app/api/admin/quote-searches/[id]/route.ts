import { and, eq, gt, lt, ne, or, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { bookingBlocks, bookings, quoteSearches } from "@/db/schema";
import { getAdminApiSession, requestIsSameOrigin } from "@/lib/admin-auth";
import { ukDateString, ukLocalToUtc } from "@/lib/booking-time";
import { quoteServiceLabel, quoteVehicleYear } from "@/lib/quote-details";

export const dynamic = "force-dynamic";
type RouteContext = { params: Promise<{ id: string }> };
type Quote = typeof quoteSearches.$inferSelect;

const appointmentFields = {
  id: bookings.id,
  startsAt: sql<string>`coalesce(${bookings.appointmentAt}, ${bookings.startsAt})`,
  status: bookings.status,
};

function linkedBookings(quote: Quote) {
  return quote.referenceNumber === null
    ? eq(bookings.quoteSearchId, quote.id)
    : or(eq(bookings.quoteSearchId, quote.id), eq(bookings.referenceNumber, quote.referenceNumber));
}

function appointmentTime(day: unknown, time: unknown) {
  if (typeof day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(day)
    || typeof time !== "string" || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)
    || Number.isNaN(Date.parse(`${day}T${time}:00Z`))) return null;
  const startsAt = ukLocalToUtc(day, time);
  const clock = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).format(startsAt);
  return ukDateString(startsAt) === day && clock === time ? startsAt : null;
}

export async function GET(_request: Request, context: RouteContext) {
  const auth = await getAdminApiSession();
  if (auth.response) return auth.response;
  const id = Number((await context.params).id);
  if (!Number.isInteger(id) || id < 1) return Response.json({ error: "Invalid quote." }, { status: 400 });

  const db = getDb();
  const quote = await db.query.quoteSearches.findFirst({ where: eq(quoteSearches.id, id) });
  if (!quote) return Response.json({ error: "Quote not found." }, { status: 404 });
  const [appointment] = await db.select(appointmentFields).from(bookings)
    .where(and(linkedBookings(quote), ne(bookings.status, "cancelled"))).limit(1);
  return Response.json({
    quote: { ...quote, reference: `#${quote.referenceNumber ?? (1_000 + quote.id)}` },
    appointment: appointment ?? null,
  });
}

export async function POST(request: Request, context: RouteContext) {
  if (!requestIsSameOrigin(request)) return Response.json({ error: "Invalid request." }, { status: 403 });
  const auth = await getAdminApiSession();
  if (auth.response) return auth.response;
  const id = Number((await context.params).id);
  if (!Number.isInteger(id) || id < 1) return Response.json({ error: "Invalid quote." }, { status: 400 });

  const input = await request.json().catch(() => null) as { day?: unknown; time?: unknown } | null;
  const start = appointmentTime(input?.day, input?.time);
  if (!start) return Response.json({ error: "Choose a valid date and time (UK time)." }, { status: 400 });

  try {
    return await getDb().transaction(async (tx) => {
      const quote = await tx.query.quoteSearches.findFirst({ where: eq(quoteSearches.id, id) });
      if (!quote) return Response.json({ error: "Quote not found." }, { status: 404 });

      // Serialize the availability check and insert for bookings made from the quote log.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('mish.quote_log_calendar'))`);
      const [existing] = await tx.select(appointmentFields).from(bookings)
        .where(and(linkedBookings(quote), ne(bookings.status, "cancelled"))).limit(1);
      if (existing) return Response.json({ appointment: existing });

      const now = new Date();
      if (start <= now) return Response.json({ error: "Choose a time in the future." }, { status: 400 });

      const { details } = quote;
      const lockout = quote.serviceType === "vehicle_lockout";
      const keySituation = lockout ? details?.keySituation ?? (quote.hasWorkingKey ? "locked_inside" : "lost") : undefined;
      const service = keySituation === "lost" ? "All keys lost" : quoteServiceLabel(quote.serviceType);
      const jobMinutes = keySituation === "locked_inside" ? 45 : 60;
      const startsAt = start.toISOString();
      const endsAt = new Date(start.getTime() + jobMinutes * 60_000).toISOString();
      const [busyBookings, busyBlocks] = await Promise.all([
        tx.select({ id: bookings.id }).from(bookings).where(and(
          ne(bookings.status, "cancelled"), lt(bookings.startsAt, endsAt), gt(bookings.endsAt, startsAt),
        )).limit(1),
        tx.select({ id: bookingBlocks.id }).from(bookingBlocks)
          .where(and(lt(bookingBlocks.startsAt, endsAt), gt(bookingBlocks.endsAt, startsAt))).limit(1),
      ]);
      if (busyBookings.length || busyBlocks.length) {
        return Response.json({ error: "That time overlaps an appointment or blocked period. Choose another time." }, { status: 409 });
      }

      const reference = quote.referenceNumber;
      const previous = reference === null ? [] : await tx.select({ id: bookings.id }).from(bookings)
        .where(eq(bookings.referenceNumber, reference)).limit(1);
      const status = "confirmed";
      const bookingId = crypto.randomUUID();
      const timestamp = now.toISOString();
      const [saved] = await tx.insert(bookings).values({
        id: bookingId,
        quoteSearchId: quote.id,
        referenceNumber: previous.length ? null : reference,
        status,
        startsAt,
        appointmentAt: startsAt,
        endsAt,
        customerName: `Quote #${reference ?? (1_000 + quote.id)}`,
        contactNumber: "",
        vehicleRegistration: details?.registration ?? "",
        vehicleLocation: details?.address ?? "",
        vehiclePostcode: details?.postcode ?? "",
        vehicleLabel: `${quote.make} ${quote.model} · ${quoteVehicleYear(quote)}`,
        keyType: "quote_appointment",
        keyName: service,
        totalPricePence: details?.prices?.[0]?.pricePence ?? details?.pricePence ?? 0,
        depositPence: 0,
        jobMinutes,
        paymentStatus: "not_required",
        createdAt: timestamp,
        updatedAt: timestamp,
      }).onConflictDoNothing({ target: bookings.referenceNumber }).returning({ id: bookings.id });
      if (!saved) {
        const [raced] = await tx.select(appointmentFields).from(bookings)
          .where(and(linkedBookings(quote), ne(bookings.status, "cancelled"))).limit(1);
        if (raced) return Response.json({ appointment: raced });
        return Response.json({ error: "The calendar changed. Try saving the appointment again." }, { status: 409 });
      }
      return Response.json({ appointment: { id: bookingId, startsAt, status } }, { status: 201 });
    });
  } catch (error) {
    console.error("Unable to book quote", error);
    return Response.json({ error: "Unable to save the appointment. Try again." }, { status: 500 });
  }
}
