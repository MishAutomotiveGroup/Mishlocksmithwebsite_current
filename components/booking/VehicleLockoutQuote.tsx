"use client";

import { useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref } from "react";
import { CheckCircle2, Loader2, MessageCircle, Phone, Search } from "lucide-react";
import { siteContent } from "@/content/siteContent";
import { trackCallClick, trackWhatsAppClick } from "@/lib/analytics";
import SearchableSelect from "@/components/vehicle-search/SearchableSelect";
import LockoutLocationField from "@/components/booking/LockoutLocationField";
import { CallLink, useCallAvailability } from "@/components/contact/CallAvailability";
import ClosedQuoteNotice from "@/components/contact/ClosedQuoteNotice";
import {
  fetchLockoutCoverage, LOCKOUT_COVERAGE_UNAVAILABLE, OUTSIDE_LOCKOUT_AREA,
  type LockoutPlaceSelection, type LockoutQuoteLocation,
} from "@/lib/lockout-coverage";
import {
  formatLockoutPrice, LOCKOUT_SERVICE_LABELS, type LockoutKeySituation, type LockoutQuotePrice,
} from "@/lib/lockout-pricing";

type Vehicle = {
  id: string;
  make: string;
  model: string;
  yearFrom: number;
  yearTo: number | null;
  generation: string;
};
type RegVehicle = {
  registration: string;
  make: string;
  model: string;
  year: number | null;
};
type Quote = { prices: LockoutQuotePrice[]; reference: string; location: string };

const quoteCardClass = "rounded-xl border border-blue-200 bg-blue-50 p-4";
const registrationNotFoundMessage = "Registration cannot be found, double check and try again";
const registrationFallbackMessage = "Sorry, the registration search isn't working at the moment, please fill in your car details manually.";
const rejectedVehicleMessage = "Please enter your vehicle details manually instead.";
const keySituations = [
  { value: "locked_inside", label: "Locked inside" },
  { value: "lost", label: "Lost" },
] as const;

function LoadingResult({ label }: { label: string }) {
  return (
    <div role="status" className={quoteCardClass + " flex min-h-24 items-center justify-center"}>
      <Loader2 className="h-5 w-5 text-[#1677FF] motion-safe:animate-spin" aria-hidden="true" />
      <span className="sr-only">{label}</span>
    </div>
  );
}

export type VehicleLockoutQuoteHandle = { prefillLocation: (location: LockoutQuoteLocation) => void };

