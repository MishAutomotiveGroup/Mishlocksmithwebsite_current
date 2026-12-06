import { getCallAvailability } from "@/lib/call-availability-server";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { available, reason, closesAt } = await getCallAvailability();
    const publicReason = reason === "available" || reason === "outside_hours" ? reason : null;
    return Response.json({ available, reason: publicReason, closesAt }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Call availability lookup failed", error);
    return Response.json({ available: false, reason: null, closesAt: null }, { headers: { "Cache-Control": "no-store" } });
  }
}
