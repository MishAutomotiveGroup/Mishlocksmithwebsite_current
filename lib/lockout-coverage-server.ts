import "server-only";

import { ensureDispatchSettings } from "@/lib/booking-availability-server";
import { googleAddressDetails } from "@/lib/google-address-server";
import { isFullLockoutPostcode, LOCKOUT_COVERAGE_UNAVAILABLE, LOCKOUT_LOCATION_REQUIRED, SELECT_GOOGLE_LOCATION, type LockoutQuoteLocation } from "@/lib/lockout-coverage";
import type { LockoutPricing } from "@/lib/lockout-pricing";
import { normaliseUKPostcode } from "@/lib/travel-time-server";

export class LockoutCoverageError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

type LockoutRouteCoverage = { covered: true; location: LockoutQuoteLocation; driveSeconds: number; pricing: LockoutPricing } | { covered: false };

export async function checkLockoutCoverage(placeId: unknown, sessionToken?: string): Promise<LockoutRouteCoverage> {
  if (typeof placeId !== "string" || !/^[A-Za-z0-9_:-]{1,256}$/.test(placeId)) {
    throw new LockoutCoverageError(SELECT_GOOGLE_LOCATION, 400);
  }
  const mapsKey = process.env.GOOGLE_MAPS_API_KEY;
  if (!mapsKey) throw new LockoutCoverageError(LOCKOUT_COVERAGE_UNAVAILABLE, 503);

  const [coverage, details] = await Promise.all([
    coveredRoute({ placeId }),
    googleAddressDetails(mapsKey, placeId, sessionToken),
  ]);
  if (!coverage) return { covered: false };
  if (!details?.address) throw new LockoutCoverageError(SELECT_GOOGLE_LOCATION, 422);
  const postcode = details.postcode && isFullLockoutPostcode(details.postcode)
    ? normaliseUKPostcode(details.postcode)
    : undefined;
  return {
    covered: true,
    location: { placeId, postcode, address: details.address },
    ...coverage,
  };
}

export async function checkLockoutPostcodeCoverage(value: unknown) {
  if (typeof value !== "string" || !isFullLockoutPostcode(value)) {
    throw new LockoutCoverageError(LOCKOUT_LOCATION_REQUIRED, 400);
  }
  const postcode = normaliseUKPostcode(value);
  const coverage = await coveredRoute({ address: `${postcode}, UK` });
  return coverage && { postcode, ...coverage };
}

type RouteDestination = { placeId: string } | { address: string };

async function coveredRoute(destination: RouteDestination) {
  const { operatingBasePostcode, lockoutCoverageMinutes, pricing } = await ensureDispatchSettings();
  const driveSeconds = await lockoutDriveSeconds(operatingBasePostcode, destination);
  return driveSeconds <= lockoutCoverageMinutes * 60 ? { driveSeconds, pricing } : null;
}

async function lockoutDriveSeconds(operatingBasePostcode: string, destination: RouteDestination) {
  const routesKey = process.env.GOOGLE_ROUTES_API_KEY || process.env.GOOGLE_MAPS_API_KEY;
  if (!routesKey) throw new LockoutCoverageError(LOCKOUT_COVERAGE_UNAVAILABLE, 503);

  const response = await fetch("https://routes.googleapis.com/directions/v2:computeRoutes", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": routesKey,
      "X-Goog-FieldMask": "routes.duration",
    },
    body: JSON.stringify({
      origin: { address: `${operatingBasePostcode}, UK` },
      destination,
      regionCode: "uk",
      travelMode: "DRIVE",
      routingPreference: "TRAFFIC_UNAWARE",
    }),
    signal: AbortSignal.timeout(8_000),
  }).catch((cause: unknown) => {
    console.warn("Google Routes coverage request could not connect", cause instanceof Error ? cause.name : "Unknown error");
    throw new LockoutCoverageError(LOCKOUT_COVERAGE_UNAVAILABLE, 502);
  });
  if (!response.ok && response.status !== 404) {
    console.warn("Google Routes coverage request failed", response.status);
    throw new LockoutCoverageError(LOCKOUT_COVERAGE_UNAVAILABLE, 502);
  }

  const route = (await response.json().catch(() => null)) as { routes?: Array<{ duration?: string }> } | null;
  if (!route) throw new LockoutCoverageError(LOCKOUT_COVERAGE_UNAVAILABLE, 502);
  const duration = route.routes?.[0]?.duration;
  if (!duration || !/^\d+(?:\.\d+)?s$/.test(duration)) {
    throw new LockoutCoverageError("We couldn’t find a driving route to that location. Choose another nearby address or place.", 422);
  }
  return Number(duration.slice(0, -1));
}
