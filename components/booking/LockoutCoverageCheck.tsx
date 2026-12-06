"use client";

import { useRef, useState } from "react";
import { ChevronRight } from "lucide-react";
import LockoutLocationField from "@/components/booking/LockoutLocationField";
import { useCallAvailability } from "@/components/contact/CallAvailability";
import { fetchLockoutCoverage, LOCKOUT_COVERAGE_UNAVAILABLE, OUTSIDE_LOCKOUT_AREA, type LockoutCoverageResult, type LockoutPlaceSelection, type LockoutQuoteLocation } from "@/lib/lockout-coverage";

const quoteClassName = "mt-3 inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[#1677FF] px-4 text-sm font-bold text-[#171C22] transition-colors hover:bg-[#0D63DA]";
const quoteLabel = <>Get a quote now <ChevronRight size={16} aria-hidden="true" /></>;

type QuoteAction =
  | { quoteHref: string; onGetQuote?: never }
  | { quoteHref?: never; onGetQuote: (location: LockoutQuoteLocation) => void };

export default function LockoutCoverageCheck({ phoneHref, quoteHref, onGetQuote }: { phoneHref: string } & QuoteAction) {
  const callAvailable = useCallAvailability();
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<LockoutCoverageResult | null>(null);
  const [error, setError] = useState("");
  const revision = useRef(0);

  async function checkCoverage(place: LockoutPlaceSelection) {
    const request = ++revision.current;
    setInput(place.description);
    setLoading(true);
    setResult(null);
    setError("");
    try {
      const coverage = await fetchLockoutCoverage(place);
      if (request !== revision.current) return;
      if (coverage.covered) setInput(coverage.location.address);
      setResult(coverage);
    } catch (cause) {
      if (request === revision.current) setError(cause instanceof Error ? cause.message : LOCKOUT_COVERAGE_UNAVAILABLE);
    } finally {
      if (request === revision.current) setLoading(false);
    }
  }

  return (
    <div className="mb-6 max-w-xl rounded-xl border border-slate-200 bg-[#F4F6F8] p-4 sm:p-5">
      <p className="mb-3 text-sm text-[#171C22]">Don’t see your area listed? Enter your location below to confirm.</p>
      <LockoutLocationField value={input} busy={loading} confirmed={result?.covered === true} onSelect={checkCoverage} onChange={(value) => {
        revision.current += 1;
        setInput(value);
        setLoading(false);
        setResult(null);
        setError("");
      }} />
      <div aria-live="polite">
        {loading && <p className="mt-3 text-sm text-slate-700">Checking coverage…</p>}
        {error && (
          <p className="mt-3 text-sm text-[#171C22]">
            {error === LOCKOUT_COVERAGE_UNAVAILABLE && callAvailable
              ? <>{"We couldn’t check coverage right now. "}<a href={phoneHref} className="font-bold underline">Call us to check your location.</a></>
              : error}
          </p>
        )}
        {result && (
          <div className={`mt-3 rounded-lg border p-3 ${result.covered ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-red-200 bg-red-50 text-red-800"}`}>
            <p className="text-base font-bold">{result.covered ? "Your location is within our coverage area." : OUTSIDE_LOCKOUT_AREA}</p>
            <p translate="no" className="mt-1 whitespace-nowrap text-xs text-[#5e5e5e]">Google Maps</p>
          </div>
        )}
      </div>
      {result?.covered && (onGetQuote ? (
        <button type="button" onClick={() => onGetQuote(result.location)} className={quoteClassName}>
          {quoteLabel}
        </button>
      ) : (
        <a href={quoteHref} className={quoteClassName}>{quoteLabel}</a>
      ))}
    </div>
  );
}
