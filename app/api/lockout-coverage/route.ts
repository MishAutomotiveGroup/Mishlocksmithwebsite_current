import { requestIsSameOrigin } from "@/lib/admin-auth";
import { ensureDispatchSettings } from "@/lib/booking-availability-server";
import { googleAddressDetails } from "@/lib/google-address-server";
import { normaliseUKPostcode } from "@/lib/travel-time-server";

const COVERAGE_LIMIT_SECONDS = 50 * 60;
const UK_POSTCODE = /^(?:[A-Z]{1,2}\d[A-Z\d]?|GIR)\s?\d[A-Z]{2}$/i;
const LOCATION_ERROR = "We couldn’t find a driving route to that location. Try a full UK postcode or address.";
const SERVICE_ERROR = "We couldn’t check coverage right now.";

type RoutesResponse = {
  routes?: Array<{ duration?: string }>;
  geocodingResults?: {
    destination?: { placeId?: string; partialMatch?: boolean };
  };
};

export async function POST(request: Request) {
  if (!requestIsSameOrigin(request)) {
    return Response.json({ error: "Invalid request." }, { status: 403 });
  }
  const body: { location?: unknown } | null = await request.json().catch(() => null);
  const input = typeof body?.location === "string" ? body.location.trim() : "";
  if (input.length < 3 || input.length > 200) {
    return Response.json({ error: "Enter a UK address or postcode." }, { status: 400 });
  }

  const mapsKey = process.env.GOOGLE_MAPS_API_KEY;
  const routesKey = process.env.GOOGLE_ROUTES_API_KEY || mapsKey;
  if (!routesKey) return Response.json({ error: SERVICE_ERROR }, { status: 503 });

  try {
    const postcode = UK_POSTCODE.test(input) ? normaliseUKPostcode(input) : null;
    const { operatingBasePostcode } = await ensureDispatchSettings();
    const response = await fetch("https://routes.googleapis.com/directions/v2:computeRoutes", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": routesKey,
        "X-Goog-FieldMask": "routes.duration,geocodingResults.destination",
      },
      body: JSON.stringify({
        origin: { address: `${operatingBasePostcode}, UK` },
        destination: { address: postcode ? `${postcode}, UK` : input },
        regionCode: "uk",
        travelMode: "DRIVE",
        routingPreference: "TRAFFIC_UNAWARE",
      }),
      signal: AbortSignal.timeout(8_000),
    });
    if (response.status === 404) return Response.json({ error: LOCATION_ERROR }, { status: 422 });
    if (!response.ok) {
      console.warn("Google Routes coverage request failed", response.status);
      return Response.json({ error: SERVICE_ERROR }, { status: 502 });
    }

    const route = (await response.json()) as RoutesResponse;
    const destination = route.geocodingResults?.destination;
    const duration = route.routes?.[0]?.duration;
    if (!duration || !/^\d+(?:\.\d+)?s$/.test(duration) || !destination?.placeId || destination.partialMatch) {
      return Response.json({ error: LOCATION_ERROR }, { status: 422 });
    }

    const headers = { "Cache-Control": "private, no-store" };
    if (Number(duration.slice(0, -1)) >= COVERAGE_LIMIT_SECONDS) {
      return Response.json({ covered: false }, { headers });
    }
    if (postcode) return Response.json({ covered: true, location: { postcode, address: postcode } }, { headers });

    const details = await googleAddressDetails(mapsKey || routesKey, destination.placeId);
    if (!details?.postcode || !UK_POSTCODE.test(details.postcode)) {
      return Response.json({ error: "Try entering your full UK postcode to confirm this location." }, { status: 422 });
    }
    return Response.json({
      covered: true,
      location: { postcode: normaliseUKPostcode(details.postcode), address: input },
    }, { headers });
  } catch {
    return Response.json({ error: SERVICE_ERROR }, { status: 502 });
  }
}
