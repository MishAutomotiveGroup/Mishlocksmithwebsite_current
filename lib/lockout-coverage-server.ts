import "server-only";

import { ensureDispatchSettings } from "@/lib/booking-availability-server";
import { googleAddressDetails } from "@/lib/google-address-server";
import { isFullLockoutPostcode, LOCKOUT_COVERAGE_UNAVAILABLE, LOCKOUT_LOCATION_REQUIRED, SPECIFIC_LOCATION_REQUIRED, type LockoutCoverageResult } from "@/lib/lockout-coverage";
import { normaliseUKPostcode, travelMinutesBetweenPostcodes } from "@/lib/travel-time-server";

const COVERAGE_LIMIT_MINUTES = 50;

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
  if (!mapsKey) throw new LockoutCoverageError(LOCKOUT_COVERAGE_UNAVAILABLE, 503);

  const details = await googleAddressDetails(mapsKey, placeId, sessionToken);
  if (!details?.specific || !details.address || !details.postcode || details.country !== "GB") {
    throw new LockoutCoverageError(SPECIFIC_LOCATION_REQUIRED, 422);
  }

  const postcode = normaliseUKPostcode(details.postcode);
  if (!await isWithinLockoutCoverage(placeId, postcode)) return { covered: false };
  return {
    covered: true,
    location: { placeId, postcode, address: details.address },
  };
}

export async function checkLockoutPostcodeCoverage(value: unknown) {
  if (typeof value !== "string" || !isFullLockoutPostcode(value)) {
    throw new LockoutCoverageError(LOCKOUT_LOCATION_REQUIRED, 400);
  }
  const postcode = normaliseUKPostcode(value);
  const { operatingBasePostcode } = await ensureDispatchSettings();
  const travelMinutes = await travelMinutesBetweenPostcodes(operatingBasePostcode, postcode);
  return travelMinutes <= COVERAGE_LIMIT_MINUTES ? postcode : null;
}

async function isWithinLockoutCoverage(placeId: string, postcode: string) {
  const routesKey = process.env.GOOGLE_ROUTES_API_KEY || process.env.GOOGLE_MAPS_API_KEY;
  if (!routesKey) throw new LockoutCoverageError(LOCKOUT_COVERAGE_UNAVAILABLE, 503);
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
  if (response.status === 401 || response.status === 403) {
    console.warn("Google Routes access denied; checking coverage using the confirmed address postcode", response.status);
    const travelMinutes = await travelMinutesBetweenPostcodes(operatingBasePostcode, postcode);
    return travelMinutes <= COVERAGE_LIMIT_MINUTES;
  }
  if (!response.ok && response.status !== 404) {
    console.warn("Google Routes coverage request failed", response.status);
    throw new LockoutCoverageError(LOCKOUT_COVERAGE_UNAVAILABLE, 502);
  }

  const route = (await response.json()) as { routes?: Array<{ duration?: string }> };
  const duration = route.routes?.[0]?.duration;
  if (!duration || !/^\d+(?:\.\d+)?s$/.test(duration)) {
    throw new LockoutCoverageError("We couldn’t find a driving route to that location. Choose another nearby address or place.", 422);
  }
  return Number(duration.slice(0, -1)) <= COVERAGE_LIMIT_MINUTES * 60;
}
