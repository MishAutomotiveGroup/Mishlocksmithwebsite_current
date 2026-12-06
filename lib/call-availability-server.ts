import { and, gt, inArray, lte } from "drizzle-orm";
import { getDb } from "@/db";
import { bookingHours, bookings, callAvailabilitySettings, callBlocks, callHours } from "@/db/schema";
import { ukDateString, ukLocalToUtc } from "@/lib/booking-time";
import type { PublicCallAvailability } from "@/lib/call-availability";

export type CallAvailabilityResult = Omit<PublicCallAvailability, "reason"> & {
  reason: "available" | "outside_hours" | "manual_off" | "blocked" | "in_job";
  overrideMode: "auto" | "on" | "off";
};

const weekdayNumbers: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

function clockMinutes(value: string) {
  const match = value.match(/^(\d{2}):(\d{2})$/);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

function londonClock(date: Date) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const part = (type: string) => parts.find((entry) => entry.type === type)?.value ?? "";
  return { weekday: weekdayNumbers[part("weekday")] ?? 0, minutes: Number(part("hour")) * 60 + Number(part("minute")) };
}

export async function getCallAvailability(at = new Date()): Promise<CallAvailabilityResult> {
  const db = getDb();
  const now = at.toISOString();
  const [settingsRows, hours, operatingHours, blocks, activeBookings] = await Promise.all([
    db.select().from(callAvailabilitySettings).limit(1),
    db.select().from(callHours),
    db.select().from(bookingHours),
    db.select().from(callBlocks).where(and(lte(callBlocks.startsAt, now), gt(callBlocks.endsAt, now))),
    db.select({ startsAt: bookings.startsAt, appointmentAt: bookings.appointmentAt, endsAt: bookings.endsAt, status: bookings.status })
      .from(bookings)
      .where(inArray(bookings.status, ["confirmed", "deposit_pending"])),
  ]);
  const settings = settingsRows[0];

  const overrideMode = settings?.overrideMode === "on" || settings?.overrideMode === "off" ? settings.overrideMode : "auto";
  const current = londonClock(at);
  const operating = operatingHours.find((row) => row.weekday === current.weekday)
    ?? { enabled: current.weekday !== 0, opensAt: "10:00", closesAt: "22:00" };
  const calling = hours.find((row) => row.weekday === current.weekday) ?? operating;
  const opens = clockMinutes(operating.opensAt > calling.opensAt ? operating.opensAt : calling.opensAt);
  const closingTime = operating.closesAt < calling.closesAt ? operating.closesAt : calling.closesAt;
  const closes = clockMinutes(closingTime);
  const insideHours = operating.enabled && calling.enabled && opens !== null && closes !== null
    && current.minutes >= opens && current.minutes < closes;
  if (!insideHours) return { available: false, reason: "outside_hours", overrideMode, closesAt: null };

  const inJob = activeBookings.some((booking) => {
    const jobStarts = new Date(booking.appointmentAt ?? booking.startsAt).getTime();
    const jobEnds = new Date(booking.endsAt).getTime();
    return at.getTime() >= jobStarts && at.getTime() < jobEnds;
  });
  if (inJob) return { available: false, reason: "in_job", overrideMode, closesAt: null };
  if (blocks.length) return { available: false, reason: "blocked", overrideMode, closesAt: null };
  if (overrideMode === "off") return { available: false, reason: "manual_off", overrideMode, closesAt: null };

  return {
    available: true, reason: "available", overrideMode,
    closesAt: ukLocalToUtc(ukDateString(at), closingTime).toISOString(),
  };
}
