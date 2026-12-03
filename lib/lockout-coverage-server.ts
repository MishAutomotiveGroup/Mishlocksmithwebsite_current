import "server-only";

import { ensureDispatchSettings } from "@/lib/booking-availability-server";
import { googleAddressDetails } from "@/lib/google-address-server";
import { LOCKOUT_COVERAGE_UNAVAILABLE, SPECIFIC_LOCATION_REQUIRED, type LockoutCoverageResult } from "@/lib/lockout-coverage";
import { normaliseUKPostcode } from "@/lib/travel-time-server";

const COVERAGE_LIMIT_SECONDS = 50 * 60;

export class LockoutCoverageError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export async function checkLockoutCoverage(placeId: unknown, sessionToken?: string): Promise<LockoutCoverageResult> {
  if (typeof placeId !== "string" || !/^[A-Za-z0-9_:-]{1,256}$/.test(placeId)) {
    throw new LockoutCoverageError(SPECIFIC_LOCATION_REQUIRED, 400);
  }
  const mapsKey = process.env.GOOGLE_MAPS_API_KEY;
  const routesKey = process.env.GOOGLE_ROUTES_API_KEY || mapsKey;
  if (!mapsKey || !routesKey) throw new LockoutCoverageError(LOCKOUT_COVERAGE_UNAVAILABLE, 503);

  const details = await googleAddressDetails(mapsKey, placeId, sessionToken);
  if (!details?.specific || !details.address || !details.postcode || details.country !== "GB") {
    throw new LockoutCoverageError(SPECIFIC_LOCATION_REQUIRED, 422);
  }

  const { operatingBasePostcode } = await ensureDispatchSettings();
  const response = await fetch("https://routes.googleapis.com/directions/v2:computeRoutes", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": routesKey,
      "X-Goog-FieldMask": "routes.duration",
    },
    body: JSON.stringify({
      origin: { address: `${operatingBasePostcode}, UK` },
      destination: { placeId },
      regionCode: "uk",
      travelMode: "DRIVE",
      routingPreference: "TRAFFIC_UNAWARE",
    }),
    signal: AbortSignal.timeout(8_000),
  });
  if (!response.ok && response.status !== 404) {
    console.warn("Google Routes coverage request failed", response.status);
    throw new LockoutCoverageError(LOCKOUT_COVERAGE_UNAVAILABLE, 502);
  }

  const route = (await response.json()) as { routes?: Array<{ duration?: string }> };
  const duration = route.routes?.[0]?.duration;
  if (!duration || !/^\d+(?:\.\d+)?s$/.test(duration)) {
    throw new LockoutCoverageError("We couldn’t find a driving route to that location. Choose another nearby address or place.", 422);
  }
  if (Number(duration.slice(0, -1)) > COVERAGE_LIMIT_SECONDS) return { covered: false };
  return {
    covered: true,
    location: { placeId, postcode: normaliseUKPostcode(details.postcode), address: details.address },
  };
}
