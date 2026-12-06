import { requestIsSameOrigin } from "@/lib/admin-auth";
import { createQuoteReference } from "@/lib/quote-reference-server";
import { getSpareKeyGuidePrice } from "@/lib/spare-key-guide-server";
import { findVehicleCatalogueOption } from "@/lib/vehicle-catalogue";

const allKeysLostSurchargePence = 10_000;

export async function POST(request: Request) {
  if (!requestIsSameOrigin(request)) {
    return Response.json({ error: "Invalid request." }, { status: 403 });
  }

  const input = await request.json().catch(() => null) as {
    recordId?: unknown;
    hasWorkingKey?: unknown;
    location?: unknown;
  } | null;
  const recordId = typeof input?.recordId === "string" ? input.recordId.trim() : "";
  const hasWorkingKey = input?.hasWorkingKey;
  const location = typeof input?.location === "string" ? input.location.trim() : "";
  const vehicle = recordId.length <= 300 ? findVehicleCatalogueOption(recordId) : null;
  if (!vehicle) {
    return Response.json({ error: "Choose a vehicle generation." }, { status: 400 });
  }
  if (typeof hasWorkingKey !== "boolean") {
    return Response.json({ error: "Tell us whether you have a working key." }, { status: 400 });
  }
  if (!location || location.length > 200) {
    return Response.json({ error: "Enter the vehicle’s address or postcode." }, { status: 400 });
  }

  try {
    const { make, model, yearFrom, yearTo, generation } = vehicle;
    const sparePrice = await getSpareKeyGuidePrice({ make, model, year: yearFrom, generation, recordId });
    const pricePence = sparePrice === null ? null : sparePrice + (hasWorkingKey ? 0 : allKeysLostSurchargePence);
    const reference = await createQuoteReference({
      make, model, year: yearFrom, yearTo, generation,
      hasWorkingKey,
      serviceType: hasWorkingKey ? "spare_key" : "all_keys_lost",
      resultStatus: pricePence === null ? "manual_check" : "matched",
      sourcePage: "spare-car-key",
    });
    return Response.json({ pricePence, reference: `#${reference}` }, {
      headers: { "Cache-Control": "private, no-store" },
      status: 201,
    });
  } catch (error) {
    console.error("Unable to calculate spare-key quote", error);
    return Response.json({ error: "Unable to calculate your quote right now. Try again or contact us." }, { status: 502 });
  }
}
