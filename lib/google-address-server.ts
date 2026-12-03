import "server-only";

type GoogleAddressDetails = {
  formattedAddress?: string;
  addressComponents?: Array<{ longText?: string; types?: string[] }>;
};

export async function googleAddressDetails(apiKey: string, placeId: string, sessionToken?: string) {
  const url = new URL(`https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}`);
  if (sessionToken) url.searchParams.set("sessionToken", sessionToken);
  const response = await fetch(url, {
    headers: {
      "X-Goog-Api-Key": apiKey,
      "X-Goog-FieldMask": "formattedAddress,addressComponents",
    },
    signal: AbortSignal.timeout(8_000),
  });
  if (!response.ok) return null;

  const result = (await response.json()) as GoogleAddressDetails;
  const postcode = result.addressComponents?.find((component) =>
    component.types?.includes("postal_code"),
  )?.longText;
  return { address: result.formattedAddress, postcode };
}
