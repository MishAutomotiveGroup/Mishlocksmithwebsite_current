"use client";
import { useEffect, useMemo, useState } from "react";
import { Check, Clock3, Loader2, MapPin, MessageCircle, Phone, Search } from "lucide-react";
import { siteContent } from "@/content/siteContent";
import { trackCallClick, trackWhatsAppClick } from "@/lib/analytics";
import { InstantQuoteCard, VehicleEntryToggle } from "@/components/booking/InstantQuoteForm";
import SearchableSelect from "@/components/vehicle-search/SearchableSelect";
import ClosedQuoteNotice from "@/components/contact/ClosedQuoteNotice";
import EmailEnquiryForm from "@/components/contact/EmailEnquiryForm";
import { useCallAvailability } from "@/components/contact/CallAvailability";
type VehicleRecordOption = {
  id: string;
  make: string;
  model: string;
  yearFrom: number;
  yearTo: number | null;
  generation: string;
};
type QuoteOption = {
  id: string;
  keyType: "universal" | "aftermarket" | "oem" | "estimated_range";
  priceStatus: "confirmed" | "estimated";
  displayName: string;
  priceMinPence: number | null;
  priceMaxPence: number | null;
  jobMinutesMin: number | null;
  jobMinutesMax: number | null;
  stockStatus: "in_stock" | "order_required" | "check_availability";
  leadTime: string | null;
  onlineBookingReady: boolean;
  imagePath: string | null;
};
type OemKeyChoice = {
  id: string;
  displayName: string;
  imagePath: string | null;
  options: QuoteOption[];
};
type QuoteResult = {
  status: "matched" | "estimated" | "manual_check" | "not_supported" | "not_found";
  quoteReference: string | null;
  serviceType: "spare_key" | "all_keys_lost";
  vehicle: {
    make: string;
    model: string;
    yearFrom: number;
    yearTo: number | null;
    generation: string;
    workingKeyRequired: boolean | null;
  };
  options: QuoteOption[];
  keyChoices: OemKeyChoice[];
  fallbackOption: QuoteOption | null;
};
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
function formatPrice(minPence: number | null, maxPence: number | null) {
  if (minPence === null && maxPence === null) return "Price confirmed before booking";
  const min = minPence === null ? maxPence : minPence;
  const max = maxPence === null ? minPence : maxPence;
  if (min === null || max === null) return "Price confirmed before booking";
  if (min === max) return `£${(min / 100).toFixed(min % 100 === 0 ? 0 : 2)}`;
  return `£${(min / 100).toFixed(min % 100 === 0 ? 0 : 2)}–£${(max / 100).toFixed(max % 100 === 0 ? 0 : 2)}`;
}
function formatStock(option: QuoteOption) {
  const leadTime =
    option.leadTime?.toLowerCase() === "same day booking available"
      ? "Same Day"
      : option.leadTime === "Next Business Day (before 3:30pm)" ||
          option.leadTime === "Next Business Day. Book Before 3pm. Excludes Bookings for Sunday."
        ? "Next Business Day. Book before 3pm"
        : option.leadTime === "Next Business Day (before 11am)"
          ? "Next Business Day. Book before 11am"
          : option.leadTime;
  if (leadTime) return `Earliest booking: ${leadTime}`;
  if (option.stockStatus === "in_stock") return "Normally in stock";
  if (option.stockStatus === "order_required") return "Stock order required";
  return "Availability checked before booking";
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
  const [selectedKeyChoiceId, setSelectedKeyChoiceId] = useState<string | null>(null);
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
  const selectedKeyChoice = quoteResult?.keyChoices.find((choice) => choice.id === selectedKeyChoiceId) ?? null;
  const customerNeedsManualKeyCheck = selectedKeyChoiceId === "none";
  const activeOptions = customerNeedsManualKeyCheck
    ? quoteResult?.fallbackOption
      ? [quoteResult.fallbackOption]
      : []
    : (selectedKeyChoice?.options ?? quoteResult?.options ?? []);
  const hasPricedOptions = Boolean(
    quoteResult && (quoteResult.status === "matched" || quoteResult.status === "estimated") && activeOptions.length > 0,
  );
  const showWorkingKeyQuestion = Boolean(selectedRecord) && (searchMode === "manual" || registrationConfirmed === true);
  const whatsappMessage = quoteResult?.quoteReference
    ? `Hi, I'd like to book my car key quote. Reference: ${quoteResult.quoteReference}`
    : "Hi, I'd like to book a car key appointment.";
  const whatsappUrl = `https://wa.me/${siteContent.business.whatsappNumber}?text=${encodeURIComponent(whatsappMessage)}`;
  function resetResult() {
    setQuoteResult(null);
    setSelectedKeyChoiceId(null);
    setError("");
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
  async function checkKeyOptions() {
    if (!showWorkingKeyQuestion || !workingKey || loading) return;
    setLoading(true);
    resetResult();
    try {
      const response = await fetch("/api/vehicle-quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ recordId, hasWorkingKey: workingKey === "yes" }),
      });
      const result = (await response.json()) as QuoteResult & {
        error?: string;
      };
      if (!response.ok) throw new Error(result.error || "Quote lookup failed");
      setQuoteResult(result);
      setSelectedKeyChoiceId(null);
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
      headingId="spare-key-quote-heading"
      description="Find your vehicle and tell us whether you have a working key to see your options."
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
            void checkKeyOptions();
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
          {!quoteResult && (
            <button
              type="submit"
              disabled={!showWorkingKeyQuestion || !workingKey || loading}
              className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 font-extrabold text-white hover:bg-blue-500 disabled:opacity-50"
            >
              {loading && <Loader2 size={17} aria-hidden="true" className="animate-spin" />}
              {loading ? "Finding available keys…" : "Calculate quote"}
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
        <div className="mt-4 rounded-lg border border-blue-800 bg-slate-950 p-4 text-slate-100" role="status">
          <p className="text-xs font-bold uppercase tracking-wider text-blue-300">
            {quoteResult.status === "matched" && selectedKeyChoiceId === null
              ? "OEM key check"
              : quoteResult.status === "estimated" || customerNeedsManualKeyCheck
                ? "Vehicle estimate"
                : hasPricedOptions
                  ? "Key options found"
                  : "Vehicle found"}{" "}
          </p>{" "}
          <p className="mt-1 font-bold">
            {quoteResult.vehicle.make} {quoteResult.vehicle.model} — {generationLabel(quoteResult.vehicle)}{" "}
          </p>{" "}
          {quoteResult.status === "matched" && selectedKeyChoiceId !== null ? (
            <button
              type="button"
              onClick={() => {
                setSelectedKeyChoiceId(null);
              }}
              className="mt-2 text-xs font-bold text-blue-300 hover:underline"
            >
              ← Choose a different OEM key{" "}
            </button>
          ) : null}{" "}
          {quoteResult.status === "matched" && selectedKeyChoiceId === null ? (
            <div className="mt-4 space-y-3">
              <p className="text-base font-extrabold text-slate-100">Choose the closest visual match to your key.</p>{" "}
              <div className="grid gap-3 sm:grid-cols-2">
                {quoteResult.keyChoices.map((choice) => (
                  <button
                    key={choice.id}
                    type="button"
                    onClick={() => {
                      setSelectedKeyChoiceId(choice.id);
                    }}
                    className="overflow-hidden rounded-lg border border-slate-700 bg-slate-900 text-left transition hover:border-[#1677FF] hover:ring-2 hover:ring-[#1677FF]/20"
                  >
                    {choice.imagePath ? (
                      <img
                        src={choice.imagePath}
                        alt={choice.displayName}
                        className="h-40 w-full bg-white object-contain p-3"
                        loading="lazy"
                      />
                    ) : (
                      <div className="flex h-32 items-center justify-center bg-slate-800 px-4 text-center text-xs font-medium text-slate-400">
                        OEM key photograph being added
                      </div>
                    )}{" "}
                    <div className="flex items-center justify-between gap-3 bg-slate-800 p-3">
                      <span className="text-sm font-bold text-slate-100">{choice.displayName}</span>{" "}
                      <span className="text-xs font-bold text-blue-300">This one</span>{" "}
                    </div>{" "}
                  </button>
                ))}{" "}
              </div>{" "}
              <button
                type="button"
                onClick={() => {
                  setSelectedKeyChoiceId("none");
                }}
                className="w-full rounded-lg border border-slate-600 bg-slate-800 px-4 py-3 text-sm font-bold text-slate-100 transition hover:border-[#1677FF] hover:bg-blue-950"
              >
                My key doesn’t look like any of these / unsure{" "}
              </button>{" "}
            </div>
          ) : hasPricedOptions && (quoteResult.status === "estimated" || customerNeedsManualKeyCheck) ? (
            <div className="mt-4 rounded-xl border border-blue-800 bg-slate-900 p-4 text-center shadow-sm">
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-300">Estimated price</p>{" "}
              <p className="mt-1 text-3xl font-black tracking-tight text-slate-100">
                {formatPrice(activeOptions[0].priceMinPence, activeOptions[0].priceMaxPence)}{" "}
              </p>{" "}
              <p className="mt-4 text-base font-extrabold text-slate-100">Quick key check needed</p>{" "}
              <p className="mx-auto mt-1 max-w-sm text-sm leading-6 text-slate-300">
                {customerNeedsManualKeyCheck
                  ? "Your key did not match the pictured options. Message us on WhatsApp or send an email enquiry and we’ll confirm the correct key type."
                  : "Message us on WhatsApp or send an email enquiry so we can confirm the key type required."}{" "}
              </p>{" "}
            </div>
          ) : hasPricedOptions ? (
            <div className="mt-3 space-y-3">
              <p className="text-xs font-semibold text-slate-300">
                {activeOptions.length > 1
                  ? "Choose a key and book it directly below."
                  : "This is the matching key option for your vehicle."}{" "}
              </p>{" "}
              {activeOptions.map((option) => {
                const bookableOnline =
                  option.priceStatus === "confirmed" &&
                  option.priceMinPence !== null &&
                  option.priceMinPence === option.priceMaxPence &&
                  Boolean(option.leadTime) &&
                  option.onlineBookingReady &&
                  Boolean(option.jobMinutesMax);
                const bookingUrl = `/book-online?${new URLSearchParams({ recordId: option.id.split(":")[0], keyType: option.keyType, serviceType: quoteResult.serviceType === "all_keys_lost" ? "akl" : "add_key", keyName: option.displayName, pricePence: String(option.priceMinPence ?? ""), vehicle: `${quoteResult.vehicle.make} ${quoteResult.vehicle.model} — ${generationLabel(quoteResult.vehicle)}`, registration, reference: quoteResult.quoteReference ?? "" }).toString()}`;
                return (
                  <article
                    key={option.id}
                    className="w-full overflow-hidden rounded-xl border border-slate-700 bg-slate-900 shadow-sm"
                  >
                    {option.imagePath ? (
                      <img
                        src={option.imagePath}
                        alt={`${option.displayName} car key`}
                        className="h-40 w-full bg-white object-contain p-3"
                        loading="lazy"
                      />
                    ) : option.priceStatus === "confirmed" ? (
                      <div className="flex h-28 items-center justify-center bg-slate-800 px-4 text-center text-xs font-medium text-slate-400">
                        Key photograph being added
                      </div>
                    ) : null}{" "}
                    <div className="bg-slate-800 p-4">
                      <div className="flex items-center justify-between gap-3">
                        <h3 className="whitespace-nowrap font-bold text-slate-100">
                          {option.keyType === "aftermarket"
                            ? "Aftermarket key"
                            : option.keyType === "oem"
                              ? "Genuine OEM key"
                              : "Universal key"}{" "}
                        </h3>{" "}
                      </div>{" "}
                      <div className="mt-3 flex items-center justify-between gap-3">
                        <p className="shrink-0 text-xl font-bold text-slate-100">
                          {formatPrice(option.priceMinPence, option.priceMaxPence)}
                        </p>{" "}
                        <p className="max-w-[12rem] text-right text-[10px] font-semibold leading-4 text-slate-300">
                          (price includes cutting and programming at your location){" "}
                        </p>{" "}
                      </div>{" "}
                      <div className="mt-3 grid gap-2 text-xs text-slate-300">
                        <span className="flex items-center gap-2">
                          <Clock3 size={14} className="text-blue-300" /> {formatStock(option)}
                        </span>{" "}
                        <span className="flex items-center gap-2">
                          <MapPin size={14} className="text-blue-300" /> All inclusive price - mobile service
                        </span>{" "}
                      </div>{" "}
                    </div>{" "}
                    <div className="space-y-2 p-3 sm:p-4">
                      {bookableOnline ? (
                        <a
                          href={bookingUrl}
                          className="flex min-h-12 w-full items-center justify-center rounded-lg bg-[#1677FF] px-4 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-[#0D63DA]"
                        >
                          Book now{" "}
                        </a>
                      ) : (
                        <p className="py-2 text-center text-sm font-semibold text-slate-100">
                          Contact us below to check availability
                        </p>
                      )}{" "}
                    </div>{" "}
                  </article>
                );
              })}{" "}
            </div>
          ) : quoteResult.status === "not_supported" ? (
            <div className="mt-4 rounded-xl border border-slate-700 bg-slate-900 p-4 text-center">
              <p className="text-base font-extrabold text-slate-100">
                We don’t currently cover this particular vehicle
              </p>{" "}
              <p className="mx-auto mt-1 max-w-sm text-sm leading-6 text-slate-300">
                The required key, programming equipment or PIN-code route is not fully available. Message us with
                reference <strong className="text-slate-100">{quoteResult.quoteReference}</strong> if you would like us
                to check it manually.{" "}
              </p>{" "}
            </div>
          ) : (
            <div className="mt-4 rounded-xl border border-blue-800 bg-slate-900 p-4 text-center">
              <p className="text-base font-extrabold text-slate-100">Quick key check needed</p>{" "}
              <p className="mx-auto mt-1 max-w-sm text-sm leading-6 text-slate-300">
                Send us reference <strong className="text-slate-100">{quoteResult.quoteReference}</strong> and we’ll
                confirm the available key and price.{" "}
              </p>{" "}
            </div>
          )}{" "}
          {hasPricedOptions && quoteResult.quoteReference ? (
            <p className="mt-3 text-center text-sm font-semibold text-slate-300">
              Quote reference{" "}
              <strong className="ml-1 text-lg font-extrabold text-slate-100">{quoteResult.quoteReference}</strong>{" "}
            </p>
          ) : null}{" "}
        </div>
      )}{" "}
      {quoteResult ? (
        <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2" data-testid="quote-contact-actions">
          <ClosedQuoteNotice className="rounded-md border border-blue-800 bg-blue-950 p-3 text-sm text-blue-200 sm:col-span-2" />{" "}
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => trackWhatsAppClick("vehicle-search-result")}
            className="flex min-h-11 items-center justify-center gap-2 rounded-md bg-[#25D366] px-3 py-2.5 text-sm font-extrabold text-slate-950 hover:bg-[#20BD5A]"
          >
            <MessageCircle size={16} /> WhatsApp us
            {quoteResult.quoteReference ? ` · Ref ${quoteResult.quoteReference}` : ""}{" "}
          </a>{" "}
          <EmailEnquiryForm quoteReference={quoteResult.quoteReference} sourcePage="vehicle-search" />{" "}
          {callAvailable ? (
            <a
              href={`tel:${siteContent.business.phoneE164}`}
              onClick={() => trackCallClick("vehicle-search-result")}
              className="flex min-h-11 items-center justify-center gap-2 rounded-md border border-slate-600 bg-slate-800 px-3 py-2.5 text-sm font-bold text-slate-100 hover:bg-slate-800 sm:col-span-2"
            >
              <Phone size={16} /> Call us
              {quoteResult.quoteReference ? ` · Ref ${quoteResult.quoteReference}` : ""}{" "}
            </a>
          ) : null}{" "}
        </div>
      ) : null}{" "}
    </InstantQuoteCard>
  );
}
