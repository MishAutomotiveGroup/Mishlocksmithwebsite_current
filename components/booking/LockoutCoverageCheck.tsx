"use client";

import { useState, type FormEvent } from "react";
import { ChevronRight, MapPin } from "lucide-react";
import type { LockoutQuoteLocation } from "@/components/booking/VehicleLockoutQuote";

type CoverageResult =
  | { covered: true; location: LockoutQuoteLocation }
  | { covered: false };

export default function LockoutCoverageCheck({ phoneHref, onGetQuote }: {
  phoneHref: string;
  onGetQuote: (location: LockoutQuoteLocation) => void;
}) {
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<CoverageResult | null>(null);
  const [error, setError] = useState("");

  async function checkCoverage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading || input.trim().length < 3) return;
    setLoading(true);
    setResult(null);
    setError("");
    try {
      const response = await fetch("/api/lockout-coverage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ location: input.trim() }),
      });
      const body = await response.json() as CoverageResult | { error: string };
      if (!response.ok || "error" in body) {
        throw new Error("error" in body ? body.error : "We couldn’t check coverage right now.");
      }
      setResult(body);
    } catch (cause) {
      setError(cause instanceof Error && cause.name !== "TypeError" && cause.name !== "SyntaxError"
        ? cause.message
        : "We couldn’t check coverage right now.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mb-6 max-w-xl rounded-xl border border-slate-200 bg-[#F4F6F8] p-4 sm:p-5">
      <p className="mb-3 text-sm text-[#171C22]">Don’t see your area listed? Enter your location below to confirm.</p>
      <form onSubmit={checkCoverage}>
        <label htmlFor="lockout-coverage-location" className="text-sm font-bold text-[#171C22]">Vehicle address or UK postcode</label>
        <div className="mt-1.5 flex flex-col gap-2 sm:flex-row">
          <input
            id="lockout-coverage-location"
            value={input}
            onChange={(event) => {
              setInput(event.target.value);
              setResult(null);
              setError("");
            }}
            required
            minLength={3}
            maxLength={200}
            readOnly={loading}
            placeholder="e.g. GU1 4UT"
            className="min-h-11 min-w-0 flex-1 rounded-lg border border-slate-400 bg-white px-3 text-base text-[#171C22] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1677FF]"
          />
          <button type="submit" disabled={loading || input.trim().length < 3} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[#1677FF] px-4 text-sm font-bold text-[#171C22] transition-colors hover:bg-[#0D63DA] disabled:opacity-50">
            <MapPin size={16} aria-hidden="true" /> {loading ? "Checking…" : "Check coverage"}
          </button>
        </div>
      </form>
      <div aria-live="polite">
        {error && <p className="mt-3 text-sm text-[#171C22]">{error} <a href={phoneHref} className="font-bold underline">Call us to check.</a></p>}
        {result && (
          <div className="mt-3 rounded-lg border border-slate-200 bg-white p-3 text-sm text-[#171C22]">
            <p className="font-bold">{result.covered ? "Your location is within our coverage area." : "Your location is outside the area we cover."}</p>
            <p translate="no" className="mt-1 whitespace-nowrap text-xs text-[#5e5e5e]">Google Maps</p>
          </div>
        )}
      </div>
      {result?.covered && (
        <button type="button" onClick={() => onGetQuote(result.location)} className="mt-3 inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[#1677FF] px-4 text-sm font-bold text-[#171C22] transition-colors hover:bg-[#0D63DA]">
          Get a quote now <ChevronRight size={16} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
