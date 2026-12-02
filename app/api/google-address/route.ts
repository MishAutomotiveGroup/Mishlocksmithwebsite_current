import { requestIsSameOrigin } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

type GoogleSuggestion = {
  placePrediction?: {
    placeId?: string;
    text?: { text?: string };
  };
};
type GoogleAddressDetails = {
  formattedAddress?: string;
  addressComponents?: Array<{ longText?: string; types?: string[] }>;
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
            input,
            includedRegionCodes: ["gb"],
            languageCode: "en-GB",
            sessionToken,
          }),
          signal: AbortSignal.timeout(8_000),
        },
      );
      if (!response.ok) {
        return Response.json(
          { error: "Google address suggestions are temporarily unavailable." },
          { status: 502 },
        );
      }
      const result = (await response.json()) as {
        suggestions?: GoogleSuggestion[];
      };
      const suggestions = (result.suggestions ?? []).flatMap((suggestion) => {
        const prediction = suggestion.placePrediction;
        if (!prediction?.placeId || !prediction.text?.text) return [];
        return [{ placeId: prediction.placeId, description: prediction.text.text }];
      });
      return Response.json(
        { suggestions },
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
      const url = new URL(
        `https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}`,
      );
      url.searchParams.set("sessionToken", sessionToken);
      const response = await fetch(url, {
        headers: {
          "X-Goog-Api-Key": apiKey,
          "X-Goog-FieldMask": "formattedAddress,addressComponents",
        },
        signal: AbortSignal.timeout(8_000),
      });
      if (!response.ok) {
        return Response.json(
          { error: "We could not load that address. Please choose another." },
          { status: 502 },
        );
      }
      const result = (await response.json()) as GoogleAddressDetails;
      const postcode = result.addressComponents?.find((component) =>
        component.types?.includes("postal_code"),
      )?.longText;
      if (!result.formattedAddress || !postcode) {
        return Response.json(
          { error: "Choose an address that includes a UK postcode." },
          { status: 422 },
        );
      }
      return Response.json(
        { address: result.formattedAddress, postcode },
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
