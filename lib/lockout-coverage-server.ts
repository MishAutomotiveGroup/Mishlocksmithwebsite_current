import "server-only";

import { ensureDispatchSettings } from "@/lib/booking-availability-server";
import { googleAddressDetails } from "@/lib/google-address-server";
import { isFullLockoutPostcode, LOCKOUT_COVERAGE_UNAVAILABLE, LOCKOUT_LOCATION_REQUIRED, SPECIFIC_LOCATION_REQUIRED, type LockoutQuoteLocation } from "@/lib/lockout-coverage";
import type { LockoutPricing } from "@/lib/lockout-pricing";
import { normaliseUKPostcode, travelSecondsBetweenPostcodes } from "@/lib/travel-time-server";

export class LockoutCoverageError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

type LockoutRouteCoverage = { covered: true; location: LockoutQuoteLocation; driveSeconds: number; pricing: LockoutPricing } | { covered: false };

export async function checkLockoutCoverage(placeId: unknown, sessionToken?: string): Promise<LockoutRouteCoverage> {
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
  const coverage = await coveredRoute(placeId, postcode);
  if (!coverage) return { covered: false };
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
  const coverage = await coveredRoute(null, postcode);
  return coverage && { postcode, ...coverage };
}

async function coveredRoute(placeId: string | null, postcode: string) {
  const { operatingBasePostcode, lockoutCoverageMinutes, pricing } = await ensureDispatchSettings();
  const driveSeconds = await lockoutDriveSeconds(operatingBasePostcode, placeId, postcode);
  return driveSeconds <= lockoutCoverageMinutes * 60 ? { driveSeconds, pricing } : null;
}

async function lockoutDriveSeconds(operatingBasePostcode: string, placeId: string | null, postcode: string) {
  const routesKey = process.env.GOOGLE_ROUTES_API_KEY || process.env.GOOGLE_MAPS_API_KEY;
  if (!routesKey) return fallbackDriveSeconds(operatingBasePostcode, postcode);

  const response = await fetch("https://routes.googleapis.com/directions/v2:computeRoutes", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": routesKey,
      "X-Goog-FieldMask": "routes.duration",
    },
    body: JSON.stringify({
      origin: { address: `${operatingBasePostcode}, UK` },
      destination: placeId ? { placeId } : { address: `${postcode}, UK` },
      regionCode: "uk",
      travelMode: "DRIVE",
      routingPreference: "TRAFFIC_UNAWARE",
    }),
    signal: AbortSignal.timeout(8_000),
  }).catch((cause: unknown) => {
    console.warn("Google Routes coverage request could not connect", cause instanceof Error ? cause.name : "Unknown error");
    throw new LockoutCoverageError(LOCKOUT_COVERAGE_UNAVAILABLE, 502);
  });
  if (response.status === 401 || response.status === 403) {
    console.warn("Google Routes access denied; checking coverage using the confirmed address postcode", response.status);
    return fallbackDriveSeconds(operatingBasePostcode, postcode);
  }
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

async function fallbackDriveSeconds(operatingBasePostcode: string, postcode: string) {
  try {
    return await travelSecondsBetweenPostcodes(operatingBasePostcode, postcode);
  } catch (cause) {
    console.warn("Postcode coverage route failed", cause instanceof Error ? cause.message : "Unknown error");
    throw new LockoutCoverageError(LOCKOUT_COVERAGE_UNAVAILABLE, 502);
  }
}
