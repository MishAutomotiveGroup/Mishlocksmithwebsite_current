import { requestIsSameOrigin } from "@/lib/admin-auth";
import { OUTSIDE_LOCKOUT_AREA } from "@/lib/lockout-coverage";
import { checkLockoutCoverage, LockoutCoverageError } from "@/lib/lockout-coverage-server";
import { createQuoteReference } from "@/lib/quote-reference-server";
import { quoteRegistration } from "@/lib/quote-details";
import { getSpareKeyGuidePrice } from "@/lib/spare-key-guide-server";
import { allKeysLostSurchargePence } from "@/lib/spare-key-pricing";
import { findVehicleCatalogueOption } from "@/lib/vehicle-catalogue";

export async function POST(request: Request) {
  if (!requestIsSameOrigin(request)) {
    return Response.json({ error: "Invalid request." }, { status: 403 });
  }

  const input = await request.json().catch(() => null) as {
    recordId?: unknown;
    hasWorkingKey?: unknown;
    placeId?: unknown;
    sessionToken?: unknown;
    registration?: unknown;
    vehicleYear?: unknown;
  } | null;
  const recordId = typeof input?.recordId === "string" ? input.recordId.trim() : "";
  const hasWorkingKey = input?.hasWorkingKey;
  const vehicle = recordId.length <= 300 ? findVehicleCatalogueOption(recordId) : null;
  if (!vehicle) {
    return Response.json({ error: "Choose a vehicle generation." }, { status: 400 });
  }
  if (typeof hasWorkingKey !== "boolean") {
    return Response.json({ error: "Tell us whether you have a working key." }, { status: 400 });
  }
  const sessionToken = typeof input?.sessionToken === "string" && /^[A-Za-z0-9-]{16,128}$/.test(input.sessionToken)
    ? input.sessionToken
    : undefined;

  try {
    const coverage = await checkLockoutCoverage(input?.placeId, sessionToken);
    if (!coverage.covered) return Response.json({ error: OUTSIDE_LOCKOUT_AREA }, { status: 422 });

    const { make, model, yearFrom, yearTo, generation } = vehicle;
    const vehicleYear = input?.vehicleYear;
    const exactYear = typeof vehicleYear === "number" && Number.isInteger(vehicleYear)
      && vehicleYear >= yearFrom && vehicleYear <= (yearTo ?? new Date().getFullYear() + 1) ? vehicleYear : undefined;
    const sparePrice = await getSpareKeyGuidePrice({ make, model, year: yearFrom, generation, recordId });
    const pricePence = sparePrice === null ? null : sparePrice + (hasWorkingKey ? 0 : allKeysLostSurchargePence);
    const reference = await createQuoteReference({
      make, model, year: yearFrom, yearTo, generation,
      hasWorkingKey,
      serviceType: hasWorkingKey ? "spare_key" : "all_keys_lost",
      resultStatus: pricePence === null ? "manual_check" : "matched",
      sourcePage: "spare-car-key",
      details: {
        registration: quoteRegistration(input?.registration),
        exactYear,
        address: coverage.location.address,
        postcode: coverage.location.postcode,
        pricePence,
      },
    });
    return Response.json({ pricePence, reference: `#${reference}`, location: coverage.location.address }, {
      headers: { "Cache-Control": "private, no-store" },
      status: 201,
    });
  } catch (error) {
    if (error instanceof LockoutCoverageError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    console.error("Unable to calculate spare-key quote", error);
    return Response.json({ error: "Unable to calculate your quote right now. Try again or contact us." }, { status: 502 });
  }
}
