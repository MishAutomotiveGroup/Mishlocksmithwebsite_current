"use client";
import { useEffect, useMemo, useState } from "react";
import { Check, Loader2, MessageCircle, Phone, Search } from "lucide-react";
import { siteContent } from "@/content/siteContent";
import { trackCallClick, trackWhatsAppClick } from "@/lib/analytics";
import { InstantQuoteCard, VehicleEntryToggle } from "@/components/booking/InstantQuoteForm";
import LockoutLocationField from "@/components/booking/LockoutLocationField";
import SearchableSelect from "@/components/vehicle-search/SearchableSelect";
import ClosedQuoteNotice from "@/components/contact/ClosedQuoteNotice";
import { CallLink, useCallAvailability } from "@/components/contact/CallAvailability";
import { fetchLockoutCoverage, LOCKOUT_COVERAGE_UNAVAILABLE, OUTSIDE_LOCKOUT_AREA, type LockoutPlaceSelection, type LockoutQuoteLocation } from "@/lib/lockout-coverage";
import { formatLockoutPrice } from "@/lib/lockout-pricing";
type VehicleRecordOption = {
  id: string;
  make: string;
  model: string;
  yearFrom: number;
  yearTo: number | null;
  generation: string;
};
type QuoteResult = { pricePence: number | null; reference: string; location: string };
type RegistrationVehicle = {
  registration: string;
  make: string;
  model: string;
  year: number | null;
};
function normaliseWords(value: string) {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}
function normaliseMake(value: string) {
  const normalised = normaliseWords(value).replace(/\s+/g, "");
  if (normalised === "opel" || normalised === "vauxhall") return "vauxhall";
  if (normalised === "kgm" || normalised === "ssangyong") return "kgm";
  if (normalised === "ds" || normalised === "dsautomobiles") return "ds";
  return normalised;
}
function modelMatches(apiModel: string, catalogueModel: string) {
  const api = normaliseWords(apiModel);
  const catalogue = normaliseWords(catalogueModel);
  return api === catalogue || api.startsWith(`${catalogue} `) || catalogue.startsWith(`${api} `);
}
function generationLabel(record: Pick<VehicleRecordOption, "yearFrom" | "yearTo" | "generation">) {
  const years =
    record.yearTo && record.yearTo !== record.yearFrom
      ? `${record.yearFrom}–${record.yearTo}`
      : String(record.yearFrom);
  return record.generation ? `${years} (${record.generation})` : years;
}
export default function VehicleQuoteSearch() {
  const callAvailable = useCallAvailability();
  const [records, setRecords] = useState<VehicleRecordOption[]>([]);
  const [optionsLoading, setOptionsLoading] = useState(true);
  const [optionsError, setOptionsError] = useState("");
  const [searchMode, setSearchMode] = useState<"registration" | "manual">("registration");
  const [make, setMake] = useState("");
  const [model, setModel] = useState("");
  const [recordId, setRecordId] = useState("");
  const [registration, setRegistration] = useState("");
  const [registrationLoading, setRegistrationLoading] = useState(false);
  const [registrationError, setRegistrationError] = useState("");
  const [registrationVehicle, setRegistrationVehicle] = useState<RegistrationVehicle | null>(null);
  const [registrationConfirmed, setRegistrationConfirmed] = useState<boolean | null>(null);
  const [registrationCandidateIds, setRegistrationCandidateIds] = useState<string[] | null>(null);
  const [workingKey, setWorkingKey] = useState<"" | "yes" | "no">("");
  const [quoteResult, setQuoteResult] = useState<QuoteResult | null>(null);
  const [locationInput, setLocationInput] = useState("");
  const [place, setPlace] = useState<LockoutQuoteLocation | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    fetch("/api/key-search-options", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("Vehicle options are temporarily unavailable.");
        return response.json() as Promise<{ records: VehicleRecordOption[] }>;
      })
      .then((body) => {
        if (active) setRecords(body.records);
      })
      .catch((loadError: unknown) => {
        if (active)
          setOptionsError(
            loadError instanceof Error ? loadError.message : "Vehicle options are temporarily unavailable.",
          );
      })
      .finally(() => {
        if (active) setOptionsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);
  const makes = useMemo(
    () => [...new Set(records.map((record) => record.make))].sort((a, b) => a.localeCompare(b, "en-GB")),
    [records],
  );
  const models = useMemo(
    () =>
      [...new Set(records.filter((record) => record.make === make).map((record) => record.model))].sort((a, b) =>
        a.localeCompare(b, "en-GB", { numeric: true }),
      ),
    [make, records],
  );
  const generations = useMemo(
    () =>
      records
        .filter((record) => record.make === make && record.model === model)
        .sort((a, b) => b.yearFrom - a.yearFrom),
    [make, model, records],
  );
  const visibleGenerations = useMemo(
    () =>
      registrationCandidateIds
        ? generations.filter((record) => registrationCandidateIds.includes(record.id))
        : generations,
    [generations, registrationCandidateIds],
  );
  const makeOptions = useMemo(() => makes.map((item) => ({ value: item, label: item })), [makes]);
  const modelOptions = useMemo(() => models.map((item) => ({ value: item, label: item })), [models]);
  const generationOptions = useMemo(
    () =>
      visibleGenerations.map((record) => ({
        value: record.id,
        label: generationLabel(record),
      })),
    [visibleGenerations],
  );
  const selectedRecord = records.find((record) => record.id === recordId) ?? null;
  const showWorkingKeyQuestion = Boolean(selectedRecord) && (searchMode === "manual" || registrationConfirmed === true);
  const canQuote = showWorkingKeyQuestion && Boolean(workingKey && place);
  const serviceLabel = workingKey === "yes" ? "Spare car key" : "All keys lost";
  const vehicleLabel = selectedRecord
    ? [selectedRecord.make, selectedRecord.model, generationLabel(selectedRecord)].join(" ")
    : "";
  const quotedPrice = quoteResult?.pricePence != null ? formatLockoutPrice(quoteResult.pricePence) : null;
  const whatsappMessage = quoteResult ? [
    "Hi, I'd like to discuss my car key quote.",
    "Vehicle: " + vehicleLabel + (searchMode === "registration" && registration ? " (" + registration + ")" : ""),
    "Service: " + serviceLabel,
    "Location: " + quoteResult.location,
    "Price: " + (quotedPrice ?? "To be confirmed"),
    "Reference: " + quoteResult.reference,
  ].join("\n") : "";

  function resetResult() {
    setQuoteResult(null);
    setError("");
  }
  async function selectLocation(selection: LockoutPlaceSelection) {
    setLocationInput(selection.description);
    setPlace(null);
    setLoading(true);
    resetResult();
    try {
      const coverage = await fetchLockoutCoverage(selection);
      if (!coverage.covered) {
        setError(OUTSIDE_LOCKOUT_AREA);
        return;
      }
      setLocationInput(coverage.location.address);
      setPlace(coverage.location);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : LOCKOUT_COVERAGE_UNAVAILABLE);
    } finally {
      setLoading(false);
    }
  }
  function switchToManualSearch() {
    if (searchMode === "manual") return;
    setSearchMode("manual");
    setRegistrationVehicle(null);
    setRegistrationConfirmed(null);
    setRegistrationCandidateIds(null);
    setWorkingKey("");
    resetResult();
  }
  function switchToRegistrationSearch() {
    if (searchMode === "registration") return;
    setSearchMode("registration");
    setRegistrationError("");
    setMake("");
    setModel("");
    setRecordId("");
    setWorkingKey("");
    setRegistrationVehicle(null);
    setRegistrationConfirmed(null);
    setRegistrationCandidateIds(null);
    resetResult();
  }
  async function calculateQuote() {
    if (!canQuote || !place || loading || quoteResult) return;
    setLoading(true);
    resetResult();
    try {
      const response = await fetch("/api/spare-key-quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recordId, hasWorkingKey: workingKey === "yes", placeId: place.placeId,
          registration: searchMode === "registration" ? registrationVehicle?.registration : undefined,
          vehicleYear: searchMode === "registration" ? registrationVehicle?.year : undefined,
        }),
      });
      const result = (await response.json()) as QuoteResult & {
        error?: string;
      };
      if (!response.ok) throw new Error(result.error || "Quote lookup failed");
      setQuoteResult(result);
    } catch (lookupError) {
      setError(lookupError instanceof Error ? lookupError.message : "We couldn't check this vehicle right now.");
    } finally {
      setLoading(false);
    }
  }
  async function lookupRegistration() {
    const cleanedRegistration = registration.toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (registrationLoading || loading) return;
    if (cleanedRegistration.length < 2) {
      setRegistrationError("Enter a valid registration number.");
      return;
    }
    setRegistrationLoading(true);
    setRegistrationError("");
    setRegistrationVehicle(null);
    setRegistrationConfirmed(null);
    setRegistrationCandidateIds(null);
    setMake("");
    setModel("");
    setRecordId("");
    setWorkingKey("");
    resetResult();
    try {
      const response = await fetch("/api/vehicle-registration", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ registration: cleanedRegistration }),
      });
      if (response.status >= 500 || response.status === 429) {
        setRegistrationError("Registration search is temporarily unavailable.");
        switchToManualSearch();
        return;
      }
      const body = (await response.json()) as {
        vehicle?: RegistrationVehicle;
        error?: string;
      };
      if (!response.ok || !body.vehicle) {
        setRegistrationError(body.error || "Registration search failed.");
        return;
      }
      const vehicle = body.vehicle;
      setRegistration(vehicle.registration);
      setRegistrationVehicle(vehicle);
      setRegistrationConfirmed(null);
      setWorkingKey("");
      const matchedMake = makes.find((item) => normaliseMake(item) === normaliseMake(vehicle.make)) ?? "";
      const matchedModels = matchedMake
        ? [...new Set(records.filter((record) => record.make === matchedMake).map((record) => record.model))]
        : [];
      const matchedModel = matchedModels.find((item) => modelMatches(vehicle.model, item)) ?? "";
      const candidates =
        matchedMake && matchedModel
          ? records.filter(
              (record) =>
                record.make === matchedMake &&
                record.model === matchedModel &&
                (vehicle.year === null ||
                  (record.yearFrom <= vehicle.year && (record.yearTo ?? new Date().getFullYear() + 1) >= vehicle.year)),
            )
          : [];
      setMake(matchedMake);
      setModel(matchedModel);
      setRegistrationCandidateIds(candidates.length > 0 ? candidates.map((record) => record.id) : null);
      setRecordId(candidates.length === 1 ? candidates[0].id : "");
    } catch {
      setRegistrationError("Registration search is temporarily unavailable.");
      switchToManualSearch();
    } finally {
      setRegistrationLoading(false);
    }
  }
  return (
    <InstantQuoteCard
      theme="dark"
      service="Spare car key"
      heading="Request a quote"
      headingId="spare-key-quote-heading"
      description="Choose your vehicle, tell us if you have a working key, then select its location. We’ll confirm the price."
      testId="vehicle-quote-search"
    >
      {optionsLoading ? (
        <div role="status" className="mt-6 flex min-h-28 items-center justify-center gap-2 text-sm text-slate-300">
          <Loader2 size={18} aria-hidden="true" className="animate-spin text-blue-400" /> Loading vehicles…
        </div>
      ) : optionsError ? (
        <p className="mt-6 rounded-xl border border-amber-800 bg-amber-950 p-4 text-sm text-amber-200" role="alert">
          {optionsError}
        </p>
      ) : records.length === 0 ? (
        <p className="mt-6 rounded-xl border border-slate-700 bg-slate-950 p-4 text-sm text-slate-300">
          Vehicle choices are temporarily unavailable. Please message us on WhatsApp or use the email enquiry form on
          our contact page.
        </p>
      ) : (
        <form
          className="mt-6 space-y-5"
          onSubmit={(event) => {
            event.preventDefault();
            void calculateQuote();
          }}
        >
          <VehicleEntryToggle
            theme="dark"
            mode={searchMode}
            disabled={registrationLoading || loading}
            onChange={(mode) => {
              if (mode === "registration") switchToRegistrationSearch();
              else switchToManualSearch();
            }}
          />
          {registrationError && searchMode === "manual" && (
            <p className="rounded-xl border border-amber-800 bg-amber-950 p-3 text-sm text-amber-200" role="alert">
              {registrationError}
            </p>
          )}
          {searchMode === "registration" ? (
            <div>
              <label htmlFor="vehicle-registration" className="text-sm font-bold">
                Vehicle registration{" "}
                <span className="text-red-400" aria-hidden="true">
                  *
                </span>
              </label>
              <div className="mt-2 flex gap-2">
                <input
                  id="vehicle-registration"
                  value={registration}
                  disabled={registrationLoading || loading}
                  aria-invalid={Boolean(registrationError)}
                  aria-describedby={registrationError ? "spare-registration-error" : undefined}
                  onChange={(event) => {
                    setRegistration(
                      event.target.value
                        .toUpperCase()
                        .replace(/[^A-Z0-9 ]/g, "")
                        .slice(0, 9),
                    );
                    setRegistrationError("");
                    setRegistrationVehicle(null);
                    setRegistrationConfirmed(null);
                    setRegistrationCandidateIds(null);
                    setMake("");
                    setModel("");
                    setRecordId("");
                    setWorkingKey("");
                    resetResult();
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      void lookupRegistration();
                    }
                  }}
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="AB12 CDE"
                  className="h-11 min-w-0 flex-1 rounded-xl border border-slate-600 bg-slate-950 px-3 uppercase text-white placeholder:text-slate-400 focus-visible:outline-2 focus-visible:outline-blue-400 disabled:opacity-60"
                />
                <button
                  type="button"
                  onClick={() => void lookupRegistration()}
                  disabled={registrationLoading || loading || registration.trim().length < 2}
                  className="inline-flex h-11 items-center gap-2 rounded-xl bg-slate-700 px-4 font-bold text-white hover:bg-slate-600 disabled:opacity-50"
                >
                  {registrationLoading ? (
                    <Loader2 size={16} aria-hidden="true" className="animate-spin" />
                  ) : (
                    <Search size={16} aria-hidden="true" />
                  )}
                  Find
                </button>
              </div>
              {registrationError && (
                <p id="spare-registration-error" role="alert" className="mt-2 text-sm font-semibold text-red-300">
                  {registrationError}
                </p>
              )}
              {registrationLoading ? (
                <p
                  role="status"
                  className="mt-3 rounded-xl border border-blue-800 bg-blue-950 p-4 text-sm text-blue-200"
                >
                  Looking up your vehicle…
                </p>
              ) : registrationVehicle ? (
                <div
                  className={`mt-3 rounded-xl border p-4 ${registrationConfirmed ? "border-emerald-800 bg-emerald-950" : "border-blue-800 bg-blue-950"}`}
                >
                  <div role="status">
                    <p className="text-xs font-bold uppercase tracking-wide text-slate-300">Vehicle found</p>
                    <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-1">
                      <p className="min-w-0 wrap-anywhere text-xl font-extrabold">
                        {registrationVehicle.make} {registrationVehicle.model}
                      </p>
                      {registrationVehicle.year && (
                        <p className="text-base font-bold text-slate-300">{registrationVehicle.year}</p>
                      )}
                    </div>
                  </div>
                  {registrationConfirmed ? (
                    <p role="status" className="mt-3 flex items-center gap-2 text-sm font-bold text-emerald-300">
                      <Check size={18} aria-hidden="true" /> Vehicle confirmed
                    </p>
                  ) : (
                    <div className="mt-4">
                      <p className="text-sm font-bold">Is this the correct vehicle?</p>
                      <div className="mt-2 grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setRegistrationConfirmed(true);
                            setWorkingKey("");
                            resetResult();
                          }}
                          className="rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-800"
                        >
                          Yes, correct
                        </button>
                        <button
                          type="button"
                          onClick={switchToManualSearch}
                          className="rounded-lg bg-red-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-red-800"
                        >
                          No
                        </button>
                      </div>
                    </div>
                  )}
                  {registrationConfirmed && registrationCandidateIds && registrationCandidateIds.length > 1 && (
                    <div className="mt-3 border-t border-emerald-800 pt-3">
                      <SearchableSelect
                        variant="charcoal"
                        label="Choose the exact year and generation"
                        value={recordId}
                        options={generationOptions}
                        placeholder="Select year / generation"
                        disabled={loading}
                        onChange={(nextRecordId) => {
                          setRecordId(nextRecordId);
                          setWorkingKey("");
                          resetResult();
                        }}
                      />
                    </div>
                  )}
                  {registrationConfirmed && !registrationCandidateIds && (
                    <div className="mt-3 border-t border-emerald-800 pt-3">
                      <p className="text-sm text-slate-300">
                        We found the vehicle, but could not safely match its exact generation.
                      </p>
                      <button
                        type="button"
                        onClick={switchToManualSearch}
                        className="mt-2 text-sm font-bold text-blue-300 hover:underline"
                      >
                        Choose the vehicle manually
                      </button>
                    </div>
                  )}
                </div>
              ) : null}
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              <SearchableSelect
                variant="charcoal"
                label="Make"
                value={make}
                options={makeOptions}
                placeholder="Select make"
                disabled={loading}
                onChange={(nextMake) => {
                  setMake(nextMake);
                  setModel("");
                  setRecordId("");
                  setWorkingKey("");
                  resetResult();
                }}
              />
              <SearchableSelect
                variant="charcoal"
                label="Model"
                value={model}
                options={modelOptions}
                placeholder="Select model"
                disabled={!make || loading}
                onChange={(nextModel) => {
                  setModel(nextModel);
                  setRecordId("");
                  setWorkingKey("");
                  resetResult();
                }}
              />
              <div className="sm:col-span-2">
                <SearchableSelect
                  variant="charcoal"
                  label="Year / generation"
                  value={recordId}
                  options={generationOptions}
                  placeholder="Select year / generation"
                  disabled={!model || loading}
                  onChange={(nextRecordId) => {
                    setRecordId(nextRecordId);
                    setWorkingKey("");
                    resetResult();
                  }}
                />
              </div>
            </div>
          )}

          {showWorkingKeyQuestion && (
            <fieldset disabled={loading}>
              <legend className="text-sm font-bold">Do you have a working key?</legend>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {(["yes", "no"] as const).map((answer) => (
                  <label key={answer} className="cursor-pointer">
                    <input
                      type="radio"
                      name="working-key"
                      value={answer}
                      checked={workingKey === answer}
                      onChange={() => {
                        setWorkingKey(answer);
                        resetResult();
                      }}
                      required
                      className="peer sr-only"
                    />
                    <span className="flex min-h-11 items-center justify-center rounded-xl border border-slate-600 px-3 py-2 text-sm font-bold hover:bg-slate-800 peer-checked:border-blue-400 peer-checked:bg-blue-950 peer-checked:text-blue-200 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-blue-400">
                      {answer === "yes" ? "Yes" : "No"}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          {showWorkingKeyQuestion && workingKey && (
            <LockoutLocationField
              theme="dark"
              value={locationInput}
              busy={loading}
              disabled={loading}
              confirmed={Boolean(place)}
              onChange={(value) => {
                setLocationInput(value);
                setPlace(null);
                resetResult();
              }}
              onSelect={selectLocation}
            />
          )}
          {!quoteResult && (
            <button
              type="submit"
              disabled={!canQuote || loading}
              className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 font-extrabold text-white hover:bg-blue-500 disabled:opacity-50"
            >
              {loading && <Loader2 size={17} aria-hidden="true" className="animate-spin" />}
              {loading && !place ? "Checking location…" : loading ? "Checking coverage…" : "Request quote"}
            </button>
          )}
        </form>
      )}
      {error && (
        <p className="mt-4 rounded-xl border border-amber-800 bg-amber-950 p-4 text-sm text-amber-200" role="alert">
          {error}
        </p>
      )}
      {quoteResult && (
        <div className="mt-4 space-y-4 rounded-xl border border-blue-800 bg-slate-950 p-4 text-slate-100">
          <div role="status" className="space-y-1">
            <p className="text-sm font-semibold">{vehicleLabel}</p>
            <p className="text-sm text-slate-300">{quoteResult.location}</p>
            <dl className="pt-2">
              <dt className="text-sm font-bold text-blue-300">{serviceLabel}</dt>
              <dd className={quotedPrice ? "text-3xl font-black text-blue-300" : "text-sm text-slate-300"}>
                {quotedPrice ?? "Contact us to confirm the price for your vehicle."}
              </dd>
            </dl>
          </div>
          <div className="space-y-2 border-t border-slate-700 pt-4" data-testid="quote-contact-actions">
            <ClosedQuoteNotice className="rounded-lg border border-red-500 bg-red-950/50 p-3 text-sm text-slate-100" />
            {callAvailable && quotedPrice && <p className="text-lg font-bold">Please call to confirm your booking</p>}
            {callAvailable && <p className="text-sm text-slate-300">Have your reference number and location ready when you call.</p>}
            <p className="text-center text-sm">Reference number <strong className="ml-1 text-lg">{quoteResult.reference}</strong></p>
            <CallLink
              href={"tel:" + siteContent.business.phoneE164}
              onClick={() => trackCallClick("vehicle-search-result")}
              className="flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[#1677FF] px-4 text-sm font-bold text-white hover:bg-[#0D63DA]"
            >
              <Phone size={17} aria-hidden="true" /> {quotedPrice ? "Call to confirm" : "Call for a quote"}
            </CallLink>
            {siteContent.business.whatsappEnabled && siteContent.business.whatsappNumber && (
              <a
                href={"https://wa.me/" + siteContent.business.whatsappNumber + "?text=" + encodeURIComponent(whatsappMessage)}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => trackWhatsAppClick("vehicle-search-result")}
                className="flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[#25D366] px-4 text-center text-sm font-bold text-slate-950 hover:bg-[#20BD5A]"
              >
                <MessageCircle size={17} aria-hidden="true" /> Message us on WhatsApp
              </a>
            )}
          </div>
        </div>
      )}
    </InstantQuoteCard>
  );
}