export default function VehicleLockoutQuote({ ref }: { ref?: Ref<VehicleLockoutQuoteHandle> }) {
  const callAvailable = useCallAvailability();
  const [records, setRecords] = useState<Vehicle[]>([]);
  const [mode, setMode] = useState<"registration" | "manual">("registration");
  const [registration, setRegistration] = useState("");
  const [regLoading, setRegLoading] = useState(false);
  const [registrationError, setRegistrationError] = useState("");
  const [manualEntryReason, setManualEntryReason] = useState<"lookup-failed" | "vehicle-rejected" | null>(null);
  const [make, setMake] = useState("");
  const [model, setModel] = useState("");
  const [recordId, setRecordId] = useState("");
  const [vehicle, setVehicle] = useState<RegVehicle | null>(null);
  const [vehicleYear, setVehicleYear] = useState("");
  const [vehicleConfirmed, setVehicleConfirmed] = useState(false);
  const [keySituation, setKeySituation] = useState<LockoutKeySituation | null>(null);
  const [locationInput, setLocationInput] = useState("");
  const [location, setLocation] = useState<LockoutQuoteLocation | null>(null);
  const [locationLoading, setLocationLoading] = useState(false);
  const [locationError, setLocationError] = useState("");
  const quoteSection = useRef<HTMLElement>(null);
  const locationRevision = useRef(0);
  const quoteRevision = useRef(0);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/key-search-options", { cache: "no-store" })
      .then((response) => response.json())
      .then((body: { records?: Vehicle[] }) => setRecords(body.records ?? []))
      .catch(() => setError("Vehicle choices are temporarily unavailable."));
  }, []);
  const makes = useMemo(
    () => [...new Set(records.map((item) => item.make))].sort(),
    [records],
  );
  const models = useMemo(
    () =>
      [
        ...new Set(
        records
          .filter((item) => item.make === make)
          .map((item) => item.model),
        ),
      ].sort(),
    [make, records],
  );
  const generations = useMemo(
    () =>
      records
        .filter((item) => item.make === make && item.model === model)
        .sort((a, b) => b.yearFrom - a.yearFrom),
    [make, model, records],
  );
  const selectedRecord = records.find((item) => item.id === recordId) ?? null;
  const selectedVehicle = mode === "registration" ? vehicle : selectedRecord;
  const year = Number(vehicleYear);
  const validVehicleDetails = Boolean(selectedVehicle) && Number.isInteger(year) &&
    year >= (mode === "manual" ? selectedRecord?.yearFrom ?? 1950 : 1950) &&
    year <= (mode === "manual" ? selectedRecord?.yearTo ?? 2100 : 2100);
  const vehicleReady = vehicleConfirmed && validVehicleDetails;
  const confirmedVehicle = vehicleReady ? selectedVehicle : null;
  const vehicleLabel = confirmedVehicle ? `${year} ${confirmedVehicle.make} ${confirmedVehicle.model}` : "";
  const canQuote = Boolean(keySituation) && vehicleReady && !locationLoading && Boolean(location);
  const hasQuotedPrice = quote?.prices.some(({ pricePence }) => pricePence !== null);
  const whatsappMessage = quote ? [
    "Hi, I'd like to discuss my vehicle lockout quote.",
    `Vehicle: ${vehicleLabel}${mode === "registration" && registration ? ` (${registration})` : ""}`,
    `Situation: ${keySituations.find(({ value }) => value === keySituation)?.label ?? ""}`,
    `Location: ${quote.location}`,
    ...quote.prices.map(({ service, pricePence }) =>
      `${LOCKOUT_SERVICE_LABELS[service]}: ${pricePence === null ? "Price to be confirmed" : formatLockoutPrice(pricePence)}`,
    ),
    `Reference: ${quote.reference}`,
  ].join("\n") : "";

  function resetQuote() {
    quoteRevision.current += 1;
    setQuote(null);
    setLoading(false);
    setError("");
  }

  function resetVehicleConfirmation() {
    setVehicleConfirmed(false);
    setKeySituation(null);
    resetQuote();
  }

  useImperativeHandle(ref, () => ({
    prefillLocation(location) {
      locationRevision.current += 1;
      setLocationInput(location.address);
      setLocation(location);
      setLocationLoading(false);
      setLocationError("");
      resetQuote();
      quoteSection.current?.focus({ preventScroll: true });
      quoteSection.current?.scrollIntoView({ block: "start" });
    },
  }));

  async function lookupRegistration() {
    if (regLoading) return;
    const value = registration.toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (value.length < 2 || value.length > 8) {
      setRegistrationError(registrationNotFoundMessage);
      return;
    }
    setRegLoading(true);
    setRegistrationError("");
    setVehicle(null);
    resetVehicleConfirmation();
    try {
      const response = await fetch("/api/vehicle-registration", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ registration: value }),
        signal: AbortSignal.timeout(10_000),
      });
      if (response.status === 400 || response.status === 404) {
        setRegistrationError(registrationNotFoundMessage);
        return;
      }
      if (!response.ok) throw new Error("Registration lookup failed");
      const body = (await response.json()) as { vehicle?: RegVehicle };
      if (!body.vehicle?.make || !body.vehicle.model || !body.vehicle.year) {
        throw new Error("Registration lookup returned incomplete vehicle details");
      }
      setVehicle(body.vehicle);
      setRegistration(body.vehicle.registration);
      setVehicleYear(String(body.vehicle.year));
    } catch {
      setMake("");
      setModel("");
      setRecordId("");
      setVehicleYear("");
      setMode("manual");
      setManualEntryReason("lookup-failed");
    } finally {
      setRegLoading(false);
    }
  }
  function editLocation(value: string) {
    locationRevision.current += 1;
    setLocationInput(value);
    setLocation(null);
    setLocationError("");
    setLocationLoading(false);
    resetQuote();
  }

  async function selectLocation(place: LockoutPlaceSelection) {
    editLocation(place.description);
    const revision = locationRevision.current;
    setLocationLoading(true);
    try {
      const coverage = await fetchLockoutCoverage(place);
      if (revision !== locationRevision.current) return;
      if (coverage.covered) {
        setLocationInput(coverage.location.address);
        setLocation(coverage.location);
      } else {
        setLocationError(OUTSIDE_LOCKOUT_AREA);
      }
    } catch (cause) {
      if (revision === locationRevision.current) setLocationError(cause instanceof Error ? cause.message : LOCKOUT_COVERAGE_UNAVAILABLE);
    } finally {
      if (revision === locationRevision.current) setLocationLoading(false);
    }
  }

  async function getQuote(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading || quote || !canQuote || !confirmedVehicle || !location) return;

    const revision = quoteRevision.current;
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/lockout-quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          make: confirmedVehicle.make,
          model: confirmedVehicle.model,
          year,
          generation: mode === "manual" ? selectedRecord?.generation : "",
          recordId: mode === "manual" ? selectedRecord?.id : undefined,
          placeId: location.placeId,
          keySituation,
        }),
      });
      const body = await response.json() as Quote | { error: string };
      if ("error" in body) throw new Error(body.error);
      if (!response.ok) throw new Error("Unable to calculate your quote.");
      if (revision === quoteRevision.current) setQuote(body);
    } catch (cause) {
      if (revision === quoteRevision.current) {
        setError(cause instanceof Error ? cause.message : "Unable to calculate your quote.");
      }
    } finally {
      if (revision === quoteRevision.current) setLoading(false);
    }
  }

  return (
    <section id="lockout-quote" ref={quoteSection} tabIndex={-1} aria-labelledby="lockout-quote-heading" className="scroll-mt-24 text-[#171C22] focus:outline-none">
      <div className="mx-auto max-w-3xl rounded-2xl border bg-white p-5 shadow-lg sm:p-8">
        <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#1677FF]">
          Vehicle lockout
        </p>
        <h2 id="lockout-quote-heading" className="mt-1 text-2xl font-extrabold text-[#171C22]">
          Get an instant quote
        </h2>
        <p className="mt-2 text-sm text-slate-600">
          Tell us which vehicle needs opening and where it is located.
        </p>
        <form onSubmit={getQuote} className="mt-6 space-y-5">
          <div className="grid grid-cols-2 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              disabled={regLoading}
              aria-pressed={mode === "registration"}
              onClick={() => {
                setMode("registration");
                setRegistrationError("");
                setManualEntryReason(null);
                setVehicle(null);
                resetVehicleConfirmation();
              }}
              className={`rounded-lg px-3 py-2.5 text-sm font-bold ${mode === "registration" ? "bg-white shadow" : "text-slate-500"}`}
            >
              Use registration
            </button>
            <button
              type="button"
              disabled={regLoading}
              aria-pressed={mode === "manual"}
              onClick={() => {
                setMode("manual");
                setVehicle(null);
                resetVehicleConfirmation();
              }}
              className={`rounded-lg px-3 py-2.5 text-sm font-bold ${mode === "manual" ? "bg-white shadow" : "text-slate-500"}`}
            >
              Select manually
            </button>
          </div>
          {manualEntryReason ? (
            <p role={manualEntryReason === "lookup-failed" ? "alert" : "status"} className="rounded-lg bg-amber-50 p-3 text-sm font-semibold text-amber-900">
              {manualEntryReason === "lookup-failed" ? registrationFallbackMessage : rejectedVehicleMessage}
            </p>
          ) : null}
          {mode === "registration" ? (
            <div>
              <label className="text-sm font-bold">
                Vehicle registration <span className="text-red-600">*</span>
                <div className="mt-2 flex gap-2">
                  <input
                    value={registration}
                    disabled={regLoading}
                    aria-invalid={Boolean(registrationError)}
                    aria-describedby={registrationError ? "lockout-registration-error" : undefined}
                    onKeyDown={(event) => {
                      if (event.key !== "Enter") return;
                      event.preventDefault();
                      void lookupRegistration();
                    }}
                    onChange={(event) => {
                      setRegistration(event.target.value.toUpperCase());
                      setRegistrationError("");
                      setVehicle(null);
                      resetVehicleConfirmation();
                    }}
                    className="h-11 min-w-0 flex-1 rounded-xl border px-3 uppercase"
                    placeholder="AB12 CDE"
                  />
                  <button
                    type="button"
                    onClick={() => void lookupRegistration()}
                    disabled={regLoading}
                    className="inline-flex h-11 items-center gap-2 rounded-xl bg-slate-900 px-4 font-bold text-white"
                  >
                    <Search className="h-4 w-4" aria-hidden="true" />
                    Find
                  </button>
                </div>
              </label>
              {registrationError ? (
                <p id="lockout-registration-error" role="alert" className="mt-2 text-sm font-semibold text-red-700">
                  {registrationError}
                </p>
              ) : null}
              {regLoading ? (
                <div className="mt-3"><LoadingResult label="Looking up your vehicle" /></div>
              ) : vehicle ? (
                <div
                  className={`mt-3 rounded-xl border p-4 ${vehicleConfirmed ? "border-emerald-200 bg-emerald-50" : "border-blue-200 bg-blue-50"}`}
                >
                  <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                    Vehicle found
                  </p>
                  <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-1">
                    <p className="min-w-0 wrap-anywhere text-xl font-extrabold">
                      {vehicle.make} {vehicle.model}
                    </p>
                    <p className="shrink-0 text-base font-bold text-slate-700">
                      {vehicle.year}
                    </p>
                  </div>
                  {vehicleConfirmed ? (
                    <p className="mt-3 flex items-center gap-2 text-sm font-bold text-emerald-700">
                      <CheckCircle2 className="h-5 w-5" />
                      Vehicle confirmed
                    </p>
                  ) : (
                    <div className="mt-4">
                      <p className="text-sm font-bold">
                        Is this the correct vehicle?
                      </p>
                      <div className="mt-2 grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setVehicleConfirmed(true)}
                          className="rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-800"
                        >
                          Yes, correct
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setMode("manual");
                            setManualEntryReason("vehicle-rejected");
                            setVehicle(null);
                            setVehicleYear("");
                            resetVehicleConfirmation();
                          }}
                          className="rounded-lg bg-red-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-red-800"
                        >
                          No
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : null}
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              <SearchableSelect
                variant="light"
                label="Make *"
                value={make}
                options={makes.map((value) => ({ value, label: value }))}
                placeholder="Select make"
                onChange={(value) => {
                  setMake(value);
                  setModel("");
                  setRecordId("");
                  setVehicleYear("");
                  resetVehicleConfirmation();
                }}
              />
              <SearchableSelect
                variant="light"
                label="Model *"
                value={model}
                options={models.map((value) => ({ value, label: value }))}
                placeholder="Select model"
                disabled={!make}
                onChange={(value) => {
                  setModel(value);
                  setRecordId("");
                  setVehicleYear("");
                  resetVehicleConfirmation();
                }}
              />
              <div className="sm:col-span-2">
                <SearchableSelect
                  variant="light"
                  label="Year / generation *"
                  value={recordId}
                  options={generations.map((item) => ({
                    value: item.id,
                    label: `${item.yearFrom}${item.yearTo ? `–${item.yearTo}` : "–present"}${item.generation ? ` (${item.generation})` : ""}`,
                  }))}
                  placeholder="Select year / generation"
                  disabled={!model}
                  onChange={(value) => {
                    setRecordId(value);
                    const chosen = records.find((item) => item.id === value);
                    setVehicleYear(chosen ? String(chosen.yearFrom) : "");
                    resetVehicleConfirmation();
                  }}
                />
              </div>
              {selectedRecord ? (
                <label className="sm:col-span-2 text-sm font-bold">
                  Exact vehicle year <span className="text-red-600">*</span>
                  <input
                    type="number"
                    min={selectedRecord.yearFrom}
                    max={selectedRecord.yearTo ?? 2100}
                    value={vehicleYear}
                    onChange={(event) => {
                      setVehicleYear(event.target.value);
                      resetVehicleConfirmation();
                    }}
                    className="mt-2 h-11 w-full rounded-xl border px-3 font-normal"
                  />
                </label>
              ) : null}
              {selectedRecord ? (
                <div className="sm:col-span-2">
                  {vehicleReady ? (
                    <p role="status" className="flex items-center gap-2 text-sm font-bold text-emerald-700">
                      <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                      Vehicle confirmed
                    </p>
                  ) : (
                    <button
                      type="button"
                      disabled={!validVehicleDetails}
                      onClick={() => setVehicleConfirmed(true)}
                      className="min-h-11 rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-40"
                    >
                      Confirm vehicle
                    </button>
                  )}
                </div>
              ) : null}
            </div>
          )}
          {vehicleReady ? (
            <fieldset>
              <legend className="text-sm font-bold">Are the keys locked inside the vehicle or lost?</legend>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {keySituations.map(({ value, label }) => (
                  <label key={value} className="cursor-pointer">
                    <input
                      type="radio"
                      name="key-situation"
                      value={value}
                      checked={keySituation === value}
                      onChange={() => {
                        setKeySituation(value);
                        resetQuote();
                      }}
                      required
                      className="peer sr-only"
                    />
                    <span className="flex min-h-11 items-center justify-center rounded-xl border border-slate-300 px-3 py-2 text-center text-sm font-bold hover:bg-slate-50 peer-checked:border-blue-600 peer-checked:bg-blue-50 peer-checked:text-blue-800 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-blue-600">
                      {label}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          ) : null}
          {vehicleReady && keySituation ? (
            <section className="rounded-xl border bg-slate-50 p-4">
              <LockoutLocationField value={locationInput} busy={locationLoading} confirmed={Boolean(location)} onChange={editLocation} onSelect={selectLocation} />
              {locationLoading ? (
                <p role="status" className="mt-2 flex items-center gap-2 text-sm text-slate-600">
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Checking coverage…
                </p>
              ) : location ? (
                <p role="status" className="mt-2 text-xs font-bold text-emerald-700">Location confirmed</p>
              ) : null}
              {locationError && (
                <p role="alert" className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-base font-bold text-red-800">{locationError}</p>
              )}
            </section>
          ) : null}
          {!quote ? (
            <button
              type="submit"
              disabled={!canQuote || loading}
              className="flex min-h-12 w-full items-center justify-center rounded-xl bg-[#1677FF] px-4 font-extrabold text-white disabled:opacity-40"
            >
              Calculate quote
            </button>
          ) : null}
          {loading ? (
            <LoadingResult label="Calculating your quote" />
          ) : quote ? (
            <div className={quoteCardClass + " space-y-4"}>
              <div role="status" className="space-y-3">
                <p className="text-sm font-semibold">{vehicleLabel}</p>
                <dl className="divide-y divide-blue-200">
                  {quote.prices.map(({ service, pricePence }) => (
                    <div key={service} className="py-3 first:pt-0 last:pb-0">
                      <dt className="text-sm font-bold text-blue-700">{LOCKOUT_SERVICE_LABELS[service]}</dt>
                      {pricePence === null ? (
                        <dd className="mt-1 text-sm text-slate-700">Choose your vehicle generation manually or contact us to confirm the key price.</dd>
                      ) : (
                        <dd>
                          <div className="flex flex-wrap items-baseline gap-x-2">
                            <span className="text-3xl font-black text-[#1677FF]">{formatLockoutPrice(pricePence)}</span>
                            <small className="text-xs text-slate-700">All inclusive price</small>
                          </div>
                          {service === "all_keys_lost" ? (
                            <p className="mt-1 text-sm">Price includes entry to your car as well as 1 spare key.</p>
                          ) : null}
                        </dd>
                      )}
                    </div>
                  ))}
                </dl>
              </div>
              <div className="space-y-2 border-t border-blue-200 pt-4">
                <ClosedQuoteNotice className="rounded-lg border border-red-600 bg-white/80 p-3 text-sm text-blue-950 [&>strong]:text-red-700" />
                {callAvailable && hasQuotedPrice ? <p className="text-lg font-bold">Please call to confirm your booking</p> : null}
                {callAvailable ? <p className="text-sm font-semibold">Have your reference number ready when you call.</p> : null}
                <p className="text-center text-sm">Reference number <strong className="ml-1 text-lg">{quote.reference}</strong></p>
                <CallLink
                  href={`tel:${siteContent.business.phoneE164}`}
                  onClick={() => trackCallClick("lockout-quote")}
                  className="flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[#1677FF] px-4 font-bold text-white hover:bg-[#0D63DA]"
                >
                  <Phone size={17} aria-hidden="true" /> {hasQuotedPrice ? "Call to confirm" : "Call for a quote"}
                </CallLink>
              </div>
              {siteContent.business.whatsappEnabled && siteContent.business.whatsappNumber ? (
                <div className="space-y-2 border-t border-blue-200 pt-4">
                  {callAvailable ? <p className="text-sm font-semibold">Prefer to message us?</p> : null}
                  <a
                    href={`https://wa.me/${siteContent.business.whatsappNumber}?text=${encodeURIComponent(whatsappMessage)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => trackWhatsAppClick("lockout-quote")}
                    className="flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[#25D366] px-4 text-center font-bold text-[#171C22] hover:bg-[#20BD5A] lg:mx-auto lg:w-fit"
                  >
                    <MessageCircle size={17} aria-hidden="true" /> Message us on WhatsApp
                  </a>
                </div>
              ) : null}
            </div>
          ) : null}
          {error ? (
            <p role="alert" className={`rounded-lg bg-red-50 p-3 font-semibold text-red-700 ${error === OUTSIDE_LOCKOUT_AREA ? "text-base" : "text-sm"}`}>
              {error}
            </p>
          ) : null}
        </form>
      </div>
    </section>
  );
}
