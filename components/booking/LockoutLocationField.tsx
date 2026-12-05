"use client";

import { useEffect, useId, useRef, useState } from "react";
import { isFullLockoutPostcode, LOCKOUT_LOCATION_REQUIRED, SPECIFIC_LOCATION_REQUIRED, type LockoutPlaceSelection } from "@/lib/lockout-coverage";

const SPECIFIC_TYPES = new Set(["street_address", "premise", "subpremise", "establishment", "point_of_interest", "parking"]);
type Suggestion = Pick<LockoutPlaceSelection, "placeId" | "description"> & { types: string[] };
type LocationMatch = Suggestion & { postcode?: string };

export default function LockoutLocationField({ value, busy, confirmed, onChange, onSelect, allowPostcode = false }: {
  value: string;
  busy: boolean;
  confirmed: boolean;
  onChange: (value: string) => void;
  onSelect: (place: LockoutPlaceSelection) => void;
  allowPostcode?: boolean;
}) {
  const id = useId();
  const token = useRef("");
  const [open, setOpen] = useState(false);
  const [results, setResults] = useState<{ query: string; suggestions: LocationMatch[]; error?: string }>();
  const query = value.trim();
  const postcodeReady = allowPostcode && isFullLockoutPostcode(query);

  useEffect(() => {
    if (!open || busy || confirmed || query.length < 3) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        token.current ||= window.crypto.randomUUID();
        const response = await fetch("/api/google-address", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "suggest", input: query, sessionToken: token.current }),
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("Address search failed.");
        const body = await response.json() as { suggestions?: Suggestion[] };
        if (!controller.signal.aborted) {
          const suggestions = (body.suggestions ?? []).flatMap<LocationMatch>((item) => {
            if (item.types.some((type) => SPECIFIC_TYPES.has(type))) return [item];
            if (!allowPostcode || !item.types.includes("postal_code")) return [];

            const postcode = item.description.match(/\b(GIR\s?0AA|[A-Z]{1,2}\d[A-Z\d]?\s?\d[A-Z]{2})(?:,\s*(?:UK|United Kingdom))?$/i)?.[1];
            return postcode ? [{ ...item, postcode }] : [];
          });
          setResults({ query, suggestions });
        }
      } catch {
        if (!controller.signal.aborted) setResults({ query, suggestions: [], error: "Address search is unavailable. Call us to check your location." });
      }
    }, 250);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [allowPostcode, open, busy, confirmed, query]);

  const matches = open && !confirmed && !busy && query.length >= 3 && results?.query === query ? results : undefined;
  function select(suggestion: LocationMatch) {
    setOpen(false);
    setResults(undefined);
    const sessionToken = token.current;
    token.current = "";
    if (suggestion.postcode) {
      onChange(suggestion.postcode);
      return;
    }
    onSelect({ ...suggestion, sessionToken });
  }

  return (
    <div className="relative" onBlur={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
    }}>
      <label htmlFor={id} className="block text-sm font-bold text-[#171C22]">
        {allowPostcode ? "Vehicle postcode or address" : "Vehicle address or specific location"}
      </label>
      <input
        id={id}
        value={value}
        autoComplete="off"
        maxLength={200}
        aria-describedby={`${id}-hint`}
        onFocus={() => setOpen(true)}
        onChange={(event) => {
          setOpen(true);
          onChange(event.target.value);
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") setOpen(false);
          if (event.key === "Enter" && !postcodeReady) {
            event.preventDefault();
            const first = matches?.suggestions[0];
            if (first) select(first);
          }
        }}
        className="mt-2 h-11 w-full rounded-xl border border-slate-400 bg-white px-3 text-base text-[#171C22] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1677FF]"
        placeholder={allowPostcode ? "Enter a UK postcode or address" : "Start typing a UK address or location"}
      />
      {matches?.suggestions.length ? (
        <div className="absolute z-20 mt-1 max-h-72 w-full overflow-y-auto rounded-xl border bg-white p-1 shadow-lg">
          {matches.suggestions.map((item) => (
            <button key={item.placeId} type="button" onClick={() => select(item)} className="block min-h-11 w-full rounded-lg px-3 py-2 text-left text-sm text-[#171C22] hover:bg-slate-50 focus-visible:bg-blue-50">
              {item.description}
            </button>
          ))}
          <p translate="no" className="px-3 py-1 text-xs text-[#5e5e5e]">Google Maps</p>
        </div>
      ) : null}
      <p id={`${id}-hint`} className="mt-2 text-xs text-slate-600">{allowPostcode ? LOCKOUT_LOCATION_REQUIRED : SPECIFIC_LOCATION_REQUIRED}</p>
      {matches && !matches.suggestions.length && !postcodeReady && <p role="status" className="mt-1 text-sm text-slate-700">{matches.error ?? (allowPostcode ? "No matches found. Try a full postcode, numbered address or place name." : "No specific places found. Try adding a door number or the name of the place.")}</p>}
    </div>
  );
}
