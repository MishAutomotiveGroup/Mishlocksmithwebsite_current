export const SPECIFIC_LOCATION_REQUIRED = "Please add a house or flat number, or choose an exact location such as a named building, shop or car park.";
export const OUTSIDE_LOCKOUT_AREA = "Sorry, your location is outside our service area.";
export const LOCKOUT_LOCATION_REQUIRED = "Enter a full UK postcode or select a specific address or place.";
export const LOCKOUT_COVERAGE_UNAVAILABLE = "We couldn’t check coverage right now. Contact us to check your location.";
export const MAX_LOCKOUT_COVERAGE_MINUTES = 1440;

export type LockoutQuoteLocation = { postcode: string; address: string; placeId: string };
export type LockoutCoverageResult = { covered: true; location: LockoutQuoteLocation } | { covered: false };
export type LockoutPlaceSelection = { placeId: string; sessionToken: string; description: string };

export function isFullLockoutPostcode(value: string) {
  return /^(?:GIR\s?0AA|[A-Z]{1,2}\d[A-Z\d]?\s?\d[A-Z]{2})$/i.test(value.trim());
}

export async function fetchLockoutCoverage({ placeId, sessionToken }: LockoutPlaceSelection): Promise<LockoutCoverageResult> {
  let response: Response;
  let result: LockoutCoverageResult | { error: string };
  try {
    response = await fetch("/api/lockout-coverage", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ placeId, sessionToken }),
    });
    result = await response.json();
  } catch {
    throw new Error(LOCKOUT_COVERAGE_UNAVAILABLE);
  }
  if ("error" in result) throw new Error(result.error);
  if (!response.ok) throw new Error(LOCKOUT_COVERAGE_UNAVAILABLE);
  return result;
}
