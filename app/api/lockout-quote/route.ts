import { requestIsSameOrigin } from "@/lib/admin-auth";
import { OUTSIDE_LOCKOUT_AREA } from "@/lib/lockout-coverage";
import { checkLockoutCoverage, checkLockoutPostcodeCoverage, LockoutCoverageError } from "@/lib/lockout-coverage-server";
import { lockoutPricePence, lockoutQuotePrices, type LockoutPricing } from "@/lib/lockout-pricing";
import { createLockoutReference } from "@/lib/quote-reference-server";
import { quoteRegistration } from "@/lib/quote-details";
import { getSpareKeyGuidePrice } from "@/lib/spare-key-guide-server";

export async function POST(request: Request) {
  const enquiredAt = new Date();
  if (!requestIsSameOrigin(request)) {
    return Response.json({ error: "Invalid request." }, { status: 403 });
  }

  const input = await request.json().catch(() => null) as {
    make?: unknown; model?: unknown; year?: unknown; generation?: unknown; recordId?: unknown;
    placeId?: unknown; postcode?: unknown; keySituation?: unknown; registration?: unknown;
  } | null;
  const make = typeof input?.make === "string" ? input.make.trim() : "";
  const model = typeof input?.model === "string" ? input.model.trim() : "";
  const year = typeof input?.year === "number" ? input.year : NaN;
  const generation = typeof input?.generation === "string" ? input.generation.trim() : "";
  const recordId = typeof input?.recordId === "string" ? input.recordId.trim() : "";
  if (!make || !model || !Number.isInteger(year) || year < 1950 || year > 2100 || recordId.length > 300 || [make, model, generation].some((value) => value.length > 150)) {
    return Response.json({ error: "Complete the vehicle make, model and year." }, { status: 400 });
  }
  const keySituation = input?.keySituation ?? "locked_inside";
  if (keySituation !== "locked_inside" && keySituation !== "lost") {
    return Response.json({ error: "Choose whether the keys are locked inside or lost." }, { status: 400 });
  }

  try {
    let location: { address: string; postcode?: string; driveSeconds: number; pricing: LockoutPricing } | null;
    if (input?.placeId) {
      const coverage = await checkLockoutCoverage(input.placeId);
      location = coverage.covered
        ? { address: coverage.location.address, postcode: coverage.location.postcode, driveSeconds: coverage.driveSeconds, pricing: coverage.pricing }
        : null;
    } else {
      const coverage = await checkLockoutPostcodeCoverage(input?.postcode);
      location = coverage && { address: coverage.postcode, ...coverage };
    }
    if (!location) return Response.json({ error: OUTSIDE_LOCKOUT_AREA }, { status: 422 });

    const spareKeyPrice = await getSpareKeyGuidePrice({ make, model, year, generation, recordId })
      .catch((error: unknown) => {
        console.error("Unable to look up the lockout spare-key price", error);
        return null;
      });
    const lockout = lockoutPricePence(location.driveSeconds, enquiredAt, location.pricing);
    const prices = lockoutQuotePrices(keySituation, lockout, spareKeyPrice, location.pricing);
    const reference = await createLockoutReference({ make, model, year, generation }, {
      hasWorkingKey: keySituation === "locked_inside",
      resultStatus: prices[0].pricePence === null ? "manual_check" : "matched",
      keySituation,
      registration: quoteRegistration(input?.registration),
      address: location.address,
      postcode: location.postcode,
      prices,
    });
    return Response.json(
      { pricePence: prices[0].pricePence, prices, reference: `#${reference}`, location: location.address },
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
