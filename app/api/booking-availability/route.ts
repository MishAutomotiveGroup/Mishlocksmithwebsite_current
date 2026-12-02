import { calculateBookingAvailability } from "@/lib/booking-availability-server";
import type { BookableKeyType } from "@/lib/booking-options";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const result = await calculateBookingAvailability(
      url.searchParams.get("recordId") ?? "",
      url.searchParams.get("keyType") as BookableKeyType,
      url.searchParams.get("postcode") ?? "",
      url.searchParams.get("candidateStartsAt"),
      url.searchParams.get("serviceType") === "akl" ? "akl" : "add_key",
    );
    return Response.json(result);
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Unable to calculate appointment times." }, { status: 400 });
  }
}
