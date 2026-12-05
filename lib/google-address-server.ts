import "server-only";

import { normaliseUKPostcode, postcodeCoordinates } from "@/lib/travel-time-server";

type GoogleAddressDetails = {
  id?: string;
  formattedAddress?: string;
  types?: string[];
  addressComponents?: Array<{ longText?: string; shortText?: string; types?: string[] }>;
};

const UK_POSTCODE = "(?:GIR\\s?0AA|[A-Z]{1,2}\\d[A-Z\\d]?\\s?\\d[A-Z]{2})";
const HOUSE_NUMBER = "\\d{1,5}[A-Z]?";
const POSTCODE_SEARCH = new RegExp(`^(?:(${HOUSE_NUMBER})[ ,]+)?(${UK_POSTCODE})(?:[ ,]+(${HOUSE_NUMBER}))?$`, "i");

export function parsePostcodeSearch(input: string) {
  const match = POSTCODE_SEARCH.exec(input.replace(/\s+/g, " "));
  if (!match || (match[1] && match[3])) return null;
  return { postcode: normaliseUKPostcode(match[2]), houseNumber: (match[1] ?? match[3])?.toUpperCase() };
}

async function searchGoogleAddresses(apiKey: string, textQuery: string, locationRestriction?: object, signal?: AbortSignal) {
  const response = await fetch("https://places.googleapis.com/v1/places:searchText", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": apiKey,
      "X-Goog-FieldMask": "places.id,places.formattedAddress,places.addressComponents,places.types",
    },
    body: JSON.stringify({ textQuery, languageCode: "en-GB", regionCode: "GB", pageSize: 10, locationRestriction }),
    signal,
  });
  if (!response.ok) return [];
  const body = await response.json() as { places?: GoogleAddressDetails[] };
  return body.places ?? [];
}

export async function googleNumberedAddresses(apiKey: string, { postcode, houseNumber }: NonNullable<ReturnType<typeof parsePostcodeSearch>>) {
  const location = await postcodeCoordinates(postcode);
  const { latitude, longitude } = location;
  const signal = AbortSignal.timeout(5_000);
  const places = await searchGoogleAddresses(apiKey, postcode, {
    rectangle: {
      low: { latitude: latitude - 0.005, longitude: longitude - 0.007 },
      high: { latitude: latitude + 0.005, longitude: longitude + 0.007 },
    },
  }, signal);
  const component = (place: GoogleAddressDetails, type: string) => place.addressComponents?.find((part) => part.types?.includes(type))?.longText;
  const samePostcode = (place: GoogleAddressDetails) => component(place, "postal_code")?.toUpperCase() === postcode;
  const postcodePlaces = places.filter(samePostcode);
  let matches = postcodePlaces;
  if (houseNumber && !postcodePlaces.some((place) => component(place, "street_number")?.toUpperCase() === houseNumber)) {
    const streets = [...new Set(postcodePlaces.map((place) => component(place, "route")).filter(Boolean))].slice(0, 3);
    const results = await Promise.all(streets.map((street) => searchGoogleAddresses(apiKey, `${houseNumber} ${street} ${postcode}`, undefined, signal)));
    matches = results.flat();
  }
  return matches.flatMap((place) => {
    const number = component(place, "street_number");
    if (!place.id || !place.formattedAddress || !number || !samePostcode(place)) return [];
    if (houseNumber && number.toUpperCase() !== houseNumber) return [];
    return [{ placeId: place.id, description: place.formattedAddress, types: ["street_address", ...(place.types ?? [])] }];
  });
}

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
