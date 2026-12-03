"use client";

import { useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref } from "react";
import { CheckCircle2, Loader2, Search } from "lucide-react";
import AvailabilitySlotPicker, {
  type SharedAvailabilitySlot,
} from "@/components/booking/AvailabilitySlotPicker";
import SearchableSelect from "@/components/vehicle-search/SearchableSelect";
import { rememberBooking } from "@/lib/customer-bookings";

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
type PostcodeSuggestion = {
  postcode: string;
  locality: string;
  widerArea: string | null;
};
type AddressSuggestion = {
  placeId: string;
  description: string;
};
type Availability = {
  bookable?: boolean;
  slots?: SharedAvailabilitySlot[];
  unavailableSlots?: SharedAvailabilitySlot[];
  travelMinutes?: number;
  error?: string;
};

function normalise(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "");
}
function money(pence: number) {
  return `£${(pence / 100).toFixed(0)}`;
}
function mergeSlots(
  available: SharedAvailabilitySlot[] = [],
  unavailable: SharedAvailabilitySlot[] = [],
) {
  const map = new Map(unavailable.map((slot) => [slot.startsAt, slot]));
  for (const slot of available) map.set(slot.startsAt, slot);
  return [...map.values()].sort((a, b) => a.startsAt.localeCompare(b.startsAt));
}

export type LockoutQuoteLocation = { postcode: string; address: string };
export type VehicleLockoutQuoteHandle = { prefillLocation: (location: LockoutQuoteLocation) => void };

