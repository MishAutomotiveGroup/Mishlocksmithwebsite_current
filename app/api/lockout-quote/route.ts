import { requestIsSameOrigin } from "@/lib/admin-auth";
import { calculateBookingAvailability } from "@/lib/booking-availability-server";
import { OUTSIDE_LOCKOUT_AREA } from "@/lib/lockout-coverage";
import { checkLockoutCoverage, checkLockoutPostcodeCoverage, LockoutCoverageError } from "@/lib/lockout-coverage-server";
import { createLockoutReference } from "@/lib/quote-reference-server";

export async function POST(request: Request) {
  if (!requestIsSameOrigin(request)) {
    return Response.json({ error: "Invalid request." }, { status: 403 });
  }

  const input = await request.json().catch(() => null) as {
    make?: unknown; model?: unknown; year?: unknown; generation?: unknown; placeId?: unknown; postcode?: unknown;
  } | null;
  const make = typeof input?.make === "string" ? input.make.trim() : "";
  const model = typeof input?.model === "string" ? input.model.trim() : "";
  const year = typeof input?.year === "number" ? input.year : NaN;
  const generation = typeof input?.generation === "string" ? input.generation.trim() : "";
  if (!make || !model || !Number.isInteger(year) || year < 1950 || year > 2100 || [make, model, generation].some((value) => value.length > 150)) {
    return Response.json({ error: "Complete the vehicle make, model and year." }, { status: 400 });
  }

  try {
    let postcode: string | null;
    let address: string | undefined;
    if (input?.placeId) {
      const coverage = await checkLockoutCoverage(input.placeId);
      postcode = coverage.covered ? coverage.location.postcode : null;
      address = coverage.covered ? coverage.location.address : undefined;
    } else {
      postcode = await checkLockoutPostcodeCoverage(input?.postcode);
    }
    if (!postcode) return Response.json({ error: OUTSIDE_LOCKOUT_AREA }, { status: 422 });

    const availability = await calculateBookingAvailability("vehicle-lockout", "universal", postcode);
    const earliest = availability.slots[0];
    if (!earliest || typeof earliest.pricePence !== "number") {
      return Response.json({ error: "No lockout appointments are currently available online. Contact us to check availability." }, { status: 422 });
    }

    const reference = await createLockoutReference({ make, model, year, generation });
    return Response.json(
      { pricePence: earliest.pricePence, reference: `#${reference}`, location: address ?? postcode },
      { headers: { "Cache-Control": "private, no-store" }, status: 201 },
    );
  } catch (error) {
    if (error instanceof LockoutCoverageError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    console.error("Unable to calculate lockout quote", error);
    return Response.json({ error: "Unable to calculate your quote right now. Try again or contact us." }, { status: 502 });
  }
}
