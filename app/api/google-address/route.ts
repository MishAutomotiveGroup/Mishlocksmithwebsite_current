import { requestIsSameOrigin } from "@/lib/admin-auth";
import { googleAddressDetails, googleNumberedAddresses, parsePostcodeSearch } from "@/lib/google-address-server";

export const dynamic = "force-dynamic";

// Prefer nearby places while letting Google return other matches.
const LOCKOUT_SEARCH_BIAS = {
  circle: { center: { latitude: 51.236, longitude: -0.57 }, radius: 20_000 },
};

type GoogleSuggestion = {
  placePrediction?: {
    placeId?: string;
    text?: { text?: string };
  };
};

function sessionTokenIsValid(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9-]{16,128}$/.test(value);
}

export async function POST(request: Request) {
  if (!requestIsSameOrigin(request)) {
    return Response.json({ error: "Invalid request." }, { status: 403 });
  }
  const apiKey = process.env.GOOGLE_MAPS_API_KEY;
  if (!apiKey) {
    return Response.json(
      { error: "Google address search is not configured." },
      { status: 503 },
    );
  }

  try {
    const parsedBody: unknown = await request.json();
    if (!parsedBody || typeof parsedBody !== "object" || Array.isArray(parsedBody)) {
      return Response.json({ error: "Invalid address search request." }, { status: 400 });
    }
    const body = parsedBody as Record<string, unknown>;
    const sessionToken = body.sessionToken;
    if (!sessionTokenIsValid(sessionToken)) {
      return Response.json({ error: "Invalid address search session." }, { status: 400 });
    }

    if (body.action === "suggest") {
      const input = typeof body.input === "string" ? body.input.trim() : "";
      if (input.length < 3 || input.length > 200) {
        return Response.json({ suggestions: [] });
      }
      const postcodeSearch = parsePostcodeSearch(input);
      const numberedAddresses = postcodeSearch ? googleNumberedAddresses(apiKey, postcodeSearch).catch(() => []) : [];
      const response = await fetch(
        "https://places.googleapis.com/v1/places:autocomplete",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Goog-Api-Key": apiKey,
            "X-Goog-FieldMask":
              "suggestions.placePrediction.placeId,suggestions.placePrediction.text.text",
          },
          body: JSON.stringify({
            input: postcodeSearch && !postcodeSearch.terms.length ? postcodeSearch.postcode : input,
            regionCode: "uk",
            languageCode: "en-GB",
            locationBias: LOCKOUT_SEARCH_BIAS,
            sessionToken,
          }),
          signal: AbortSignal.timeout(8_000),
        },
      ).catch(() => null);
      const addresses = await numberedAddresses;
      if (!response?.ok && !addresses.length) {
        return Response.json(
          { error: "Google address suggestions are temporarily unavailable." },
          { status: 502 },
        );
      }
      const result = (response?.ok ? await response.json() : {}) as {
        suggestions?: GoogleSuggestion[];
      };
      const suggestions = (result.suggestions ?? []).flatMap((suggestion) => {
        const prediction = suggestion.placePrediction;
        if (!prediction?.placeId || !prediction.text?.text) return [];
        return [{ placeId: prediction.placeId, description: prediction.text.text }];
      });
      const places = [...addresses, ...suggestions];
      return Response.json(
        { suggestions: [...new Map(places.map((place) => [place.placeId, place])).values()] },
        { headers: { "Cache-Control": "private, no-store" } },
      );
    }

    if (body.action === "details") {
      const placeId = body.placeId;
      if (
        typeof placeId !== "string" ||
        placeId.length > 256 ||
        !/^[A-Za-z0-9_:-]+$/.test(placeId)
      ) {
        return Response.json({ error: "Invalid address selection." }, { status: 400 });
      }
      const result = await googleAddressDetails(apiKey, placeId, sessionToken);
      if (!result?.address) {
        return Response.json(
          { error: "We could not load that address. Please choose another." },
          { status: 502 },
        );
      }
      return Response.json(
        { address: result.address, postcode: result.postcode },
        { headers: { "Cache-Control": "private, no-store" } },
      );
    }

    return Response.json({ error: "Invalid address search action." }, { status: 400 });
  } catch {
    return Response.json(
      { error: "Google address search is temporarily unavailable." },
      { status: 502 },
    );
  }
}
