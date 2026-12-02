import { and, gt, inArray, lte } from "drizzle-orm";
import { getDb } from "@/db";
import { bookings, callAvailabilitySettings, callBlocks, callHours } from "@/db/schema";

export type CallAvailabilityResult = {
  available: boolean;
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
  const [settingsRows, hours, blocks, activeBookings] = await Promise.all([
    db.select().from(callAvailabilitySettings).limit(1),
    db.select().from(callHours),
    db.select().from(callBlocks).where(and(lte(callBlocks.startsAt, now), gt(callBlocks.endsAt, now))),
    db.select({ startsAt: bookings.startsAt, appointmentAt: bookings.appointmentAt, endsAt: bookings.endsAt, status: bookings.status })
      .from(bookings)
      .where(inArray(bookings.status, ["confirmed", "deposit_pending"])),
  ]);
  const settings = settingsRows[0];

  const overrideMode = settings?.overrideMode === "on" || settings?.overrideMode === "off" ? settings.overrideMode : "auto";
  const inJob = activeBookings.some((booking) => {
    const jobStarts = new Date(booking.appointmentAt ?? booking.startsAt).getTime();
    const jobEnds = new Date(booking.endsAt).getTime();
    return at.getTime() >= jobStarts && at.getTime() < jobEnds;
  });
  if (inJob) return { available: false, reason: "in_job", overrideMode };
  if (blocks.length) return { available: false, reason: "blocked", overrideMode };
  if (overrideMode === "off") return { available: false, reason: "manual_off", overrideMode };
  if (overrideMode === "on") return { available: true, reason: "available", overrideMode };

  const current = londonClock(at);
  const today = hours.find((row) => row.weekday === current.weekday);
  const defaultEnabled = current.weekday !== 0;
  const enabled = today?.enabled ?? defaultEnabled;
  const opens = clockMinutes(today?.opensAt ?? "10:00");
  const closes = clockMinutes(today?.closesAt ?? "22:00");
  const insideHours = enabled && opens !== null && closes !== null && current.minutes >= opens && current.minutes < closes;
  return insideHours
    ? { available: true, reason: "available", overrideMode }
    : { available: false, reason: "outside_hours", overrideMode };
}
