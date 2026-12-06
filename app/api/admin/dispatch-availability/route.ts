import { and, asc, eq, gt, lt, ne } from "drizzle-orm";
import { getDb } from "@/db";
import { bookingBlocks, bookingHours, bookings, dispatchSettings } from "@/db/schema";
import { getAdminApiSession, requestIsSameOrigin } from "@/lib/admin-auth";
import { DISPATCH_SETTINGS_ID, ensureDispatchSettings } from "@/lib/booking-availability-server";
import { ukDateString, ukLocalToUtc } from "@/lib/booking-time";
import { getClosedOverride, setClosedOverride } from "@/lib/call-availability-server";
import { isFullLockoutPostcode, MAX_LOCKOUT_COVERAGE_MINUTES } from "@/lib/lockout-coverage";
import { LOCKOUT_PRICING_FIELDS, LOCKOUT_PRICING_KEYS, type LockoutPricing } from "@/lib/lockout-pricing";
import { normaliseUKPostcode } from "@/lib/travel-time-server";

export const dynamic = "force-dynamic";

async function dashboard() {
  const db = getDb(); const settings = await ensureDispatchSettings(); const now = new Date();
  const [hours, activeBookings, activeBlocks, blocks, closedOverride] = await Promise.all([
    db.select().from(bookingHours).orderBy(asc(bookingHours.weekday)),
    db.select().from(bookings).where(and(ne(bookings.status, "cancelled"), lt(bookings.startsAt, now.toISOString()), gt(bookings.endsAt, now.toISOString()))),
    db.select().from(bookingBlocks).where(and(lt(bookingBlocks.startsAt, now.toISOString()), gt(bookingBlocks.endsAt, now.toISOString()))),
    db.select().from(bookingBlocks).orderBy(asc(bookingBlocks.startsAt)),
    getClosedOverride(),
  ]);
  const date = ukDateString(now); const weekday = ukLocalToUtc(date, "12:00").getUTCDay();
  const schedule = hours.find((row) => row.weekday === weekday) ?? { weekday, enabled: weekday !== 0, opensAt: "10:00", closesAt: "22:00" };
  const operating = schedule.enabled && now >= ukLocalToUtc(date, schedule.opensAt) && now < ukLocalToUtc(date, schedule.closesAt);
  const activeBooking = activeBookings[0]; const appointmentAt = activeBooking ? new Date(activeBooking.appointmentAt ?? activeBooking.startsAt) : null;
  const status = closedOverride || !operating ? "Closed" : activeBlocks.length ? "Unavailable" : activeBooking ? (appointmentAt && now >= appointmentAt ? "On job" : "Travelling to appointment") : "Available";
  return { settings, hours, blocks, status, closedOverride };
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
    if (input.action === "closed_override") {
      if (typeof input.closed !== "boolean") throw new Error("Choose whether the close override is on or off.");
      await setClosedOverride(input.closed);
      return Response.json(await dashboard());
    }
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
        updatedAt: now,
      }).where(eq(dispatchSettings.id, DISPATCH_SETTINGS_ID));
      return Response.json(await dashboard());
    }
    if (input.action === "hours") {
      const rows = input.hours as Array<{ weekday: number; enabled: boolean; opensAt: string; closesAt: string }>;
      for (const row of rows) await db.insert(bookingHours).values({ weekday: row.weekday, enabled: Boolean(row.enabled), opensAt: row.opensAt, closesAt: row.closesAt }).onConflictDoUpdate({ target: bookingHours.weekday, set: { enabled: Boolean(row.enabled), opensAt: row.opensAt, closesAt: row.closesAt } });
      return Response.json(await dashboard());
    }
    if (input.action === "pricing") {
      const pricing: Partial<LockoutPricing> = {};
      for (const key of LOCKOUT_PRICING_KEYS) {
        const value = input[key];
        const { label, max } = LOCKOUT_PRICING_FIELDS[key];
        if (typeof value !== "number" || !Number.isInteger(value) || value < 0 || value > max * 100) {
          throw new Error(`Enter a valid value for ${label.toLowerCase()}.`);
        }
        pricing[key] = value;
      }
      await ensureDispatchSettings();
      await db.update(dispatchSettings).set({ ...pricing, updatedAt: now }).where(eq(dispatchSettings.id, DISPATCH_SETTINGS_ID));
      return Response.json(await dashboard());
    }
    throw new Error("Unknown dispatch action.");
  } catch (error) { return Response.json({ error: error instanceof Error ? error.message : "Unable to update dispatch settings." }, { status: 400 }); }
}
