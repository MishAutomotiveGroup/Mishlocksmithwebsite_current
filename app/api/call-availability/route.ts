import { getCallAvailability } from "@/lib/call-availability-server";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return Response.json(await getCallAvailability(), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Call availability lookup failed", error);
    return Response.json({ available: false, reason: null, closesAt: null }, { headers: { "Cache-Control": "no-store" } });
  }
}
