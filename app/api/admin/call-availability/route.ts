import { desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { callAvailabilitySettings, callBlocks, callHours, contactEnquiries } from "@/db/schema";
import { getAdminApiSession, requestIsSameOrigin } from "@/lib/admin-auth";
import { getCallAvailability } from "@/lib/call-availability-server";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await getAdminApiSession();
  if (auth.response) return auth.response;
  const db = getDb();
  const [settingsRows, hours, blocks, enquiries, current] = await Promise.all([
    db.select().from(callAvailabilitySettings).limit(1),
    db.select().from(callHours),
    db.select().from(callBlocks).orderBy(callBlocks.startsAt),
    db.select().from(contactEnquiries).orderBy(desc(contactEnquiries.createdAt)).limit(100),
    getCallAvailability(),
  ]);
  return Response.json({ settings: settingsRows[0] ?? { id: "main", overrideMode: "auto" }, hours, blocks, enquiries, current });
}

export async function POST(request: Request) {
  if (!requestIsSameOrigin(request)) return Response.json({ error: "Invalid request." }, { status: 403 });
  const auth = await getAdminApiSession();
  if (auth.response) return auth.response;
  try {
    const input = await request.json() as Record<string, unknown>;
    const db = getDb();
    if (input.action === "settings") {
      const overrideMode = String(input.overrideMode ?? "");
      if (!["auto", "on", "off"].includes(overrideMode)) throw new Error("Choose a valid call-button setting.");
      await db.insert(callAvailabilitySettings).values({ id: "main", overrideMode, updatedAt: new Date().toISOString() })
        .onConflictDoUpdate({ target: callAvailabilitySettings.id, set: { overrideMode, updatedAt: new Date().toISOString() } });
      return Response.json({ saved: true });
    }
    if (input.action === "hours") {
      const rows = Array.isArray(input.hours) ? input.hours : [];
      for (const value of rows) {
        const row = value as Record<string, unknown>;
        const weekday = Number(row.weekday);
        const opensAt = String(row.opensAt ?? "");
        const closesAt = String(row.closesAt ?? "");
        if (!Number.isInteger(weekday) || weekday < 0 || weekday > 6 || !/^\d{2}:\d{2}$/.test(opensAt) || !/^\d{2}:\d{2}$/.test(closesAt)) throw new Error("Enter valid calling hours.");
        await db.insert(callHours).values({ weekday, enabled: Boolean(row.enabled), opensAt, closesAt })
          .onConflictDoUpdate({ target: callHours.weekday, set: { enabled: Boolean(row.enabled), opensAt, closesAt } });
      }
      return Response.json({ saved: true });
    }
    if (input.action === "block") {
      const startsAt = new Date(String(input.startsAt ?? ""));
      const endsAt = new Date(String(input.endsAt ?? ""));
      if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime()) || endsAt <= startsAt) throw new Error("Enter a valid blocked time range.");
      await db.insert(callBlocks).values({ id: crypto.randomUUID(), startsAt: startsAt.toISOString(), endsAt: endsAt.toISOString(), reason: String(input.reason ?? "Unavailable").trim() || "Unavailable", createdAt: new Date().toISOString() });
      return Response.json({ saved: true }, { status: 201 });
    }
    if (input.action === "delete_block") {
      await db.delete(callBlocks).where(eq(callBlocks.id, String(input.id ?? "")));
      return Response.json({ deleted: true });
    }
    if (input.action === "enquiry_status") {
      const status = String(input.status ?? "");
      if (!["new", "read", "resolved"].includes(status)) throw new Error("Choose a valid enquiry status.");
      await db.update(contactEnquiries).set({ status }).where(eq(contactEnquiries.id, String(input.id ?? "")));
      return Response.json({ saved: true });
    }
    throw new Error("Unknown call availability action.");
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Unable to save call availability." }, { status: 400 });
  }
}
