import "server-only";

type GoogleAddressDetails = {
  formattedAddress?: string;
  types?: string[];
  addressComponents?: Array<{ longText?: string; shortText?: string; types?: string[] }>;
};

export async function googleAddressDetails(apiKey: string, placeId: string, sessionToken?: string) {
  const url = new URL(`https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}`);
  if (sessionToken) url.searchParams.set("sessionToken", sessionToken);
  const response = await fetch(url, {
    headers: {
      "X-Goog-Api-Key": apiKey,
      "X-Goog-FieldMask": "formattedAddress,addressComponents,types",
    },
    signal: AbortSignal.timeout(8_000),
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error("Google address search is temporarily unavailable.");

  const result = (await response.json()) as GoogleAddressDetails;
  const component = (type: string) => result.addressComponents?.find((item) => item.types?.includes(type));
  const specific = Boolean(component("street_number")) || Boolean(result.types?.some((type) =>
    ["premise", "subpremise", "establishment", "point_of_interest", "parking"].includes(type),
  ));
  return {
    address: result.formattedAddress,
    postcode: component("postal_code")?.longText,
    country: component("country")?.shortText,
    specific,
  };
}
