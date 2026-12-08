"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { LockoutPlaceSelection } from "@/lib/lockout-coverage";

type Suggestion = Pick<LockoutPlaceSelection, "placeId" | "description">;

export default function LockoutLocationField({ value, busy, confirmed, disabled, theme = "light", onChange, onSelect }: {
  value: string;
  busy: boolean;
  confirmed: boolean;
  disabled?: boolean;
  theme?: "light" | "dark";
  onChange: (value: string) => void;
  onSelect: (place: LockoutPlaceSelection) => void;
}) {
  const id = useId();
  const field = useRef<HTMLDivElement>(null);
  const firstSuggestion = useRef<HTMLButtonElement>(null);
  const token = useRef("");
  const [open, setOpen] = useState(false);
  const [results, setResults] = useState<{ query: string; suggestions: Suggestion[]; error?: string }>();
  const query = value.trim();
  const dark = theme === "dark";
  const secondaryText = dark ? "text-slate-300" : "text-slate-600";

  useEffect(() => {
    if (!open) return;

    // Wait for a complete click so moving focus during a tap cannot remove its target.
    function closeOutside(event: Event) {
      if (event.target instanceof Node && !field.current?.contains(event.target)) setOpen(false);
    }

    document.addEventListener("click", closeOutside, true);
    return () => {
      document.removeEventListener("click", closeOutside, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open || busy || confirmed || query.length < 3) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        token.current ||= window.crypto.randomUUID?.() ??
          Array.from(window.crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, "0")).join("");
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
  function select({ placeId, description }: Suggestion) {
    setOpen(false);
    setResults(undefined);
    const sessionToken = token.current;
    token.current = "";
    onSelect({ placeId, description, sessionToken });
  }

  return (
    <div ref={field} onKeyDown={(event) => {
      if (event.key === "Escape" && open) {
        if (event.target instanceof HTMLButtonElement) field.current?.querySelector("input")?.focus();
        setOpen(false);
      }
    }}>
      <label htmlFor={id} className={`block text-sm font-bold ${dark ? "text-white" : "text-[#171C22]"}`}>
        Vehicle address or specific location
      </label>
      <input
        id={id}
        value={value}
        disabled={disabled}
        autoComplete="off"
        maxLength={200}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onChange={(event) => {
          setOpen(true);
          onChange(event.target.value);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !confirmed) {
            event.preventDefault();
            if (suggestions.length === 1) select(suggestions[0]);
            else firstSuggestion.current?.focus();
          }
          if (event.key === "ArrowDown" && suggestions.length) {
            event.preventDefault();
            firstSuggestion.current?.focus();
          }
        }}
        className={`mt-2 h-11 w-full rounded-xl border px-3 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1677FF] disabled:opacity-60 ${dark ? "border-slate-600 bg-slate-950 text-white placeholder:text-slate-400" : "border-slate-400 bg-white text-[#171C22]"}`}
        placeholder="Search by postcode, street or place name"
      />
      {suggestions.length ? (
        <div className={`mt-2 max-h-72 w-full overflow-y-auto rounded-xl border p-1 ${dark ? "border-slate-600 bg-slate-950" : "bg-white"}`}>
          {suggestions.map((item, index) => (
            <button key={item.placeId} ref={index === 0 ? firstSuggestion : undefined} type="button" onClick={() => select(item)} className={`block min-h-11 w-full touch-manipulation rounded-lg px-3 py-2 text-left text-sm ${dark ? "text-white hover:bg-slate-800 focus-visible:bg-slate-800" : "text-[#171C22] hover:bg-slate-50 focus-visible:bg-blue-50"}`}>
              {item.description}
            </button>
          ))}
          <p translate="no" className={`px-3 py-1 text-xs ${dark ? "text-slate-400" : "text-[#5e5e5e]"}`}>Google Maps</p>
        </div>
      ) : null}
      {matches && !matches.suggestions.length && <p role="status" className={`mt-1 text-sm ${dark ? secondaryText : "text-slate-700"}`}>{matches.error ?? "No matches found. Try the full house number and street, or a nearby place name."}</p>}
    </div>
  );
}