export default function VehicleLockoutQuote({ ref }: { ref?: Ref<VehicleLockoutQuoteHandle> }) {
  const [records, setRecords] = useState<Vehicle[]>([]);
  const [mode, setMode] = useState<"registration" | "manual">("registration");
  const [registration, setRegistration] = useState("");
  const [regLoading, setRegLoading] = useState(false);
  const [make, setMake] = useState("");
  const [model, setModel] = useState("");
  const [recordId, setRecordId] = useState("");
  const [vehicle, setVehicle] = useState<RegVehicle | null>(null);
  const [vehicleYear, setVehicleYear] = useState("");
  const [vehicleConfirmed, setVehicleConfirmed] = useState(false);
  const [postcode, setPostcode] = useState("");
  const [postcodeConfirmed, setPostcodeConfirmed] = useState("");
  const [vehicleLocation, setVehicleLocation] = useState("");
  const [locationPrefilled, setLocationPrefilled] = useState(false);
  const [suggestions, setSuggestions] = useState<PostcodeSuggestion[]>([]);
  const [addressSuggestions, setAddressSuggestions] = useState<AddressSuggestion[]>([]);
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const [postcodeLoading, setPostcodeLoading] = useState(false);
  const [addressSearchLoading, setAddressSearchLoading] = useState(false);
  const [addressSearchUnavailable, setAddressSearchUnavailable] = useState(false);
  const addressSessionToken = useRef("");
  const quoteSection = useRef<HTMLElement>(null);
  const locationRevision = useRef(0);
  const [slots, setSlots] = useState<SharedAvailabilitySlot[]>([]);
  const [slot, setSlot] = useState("");
  const [quoted, setQuoted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [confirmed, setConfirmed] = useState<{
    id: string;
    reference: string;
    label: string;
  } | null>(null);

  useEffect(() => {
    fetch("/api/key-search-options", { cache: "no-store" })
      .then((response) => response.json())
      .then((body: { records?: Vehicle[] }) => setRecords(body.records ?? []))
      .catch(() => setError("Vehicle choices are temporarily unavailable."));
  }, []);
  useEffect(() => {
    if (!suggestionsOpen) return;
    const query = postcode.trim().toUpperCase();
    if (!/^[A-Z]{1,2}\d[A-Z\d]?(?:\s?[A-Z\d]{0,3})?$/.test(query)) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setAddressSearchLoading(true);
      try {
        const response = await fetch(
          `/api/postcode-suggestions?query=${encodeURIComponent(query)}`,
          { cache: "no-store", signal: controller.signal },
        );
        const body = (await response.json()) as {
          suggestions?: PostcodeSuggestion[];
        };
        if (response.ok) setSuggestions(body.suggestions ?? []);
      } finally {
        if (!controller.signal.aborted) setPostcodeLoading(false);
      }
    }, 250);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [postcode, suggestionsOpen]);
  useEffect(() => {
    const query = postcode.trim();
    if (!suggestionsOpen || query.length < 3) {
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setPostcodeLoading(true);
      try {
        if (!addressSessionToken.current) {
          addressSessionToken.current = window.crypto.randomUUID();
        }
        const response = await fetch("/api/google-address", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "suggest",
            input: query,
            sessionToken: addressSessionToken.current,
          }),
          signal: controller.signal,
        });
        const body = (await response.json()) as {
          suggestions?: AddressSuggestion[];
          error?: string;
        };
        if (response.status === 503) {
          setAddressSearchUnavailable(true);
          setAddressSuggestions([]);
          return;
        }
        if (!response.ok) throw new Error(body.error ?? "Address search failed.");
        setAddressSearchUnavailable(false);
        setAddressSuggestions(body.suggestions ?? []);
      } catch (cause) {
        if (controller.signal.aborted) return;
        setError(cause instanceof Error ? cause.message : "Address search failed.");
      } finally {
        if (!controller.signal.aborted) setAddressSearchLoading(false);
      }
    }, 250);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [postcode, suggestionsOpen]);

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
  const selectedSlot = slots.find((item) => item.startsAt === slot);
  const vehicleReady =
    mode === "registration"
      ? Boolean(vehicle && vehicleYear && vehicleConfirmed)
      : Boolean(selectedRecord && vehicleYear);

  function resetQuote() {
    setQuoted(false);
    setSlots([]);
    setSlot("");
    setConfirmed(null);
    setError("");
  }

  useImperativeHandle(ref, () => ({
    prefillLocation(location) {
      if (!submitting && !confirmed) {
        locationRevision.current += 1;
        setPostcode(location.address);
        setPostcodeConfirmed(location.postcode);
        setVehicleLocation(location.address);
        setLocationPrefilled(true);
        setSuggestionsOpen(false);
        setSuggestions([]);
        setAddressSuggestions([]);
        setPostcodeLoading(false);
        setAddressSearchLoading(false);
        setLoading(false);
        resetQuote();
      }
      quoteSection.current?.focus({ preventScroll: true });
      quoteSection.current?.scrollIntoView({ block: "start" });
    },
  }));

  async function lookupRegistration() {
    const value = registration.toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (value.length < 2) {
      setError("Enter a valid registration number.");
      return;
    }
    setRegLoading(true);
    setError("");
    setVehicleConfirmed(false);
    resetQuote();
    try {
      const response = await fetch("/api/vehicle-registration", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ registration: value }),
      });
      const body = (await response.json()) as {
        vehicle?: RegVehicle;
        error?: string;
      };
      if (!response.ok || !body.vehicle)
        throw new Error(body.error ?? "We could not find that vehicle.");
      setVehicle(body.vehicle);
      setRegistration(body.vehicle.registration);
      setVehicleYear(body.vehicle.year ? String(body.vehicle.year) : "");
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Registration search failed.",
      );
    } finally {
      setRegLoading(false);
    }
  }
  async function selectPostcode(rawPostcode: string, addressLabel?: string) {
    const revision = ++locationRevision.current;
    setSuggestionsOpen(false);
    setSuggestions([]);
    setAddressSuggestions([]);
    setPostcodeLoading(true);
    setError("");
    resetQuote();
    try {
      const response = await fetch(
        `/api/postcode-check?postcode=${encodeURIComponent(rawPostcode)}`,
        { cache: "no-store" },
      );
      const body = (await response.json()) as {
        postcode?: string;
        withinServiceArea?: boolean;
        error?: string;
      };
      if (revision !== locationRevision.current) return;
      if (!response.ok || !body.postcode)
        throw new Error(body.error ?? "We could not check that postcode.");
      if (!body.withinServiceArea)
        throw new Error(
          "Sorry, online booking is available for locations up to 1 hour 5 minutes from our operating base.",
        );
      setPostcode(addressLabel ?? body.postcode);
      setPostcodeConfirmed(body.postcode);
      setVehicleLocation(addressLabel ?? body.postcode);
    } catch (cause) {
      if (revision !== locationRevision.current) return;
      setPostcodeConfirmed("");
      setVehicleLocation("");
      setError(
        cause instanceof Error ? cause.message : "Postcode check failed.",
      );
    } finally {
      if (revision === locationRevision.current) setPostcodeLoading(false);
    }
  }
  async function selectAddress(item: AddressSuggestion) {
    const revision = ++locationRevision.current;
    setSuggestionsOpen(false);
    setAddressSuggestions([]);
    setSuggestions([]);
    setPostcodeLoading(true);
    setError("");
    try {
      const response = await fetch("/api/google-address", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "details",
          placeId: item.placeId,
          sessionToken: addressSessionToken.current,
        }),
      });
      const body = (await response.json()) as {
        address?: string;
        postcode?: string;
        error?: string;
      };
      if (revision !== locationRevision.current) return;
      if (!response.ok || !body.address || !body.postcode) {
        throw new Error(body.error ?? "Choose an address that includes a UK postcode.");
      }
      addressSessionToken.current = "";
      await selectPostcode(body.postcode, body.address);
    } catch (cause) {
      if (revision !== locationRevision.current) return;
      setError(cause instanceof Error ? cause.message : "Address lookup failed.");
      setPostcodeLoading(false);
    }
  }
  async function requestAvailability() {
    const response = await fetch(
      `/api/booking-availability?recordId=vehicle-lockout&keyType=universal&postcode=${encodeURIComponent(postcodeConfirmed)}`,
      { cache: "no-store" },
    );
    const body = (await response.json()) as Availability;
    if (!response.ok || !body.bookable)
      throw new Error(
        body.error ?? "No lockout appointments are currently available.",
      );
    return body;
  }
  async function getQuote() {
    if (!vehicleReady || !postcodeConfirmed) {
      setError("Select the vehicle and confirm its postcode first.");
      return;
    }
    const revision = locationRevision.current;
    setLoading(true);
    setError("");
    try {
      const body = await requestAvailability();
      if (revision !== locationRevision.current) return;
      setSlots(mergeSlots(body.slots, body.unavailableSlots));
      setQuoted(true);
    } catch (cause) {
      if (revision !== locationRevision.current) return;
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to calculate your quote.",
      );
    } finally {
      if (revision === locationRevision.current) setLoading(false);
    }
  }

  async function book(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedSlot) return;
    setSubmitting(true);
    setError("");
    const form = new FormData(event.currentTarget);
    const chosenVehicle =
      mode === "manual" && selectedRecord
        ? {
            make: selectedRecord.make,
            model: selectedRecord.model,
            year: Number(vehicleYear),
            generation: selectedRecord.generation,
          }
        : {
            make: vehicle!.make,
            model: vehicle!.model,
            year: Number(vehicleYear),
            generation: "",
          };
    try {
      const response = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookingType: "lockout",
          startsAt: slot,
          vehicleMake: chosenVehicle.make,
          vehicleModel: chosenVehicle.model,
          vehicleYear: chosenVehicle.year,
          vehicleGeneration: chosenVehicle.generation,
          vehicleRegistration: registration,
          vehiclePostcode: postcodeConfirmed,
          vehicleLocation,
          customerName: form.get("customerName"),
          contactNumber: form.get("contactNumber"),
          email: form.get("email"),
          notes: form.get("notes"),
        }),
      });
      const body = (await response.json()) as {
        bookingId?: string;
        bookingReference?: string;
        appointmentAt?: string;
        code?: string;
        error?: string;
      };
      if (body.code === "SLOT_UNAVAILABLE") {
        const refreshed = await requestAvailability();
        setSlots(mergeSlots(refreshed.slots, refreshed.unavailableSlots));
        setSlot("");
        throw new Error(
          "That time was just booked or blocked. The available appointments have been refreshed.",
        );
      }
      if (!response.ok || !body.bookingId)
        throw new Error(body.error ?? "Unable to create the booking.");
      const reference =
        body.bookingReference ?? body.bookingId.slice(0, 8).toUpperCase();
      rememberBooking({ id: body.bookingId, reference });
      setConfirmed({
        id: body.bookingId,
        reference,
        label: selectedSlot.label,
      });
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to book the appointment.",
      );
    } finally {
      setSubmitting(false);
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
        {confirmed ? (
          <div className="mt-6 rounded-xl border border-emerald-200 bg-emerald-50 p-6 text-center">
            <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
            <h3 className="mt-3 text-xl font-extrabold">Booking confirmed</h3>
            <p className="mt-2">{confirmed.label}</p>
            <p className="mt-2 text-sm text-slate-600">
              Reference <strong>{confirmed.reference}</strong>. We’ll send your
              confirmation and updates by WhatsApp.
            </p>
            <a
              href={`/manage-booking?reference=${encodeURIComponent(confirmed.reference)}&bookingId=${encodeURIComponent(confirmed.id)}`}
              className="mt-4 inline-flex min-h-11 items-center rounded-lg bg-[#1677FF] px-5 font-bold text-white"
            >
              Manage booking
            </a>
          </div>
        ) : (
          <form onSubmit={book} className="mt-6 space-y-5">
            <div className="grid grid-cols-2 rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => {
                  setMode("registration");
                  setVehicle(null);
                  setVehicleConfirmed(false);
                  resetQuote();
                }}
                className={`rounded-lg px-3 py-2.5 text-sm font-bold ${mode === "registration" ? "bg-white shadow" : "text-slate-500"}`}
              >
                Use registration
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("manual");
                  setVehicle(null);
                  setVehicleConfirmed(false);
                  resetQuote();
                }}
                className={`rounded-lg px-3 py-2.5 text-sm font-bold ${mode === "manual" ? "bg-white shadow" : "text-slate-500"}`}
              >
                Select manually
              </button>
            </div>
            {mode === "registration" ? (
              <div>
                <label className="text-sm font-bold">
                  Vehicle registration <span className="text-red-600">*</span>
                  <div className="mt-2 flex gap-2">
                    <input
                      value={registration}
                      onChange={(event) => {
                        setRegistration(event.target.value.toUpperCase());
                        setVehicle(null);
                        setVehicleConfirmed(false);
                        resetQuote();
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
                      {regLoading ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Search className="h-4 w-4" />
                      )}
                      Find
                    </button>
                  </div>
                </label>
                {vehicle ? (
                  <div
                    className={`mt-3 rounded-xl border p-4 ${vehicleConfirmed ? "border-emerald-200 bg-emerald-50" : "border-blue-200 bg-blue-50"}`}
                  >
                    <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                      Vehicle found
                    </p>
                    <p className="mt-1 text-xl font-extrabold">
                      {vehicle.make} {vehicle.model}
                    </p>
                    <p className="mt-1 text-base font-bold text-slate-700">
                      {vehicle.year ?? "Year unavailable"}
                    </p>
                    {vehicleConfirmed ? (
                      <p className="mt-3 flex items-center gap-2 text-sm font-bold text-emerald-700">
                        <CheckCircle2 className="h-5 w-5" />
                        Vehicle confirmed
                      </p>
                    ) : vehicle.year ? (
                      <div className="mt-4">
                        <p className="text-sm font-bold">
                          Is this the correct vehicle?
                        </p>
                        <div className="mt-2 grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setVehicleConfirmed(true);
                              resetQuote();
                            }}
                            className="rounded-lg bg-[#1677FF] px-4 py-2.5 text-sm font-bold text-white"
                          >
                            Yes, correct
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setMode("manual");
                              setVehicle(null);
                              setVehicleConfirmed(false);
                              setVehicleYear("");
                              resetQuote();
                            }}
                            className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-700"
                          >
                            No
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setMode("manual");
                          setVehicle(null);
                          setVehicleYear("");
                          resetQuote();
                        }}
                        className="mt-4 w-full rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-700"
                      >
                        Enter vehicle manually
                      </button>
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
                    resetQuote();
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
                    resetQuote();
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
                      resetQuote();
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
                        resetQuote();
                      }}
                      className="mt-2 h-11 w-full rounded-xl border px-3 font-normal"
                    />
                  </label>
                ) : null}
              </div>
            )}
            {vehicleReady || locationPrefilled ? (
              <section className="rounded-xl border bg-slate-50 p-4">
                <label className="relative block text-sm font-bold">
                  Vehicle address <span className="text-red-600">*</span>
                  <input
                    value={postcode}
                    autoComplete="off"
                    onFocus={() => setSuggestionsOpen(true)}
                    onBlur={() =>
                      window.setTimeout(() => setSuggestionsOpen(false), 120)
                    }
                    onChange={(event) => {
                      locationRevision.current += 1;
                      setPostcodeLoading(false);
                      setAddressSearchLoading(false);
                      setLoading(false);
                      setPostcode(event.target.value);
                      setPostcodeConfirmed("");
                      setVehicleLocation("");
                      setAddressSuggestions([]);
                      setSuggestionsOpen(true);
                      resetQuote();
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "Escape") {
                        setSuggestionsOpen(false);
                        return;
                      }
                      if (event.key === "Enter" && addressSuggestions[0]) {
                        event.preventDefault();
                        void selectAddress(addressSuggestions[0]);
                        return;
                      }
                      if (event.key === "Enter" && suggestions[0]) {
                        event.preventDefault();
                        void selectPostcode(suggestions[0].postcode);
                      }
                    }}
                    className="mt-2 h-11 w-full rounded-xl border bg-white px-3 font-normal"
                    placeholder="Start typing a UK address"
                  />
                  {suggestionsOpen && (addressSuggestions.length > 0 || suggestions.length > 0) ? (
                    <div className="absolute z-20 mt-1 w-full rounded-xl border bg-white p-1 shadow-lg">
                      {addressSuggestions.map((item) => (
                        <button
                          key={item.placeId}
                          type="button"
                          onMouseDown={(event) => event.preventDefault()}
                          onClick={() => void selectAddress(item)}
                          className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-slate-50"
                        >
                          {item.description}
                        </button>
                      ))}
                      {suggestions.map((item) => (
                        <button
                          key={item.postcode}
                          type="button"
                          onMouseDown={(event) => event.preventDefault()}
                          onClick={() => void selectPostcode(item.postcode)}
                          className="block w-full rounded-lg px-3 py-2 text-left hover:bg-slate-50"
                        >
                          <strong>{item.postcode}</strong>
                          <span className="ml-2 text-xs text-slate-500">
                            {item.locality}
                          </span>
                        </button>
                      ))}
                    </div>
                  ) : null}
                </label>
                {addressSearchUnavailable ? (
                  <p className="mt-2 text-xs text-amber-700">
                    Google address search is not configured. You can still select a postcode.
                  </p>
                ) : null}
                {postcodeLoading || addressSearchLoading ? (
                  <p className="mt-2 flex items-center gap-2 text-xs text-slate-500">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Searching or checking location…
                  </p>
                ) : postcodeConfirmed ? (
                  <p className="mt-2 text-xs font-bold text-emerald-700">
                    Location confirmed
                  </p>
                ) : null}
              </section>
            ) : null}
            {!quoted ? (
              <button
                type="button"
                onClick={() => void getQuote()}
                disabled={loading || !vehicleReady || !postcodeConfirmed}
                className="flex min-h-12 w-full items-center justify-center rounded-xl bg-[#1677FF] px-4 font-extrabold text-white disabled:opacity-40"
              >
                {loading ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  "Get lockout price and times"
                )}
              </button>
            ) : (
              <>
                <div className="rounded-xl border border-blue-200 bg-blue-50 p-4">
                  <p className="text-xs font-bold uppercase text-blue-700">
                    Your lockout price
                  </p>
                  <p className="mt-1 text-3xl font-black text-[#1677FF]">
                    {selectedSlot?.pricePence
                      ? money(selectedSlot.pricePence)
                      : "Select a time"}
                  </p>
                </div>
                <AvailabilitySlotPicker
                  slots={slots}
                  value={slot}
                  onChange={setSlot}
                />
                {slot ? (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <RequiredInput name="customerName" label="Full name" />
                    <RequiredInput
                      name="contactNumber"
                      label="Contact number"
                    />
                    <label className="text-sm font-bold">
                      Email (optional)
                      <input
                        name="email"
                        type="email"
                        className="mt-2 h-11 w-full rounded-xl border px-3 font-normal"
                      />
                    </label>
                    <label className="sm:col-span-2 text-sm font-bold">
                      Anything else? (optional)
                      <textarea
                        name="notes"
                        rows={3}
                        className="mt-2 w-full rounded-xl border px-3 py-2 font-normal"
                      />
                    </label>
                  </div>
                ) : null}
                <button
                  disabled={submitting || !slot}
                  className="flex min-h-12 w-full items-center justify-center rounded-xl bg-[#1677FF] px-4 font-extrabold text-white disabled:opacity-40"
                >
                  {submitting ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : (
                    `Confirm booking${selectedSlot?.pricePence ? ` · ${money(selectedSlot.pricePence)}` : ""}`
                  )}
                </button>
              </>
            )}
            {error ? (
              <p className="rounded-lg bg-red-50 p-3 text-sm font-semibold text-red-700">
                {error}
              </p>
            ) : null}
          </form>
        )}
      </div>
    </section>
  );
}

function RequiredInput({ name, label }: { name: string; label: string }) {
  return (
    <label className="text-sm font-bold">
      {label} <span className="text-red-600">*</span>
      <input
        required
        name={name}
        className="mt-2 h-11 w-full rounded-xl border px-3 font-normal"
      />
    </label>
  );
}
