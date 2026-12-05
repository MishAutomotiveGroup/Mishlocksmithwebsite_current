import "server-only";

export const DISPATCH_POSTCODE = "GU2 7UU";

type Coordinates = { latitude: number; longitude: number };

export function normaliseUKPostcode(value: string) {
  const compact = value.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (compact.length < 5 || compact.length > 7) throw new Error("Enter a valid UK postcode.");
  return `${compact.slice(0, -3)} ${compact.slice(-3)}`;
}

export async function postcodeCoordinates(postcode: string): Promise<Coordinates> {
  const response = await fetch(`https://api.postcodes.io/postcodes/${encodeURIComponent(normaliseUKPostcode(postcode))}`, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(8_000),
  });
  if (!response.ok) throw new Error("We could not find that postcode.");
  const body = await response.json() as { result?: { latitude?: number; longitude?: number } };
  const latitude = body.result?.latitude;
  const longitude = body.result?.longitude;
  if (typeof latitude !== "number" || typeof longitude !== "number") throw new Error("We could not locate that postcode.");
  return { latitude, longitude };
}

export async function travelSecondsBetweenPostcodes(originPostcode: string, destinationPostcode: string) {
  const normalisedOrigin = normaliseUKPostcode(originPostcode);
  const normalisedDestination = normaliseUKPostcode(destinationPostcode);
  if (normalisedOrigin === normalisedDestination) return 0;
  const [origin, destination] = await Promise.all([
    postcodeCoordinates(normalisedOrigin),
    postcodeCoordinates(normalisedDestination),
  ]);
  const coordinates = `${origin.longitude},${origin.latitude};${destination.longitude},${destination.latitude}`;
  const response = await fetch(`https://router.project-osrm.org/route/v1/driving/${coordinates}?overview=false&alternatives=false&steps=false`, {
    headers: { Accept: "application/json", "User-Agent": "Mish-Locksmiths-Booking/1.0" },
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error("Travel-time checking is temporarily unavailable.");
  const body = await response.json() as { code?: string; routes?: Array<{ duration?: number }> };
  const seconds = body.routes?.[0]?.duration;
  if (body.code !== "Ok" || typeof seconds !== "number" || !Number.isFinite(seconds) || seconds < 0) {
    throw new Error("We could not calculate the drive to that postcode.");
  }
  return seconds;
}

export async function travelMinutesBetweenPostcodes(originPostcode: string, destinationPostcode: string) {
  const seconds = await travelSecondsBetweenPostcodes(originPostcode, destinationPostcode);
  if (normaliseUKPostcode(originPostcode) === normaliseUKPostcode(destinationPostcode)) return 0;
  return Math.max(5, Math.ceil(seconds / 300) * 5);
}

export function travelMinutesFromDispatch(destinationPostcode:string) {
  return travelMinutesBetweenPostcodes(DISPATCH_POSTCODE,destinationPostcode);
}
