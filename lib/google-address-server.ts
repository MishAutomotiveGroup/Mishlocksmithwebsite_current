import "server-only";

import { normaliseUKPostcode, postcodeCoordinates } from "@/lib/travel-time-server";

type GoogleAddressDetails = {
  id?: string;
  formattedAddress?: string;
  types?: string[];
  addressComponents?: Array<{ longText?: string; shortText?: string; types?: string[] }>;
};

const UK_POSTCODE = "(?:GIR\\s*0AA|[A-Z]{1,2}\\d[A-Z\\d]?\\s*\\d[A-Z]{2})";
const HOUSE_NUMBER = /^\d{1,5}[a-z]?$/;
const POSTCODE_SEARCH = new RegExp(`\\b${UK_POSTCODE}\\b`, "i");
const ADDRESS_ORDER = new Intl.Collator("en-GB", { numeric: true, sensitivity: "base" });

function addressWords(value: string) {
  return value.toLowerCase().match(/[a-z0-9]+/g) ?? [];
}

export function parsePostcodeSearch(input: string) {
  const match = POSTCODE_SEARCH.exec(input);
  if (!match) return null;
  const refinement = `${input.slice(0, match.index)} ${input.slice(match.index + match[0].length)}`;
  return { postcode: normaliseUKPostcode(match[0]), terms: addressWords(refinement) };
}

async function searchGoogleAddresses(apiKey: string, textQuery: string, signal: AbortSignal, locationRestriction?: object, pageLimit = 1) {
  const places: GoogleAddressDetails[] = [];
  let pageToken: string | undefined;
  for (let page = 0; page < pageLimit; page++) {
    const response = await fetch("https://places.googleapis.com/v1/places:searchText", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": apiKey,
        "X-Goog-FieldMask": "places.id,places.formattedAddress,places.addressComponents,places.types,nextPageToken",
      },
      body: JSON.stringify({ textQuery, languageCode: "en-GB", regionCode: "GB", pageSize: 20, locationRestriction, pageToken }),
      signal,
    }).catch(() => null);
    if (!response?.ok) break;
    const body = await response.json() as { places?: GoogleAddressDetails[]; nextPageToken?: string };
    places.push(...(body.places ?? []));
    pageToken = body.nextPageToken;
    if (!pageToken) break;
  }
  return places;
}

export async function googleNumberedAddresses(apiKey: string, { postcode, terms }: NonNullable<ReturnType<typeof parsePostcodeSearch>>) {
  const location = await postcodeCoordinates(postcode);
  const { latitude, longitude } = location;
  const signal = AbortSignal.timeout(5_000);
  const locationRestriction = {
    rectangle: {
      low: { latitude: latitude - 0.005, longitude: longitude - 0.007 },
      high: { latitude: latitude + 0.005, longitude: longitude + 0.007 },
    },
  };
  const component = (place: GoogleAddressDetails, type: string) => place.addressComponents?.find((part) => part.types?.includes(type))?.longText;
  const samePostcode = (place: GoogleAddressDetails) => component(place, "postal_code")?.replace(/\s/g, "").toUpperCase() === postcode.replace(/\s/g, "");
  const places = (await searchGoogleAddresses(apiKey, postcode, signal, locationRestriction, 3)).filter(samePostcode);
  const houseNumber = HOUSE_NUMBER.test(terms[0] ?? "") ? terms[0] : undefined;
  const matchesTerms = (place: GoogleAddressDetails) => {
    const words = addressWords(place.formattedAddress?.replace(POSTCODE_SEARCH, "") ?? "");
    return terms.every((term) => words.some((word) => word.startsWith(term)));
  };
  const hasMatch = places.some((place) => {
    const number = component(place, "street_number")?.toLowerCase();
    return number && matchesTerms(place) && (!houseNumber || number === houseNumber);
  });
  if (terms.length && !hasMatch) {
    const streets = [...new Set(places.flatMap((place) => component(place, "route") || []))].slice(0, 3);
    const refinements = houseNumber && terms.length === 1 && streets.length
      ? streets.map((street) => `${houseNumber} ${street}`)
      : [terms.join(" ")];
    const results = await Promise.all(refinements.map((refinement) => searchGoogleAddresses(apiKey, `${refinement} ${postcode}`, signal)));
    places.push(...results.flat().filter(samePostcode));
  }
  const matches = places.flatMap((place) => {
    const number = component(place, "street_number");
    if (!place.id || !place.formattedAddress || !number || !matchesTerms(place)) return [];
    if (houseNumber && !number.toLowerCase().startsWith(houseNumber)) return [];
    return [{
      street: component(place, "route") ?? "",
      number,
      suggestion: { placeId: place.id, description: place.formattedAddress, types: ["street_address", ...(place.types ?? [])] },
    }];
  });
  return matches.sort((a, b) => ADDRESS_ORDER.compare(a.street, b.street)
    || ADDRESS_ORDER.compare(a.number, b.number)
    || ADDRESS_ORDER.compare(a.suggestion.description, b.suggestion.description))
    .map(({ suggestion }) => suggestion);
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
