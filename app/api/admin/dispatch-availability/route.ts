import { and, asc, eq, gt, lt, ne } from "drizzle-orm";
import { getDb } from "@/db";
import { bookingBlocks, bookingHours, bookings, dispatchSettings } from "@/db/schema";
import { getAdminApiSession, requestIsSameOrigin } from "@/lib/admin-auth";
import { DISPATCH_SETTINGS_ID, ensureDispatchSettings } from "@/lib/booking-availability-server";
import { ukDateString, ukLocalToUtc } from "@/lib/booking-time";
import { isFullLockoutPostcode, MAX_LOCKOUT_COVERAGE_MINUTES } from "@/lib/lockout-coverage";
import { postcodeFromCoordinates } from "@/lib/postcode-server";
import { normaliseUKPostcode } from "@/lib/travel-time-server";

export const dynamic = "force-dynamic";

async function dashboard() {
  const db = getDb(); const settings = await ensureDispatchSettings(); const now = new Date();
  const [hours, activeBookings, activeBlocks, blocks] = await Promise.all([
    db.select().from(bookingHours).orderBy(asc(bookingHours.weekday)),
    db.select().from(bookings).where(and(ne(bookings.status, "cancelled"), lt(bookings.startsAt, now.toISOString()), gt(bookings.endsAt, now.toISOString()))),
    db.select().from(bookingBlocks).where(and(lt(bookingBlocks.startsAt, now.toISOString()), gt(bookingBlocks.endsAt, now.toISOString()))),
    db.select().from(bookingBlocks).orderBy(asc(bookingBlocks.startsAt)),
  ]);
  const date = ukDateString(now); const weekday = ukLocalToUtc(date, "12:00").getUTCDay();
  const schedule = hours.find((row) => row.weekday === weekday) ?? { weekday, enabled: weekday !== 0, opensAt: "10:00", closesAt: "22:00" };
  const operating = schedule.enabled && now >= ukLocalToUtc(date, schedule.opensAt) && now < ukLocalToUtc(date, schedule.closesAt);
  const activeBooking = activeBookings[0]; const appointmentAt = activeBooking ? new Date(activeBooking.appointmentAt ?? activeBooking.startsAt) : null;
  const status = !operating ? "Closed" : activeBlocks.length ? "Unavailable" : activeBooking ? (appointmentAt && now >= appointmentAt ? "On job" : "Travelling to appointment") : "Available";
  const detectedLocation = operating && settings.liveLocationTrackingEnabled && settings.livePostcode ? settings.livePostcode : activeBooking?.vehiclePostcode || settings.operatingBasePostcode;
  return { settings, hours, blocks, status, operating, trackingAllowed: operating && settings.liveLocationTrackingEnabled, detectedLocation, now: now.toISOString() };
}

export async function GET() {
  const auth = await getAdminApiSession(); if (auth.response) return auth.response;
  return Response.json(await dashboard(), { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request) {
  if (!requestIsSameOrigin(request)) return Response.json({ error: "Invalid request." }, { status: 403 });
  const auth = await getAdminApiSession(); if (auth.response) return auth.response;
  try {
    const input = await request.json() as Record<string, unknown>; const db = getDb(); const now = new Date().toISOString();
    if (input.action === "settings") {
      if (typeof input.operatingBasePostcode !== "string" || !isFullLockoutPostcode(input.operatingBasePostcode)) {
        throw new Error("Enter a full UK dispatch postcode.");
      }
      const operatingBasePostcode = normaliseUKPostcode(input.operatingBasePostcode);
      const defaultBufferMinutes = Math.max(0, Math.min(120, Math.floor(Number(input.defaultBufferMinutes))));
      const lockoutCoverageMinutes = input.lockoutCoverageMinutes;
      if (lockoutCoverageMinutes !== undefined && (
        typeof lockoutCoverageMinutes !== "number" || !Number.isInteger(lockoutCoverageMinutes) ||
        lockoutCoverageMinutes < 1 || lockoutCoverageMinutes > MAX_LOCKOUT_COVERAGE_MINUTES
      )) {
        throw new Error(`Enter a whole number from 1 to ${MAX_LOCKOUT_COVERAGE_MINUTES} for the maximum lockout drive time.`);
      }
      await ensureDispatchSettings();
      await db.update(dispatchSettings).set({
        operatingBasePostcode,
        lockoutCoverageMinutes,
        defaultBufferMinutes,
        liveLocationTrackingEnabled: Boolean(input.liveLocationTrackingEnabled),
        trackingOnlyDuringOperatingHours: true,
        updatedAt: now,
      }).where(eq(dispatchSettings.id, DISPATCH_SETTINGS_ID));
      return Response.json(await dashboard());
    }
    if (input.action === "hours") {
      const rows = input.hours as Array<{ weekday: number; enabled: boolean; opensAt: string; closesAt: string }>;
      for (const row of rows) await db.insert(bookingHours).values({ weekday: row.weekday, enabled: Boolean(row.enabled), opensAt: row.opensAt, closesAt: row.closesAt }).onConflictDoUpdate({ target: bookingHours.weekday, set: { enabled: Boolean(row.enabled), opensAt: row.opensAt, closesAt: row.closesAt } });
      return Response.json(await dashboard());
    }
    if (input.action === "live_location") {
      const current = await ensureDispatchSettings(); const view = await dashboard();
      if (!current.liveLocationTrackingEnabled) throw new Error("Live-location tracking is switched off.");
      if (current.trackingOnlyDuringOperatingHours && !view.operating) throw new Error("Location is only recorded during operating hours.");
      const latitude = Number(input.latitude); const longitude = Number(input.longitude);
      if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) throw new Error("A valid device location was not supplied.");
      const livePostcode = await postcodeFromCoordinates(latitude, longitude);
      await db.update(dispatchSettings).set({ livePostcode, liveLatitude: String(latitude), liveLongitude: String(longitude), liveLocationUpdatedAt: now, updatedAt: now }).where(eq(dispatchSettings.id, DISPATCH_SETTINGS_ID));
      return Response.json(await dashboard());
    }
    throw new Error("Unknown dispatch action.");
  } catch (error) { return Response.json({ error: error instanceof Error ? error.message : "Unable to update dispatch settings." }, { status: 400 }); }
}
