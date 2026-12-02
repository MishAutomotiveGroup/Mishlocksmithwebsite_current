import { getCallAvailability } from "@/lib/call-availability-server";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const status = await getCallAvailability();
    return Response.json({ available: status.available }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Call availability lookup failed", error);
    return Response.json({ available: false }, { headers: { "Cache-Control": "no-store" } });
  }
}
