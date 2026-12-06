import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { bookingHours, callAvailabilitySettings } from "@/db/schema";
import { ukDateString, ukLocalToUtc } from "@/lib/booking-time";
import type { PublicCallAvailability } from "@/lib/call-availability";

const weekdayNumbers: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
const CALL_SETTINGS_ID = "main";
const CLOSED_OVERRIDE = "closed";

export async function getClosedOverride() {
  const [settings] = await getDb().select({ overrideMode: callAvailabilitySettings.overrideMode })
    .from(callAvailabilitySettings).where(eq(callAvailabilitySettings.id, CALL_SETTINGS_ID));
  return settings?.overrideMode === CLOSED_OVERRIDE;
}

export async function setClosedOverride(closed: boolean) {
  const values = { overrideMode: closed ? CLOSED_OVERRIDE : "auto", updatedAt: new Date().toISOString() };
  await getDb().insert(callAvailabilitySettings).values({ id: CALL_SETTINGS_ID, ...values })
    .onConflictDoUpdate({ target: callAvailabilitySettings.id, set: values });
}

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

export async function getCallAvailability(at = new Date()): Promise<PublicCallAvailability> {
  if (await getClosedOverride()) return { available: false, reason: "manual_closed", closesAt: null };

  const current = londonClock(at);
  const [hours] = await getDb().select().from(bookingHours).where(eq(bookingHours.weekday, current.weekday));
  const { enabled, opensAt, closesAt } = hours
    ?? { enabled: current.weekday !== 0, opensAt: "10:00", closesAt: "22:00" };
  const opens = clockMinutes(opensAt);
  const closes = clockMinutes(closesAt);
  const insideHours = enabled && opens !== null && closes !== null
    && current.minutes >= opens && current.minutes < closes;
  if (!insideHours) return { available: false, reason: "outside_hours", closesAt: null };

  return {
    available: true,
    reason: "available",
    closesAt: ukLocalToUtc(ukDateString(at), closesAt).toISOString(),
  };
}
