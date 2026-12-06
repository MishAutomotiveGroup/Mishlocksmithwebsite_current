"use client";

import { useEffect, useId, useRef, useState } from "react";
import { SPECIFIC_LOCATION_REQUIRED, type LockoutPlaceSelection } from "@/lib/lockout-coverage";

const SPECIFIC_TYPES = new Set(["street_address", "premise", "subpremise", "establishment", "point_of_interest", "parking"]);
type Suggestion = Pick<LockoutPlaceSelection, "placeId" | "description"> & { types: string[] };
function canSelect(suggestion: Suggestion) {
  return suggestion.types.some((type) => SPECIFIC_TYPES.has(type));
}

export default function LockoutLocationField({ value, busy, confirmed, onChange, onSelect }: {
  value: string;
  busy: boolean;
  confirmed: boolean;
  onChange: (value: string) => void;
  onSelect: (place: LockoutPlaceSelection) => void;
}) {
  const id = useId();
  const token = useRef("");
  const [open, setOpen] = useState(false);
  const [results, setResults] = useState<{ query: string; suggestions: Suggestion[]; error?: string }>();
  const query = value.trim();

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
          setResults({ query, suggestions: body.suggestions ?? [] });
        }
      } catch {
        if (!controller.signal.aborted) setResults({ query, suggestions: [], error: "Address search is unavailable. Call us to check your location." });
      }
    }, 250);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [open, busy, confirmed, query]);

  const matches = open && !confirmed && !busy && query.length >= 3 && results?.query === query ? results : undefined;
  const suggestions = matches?.suggestions ?? [];
  const firstSelectable = suggestions.find(canSelect);
  const postcode = suggestions.find((item) => item.types.includes("postal_code"));
  function select(suggestion: Suggestion) {
    setOpen(false);
    setResults(undefined);
    const sessionToken = token.current;
    token.current = "";
    onSelect({ ...suggestion, sessionToken });
  }

  return (
    <div className="relative" onBlur={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
    }}>
      <label htmlFor={id} className="block text-sm font-bold text-[#171C22]">
        Vehicle address or specific location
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
          if (event.key === "Enter" && !confirmed) {
            event.preventDefault();
            if (firstSelectable) select(firstSelectable);
          }
        }}
        className="mt-2 h-11 w-full rounded-xl border border-slate-400 bg-white px-3 text-base text-[#171C22] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1677FF]"
        placeholder="Search by postcode, street or place name"
      />
      {suggestions.length ? (
        <div className="absolute z-20 mt-1 max-h-72 w-full overflow-y-auto rounded-xl border bg-white p-1 shadow-lg">
          {postcode && (
            <div className="px-3 py-2 text-sm text-slate-600">
              {!firstSelectable && postcode.description}
              <p className="text-xs">Add a house number or street name to narrow the address list.</p>
            </div>
          )}
          {suggestions.filter((item) => item !== postcode).map((item) => canSelect(item) ? (
            <button key={item.placeId} type="button" onClick={() => select(item)} className="block min-h-11 w-full rounded-lg px-3 py-2 text-left text-sm text-[#171C22] hover:bg-slate-50 focus-visible:bg-blue-50">
              {item.description}
            </button>
          ) : (
            <div key={item.placeId} className="px-3 py-2 text-sm text-slate-600">
              {item.description}
              <span className="block text-xs">Search by house number and street, or a place name</span>
            </div>
          ))}
          <p translate="no" className="px-3 py-1 text-xs text-[#5e5e5e]">Google Maps</p>
        </div>
      ) : null}
      <p id={`${id}-hint`} className="mt-2 text-xs text-slate-600">{SPECIFIC_LOCATION_REQUIRED}</p>
      {matches && !matches.suggestions.length && <p role="status" className="mt-1 text-sm text-slate-700">{matches.error ?? "No matches found. Try the full house number and street, or a nearby place name."}</p>}
    </div>
  );
}
