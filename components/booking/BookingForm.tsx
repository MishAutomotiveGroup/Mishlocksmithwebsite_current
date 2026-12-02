"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { CalendarDays, CheckCircle2, ImageIcon, Loader2, MapPin } from "lucide-react";
import AvailabilitySlotPicker, { type SharedAvailabilitySlot } from "@/components/booking/AvailabilitySlotPicker";
import { rememberBooking } from "@/lib/customer-bookings";

type Props = {
  option: { id: string; keyType: "universal" | "aftermarket" | "oem"; serviceType: "akl" | "add_key"; displayName: string; priceMinPence: number | null; priceMaxPence: number | null; priceStatus: "confirmed" | "estimated"; leadTime: string | null };
  vehicleLabel: string;
  registration: string;
  quoteReference: string;
  initiallyOpen?: boolean;
  hideTrigger?: boolean;
};

type AvailabilityResponse = {
  bookable?: boolean;
  slots?: SharedAvailabilitySlot[];
  unavailableSlots?: SharedAvailabilitySlot[];
  travelMinutes?: number;
  jobMinutes?: number;
  bufferMinutes?: number;
  error?: string;
};

function mergeAvailability(available: SharedAvailabilitySlot[] = [], unavailable: SharedAvailabilitySlot[] = []) {
  const byStart = new Map(unavailable.map((item) => [item.startsAt, item]));
  for (const item of available) byStart.set(item.startsAt, item);
  return [...byStart.values()].sort((left, right) => left.startsAt.localeCompare(right.startsAt));
}

export default function BookingForm({ option, vehicleLabel, registration, quoteReference, initiallyOpen = false, hideTrigger = false }: Props) {
  const [open, setOpen] = useState(initiallyOpen);
  const [slots, setSlots] = useState<SharedAvailabilitySlot[]>([]);
  const [slot, setSlot] = useState("");
  const [postcode, setPostcode] = useState("");
  const [postcodeCheck, setPostcodeCheck] = useState<{ postcode: string; locality: string; widerArea: string | null; travelMinutes: number; withinServiceArea: boolean } | null>(null);
  const [postcodeSuggestions, setPostcodeSuggestions] = useState<Array<{ postcode:string; locality:string; widerArea:string|null }>>([]);
  const [postcodeSuggestionsOpen, setPostcodeSuggestionsOpen] = useState(false);
  const [postcodeConfirmed, setPostcodeConfirmed] = useState("");
  const [postcodeChecking, setPostcodeChecking] = useState(false);
  const [locating, setLocating] = useState(false);
  const [postcodeError, setPostcodeError] = useState("");
  const [vehicleLocation, setVehicleLocation] = useState("");
  const [journey, setJourney] = useState<{ travelMinutes: number; jobMinutes: number; bufferMinutes: number } | null>(null);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [confirmedBooking, setConfirmedBooking] = useState<{ id: string; reference: string; appointmentLabel: string } | null>(null);
  const recordId = option.id.split(":")[0];
  const bookable = option.priceStatus === "confirmed" && option.priceMinPence !== null && option.priceMinPence === option.priceMaxPence && Boolean(option.leadTime);
  const price = useMemo(() => option.priceMinPence === null ? "" : `£${(option.priceMinPence / 100).toFixed(option.priceMinPence % 100 ? 2 : 0)}`, [option.priceMinPence]);
  const [vehicleMakeModel, ...vehicleDetailParts] = vehicleLabel.split("—").map((part) => part.trim());
  const vehicleYearAndGeneration = vehicleDetailParts.join(" — ");
  const photoSlot = option.keyType === "universal" ? "universal-key" : option.keyType === "aftermarket" ? "oem-key" : "oem-reference";
  const keyImageUrl = `/api/quote-key-photo/${encodeURIComponent(recordId)}/${photoSlot}`;

  useEffect(() => {
    if (!postcodeSuggestionsOpen) return;
    const query=postcode.trim().toUpperCase();
    if(postcodeConfirmed&&query.replace(/\s/g,"")===postcodeConfirmed.replace(/\s/g,"")) return;
    if(!/^[A-Z]{1,2}\d[A-Z\d]?(?:\s?[A-Z\d]{0,3})?$/.test(query)) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setPostcodeChecking(true);
      try {
        const response=await fetch(`/api/postcode-suggestions?query=${encodeURIComponent(query)}`,{cache:"no-store",signal:controller.signal});
        const body=await response.json() as {suggestions?:Array<{postcode:string;locality:string;widerArea:string|null}>;error?:string};
        if(!response.ok) throw new Error(body.error||"We could not load postcode suggestions.");
        setPostcodeSuggestions(body.suggestions??[]);
      } catch (cause) {
        if (!controller.signal.aborted) { setPostcodeSuggestions([]); setPostcodeError(cause instanceof Error ? cause.message : "We could not load postcode suggestions."); }
      } finally { if (!controller.signal.aborted) setPostcodeChecking(false); }
    }, 250);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [postcode,postcodeConfirmed,postcodeSuggestionsOpen]);

  useEffect(() => {
    if (confirmedBooking) window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }, [confirmedBooking]);

  async function selectPostcode(suggestion:{postcode:string;locality:string;widerArea:string|null}) {
    setPostcodeSuggestionsOpen(false); setPostcode(suggestion.postcode); setPostcodeSuggestions([]); setPostcodeChecking(true); setPostcodeError(""); setPostcodeCheck(null); setPostcodeConfirmed("");
    try {
      const response=await fetch(`/api/postcode-check?postcode=${encodeURIComponent(suggestion.postcode)}`,{cache:"no-store"});
      const body=await response.json() as {postcode?:string;locality?:string;widerArea?:string|null;travelMinutes?:number;withinServiceArea?:boolean;error?:string};
      if(!response.ok||!body.postcode||!body.locality||typeof body.travelMinutes!=="number") throw new Error(body.error||"We could not check that postcode.");
      const checked={postcode:body.postcode,locality:body.locality,widerArea:body.widerArea??null,travelMinutes:body.travelMinutes,withinServiceArea:Boolean(body.withinServiceArea)};
      setPostcodeCheck(checked);
      if(checked.withinServiceArea) setPostcodeConfirmed(checked.postcode);
      else setPostcodeError("Sorry, we don’t service your area yet. Online booking is currently available for locations up to 1 hour 5 minutes from Guildford.");
    } catch(cause) { setPostcodeError(cause instanceof Error?cause.message:"We could not check that postcode."); }
    finally { setPostcodeChecking(false); }
  }

  function useCurrentLocation() {
    setPostcodeError(""); setError("");
    if (!("geolocation" in navigator)) { setPostcodeError("Current location is not supported by this browser. Please enter the postcode instead."); return; }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(async (position) => {
      try {
        const response=await fetch(`/api/current-location?latitude=${encodeURIComponent(position.coords.latitude)}&longitude=${encodeURIComponent(position.coords.longitude)}`,{cache:"no-store"});
        const body=await response.json() as {postcode?:string;locality?:string;widerArea?:string|null;travelMinutes?:number;withinServiceArea?:boolean;error?:string};
        if(!response.ok||!body.postcode||!body.locality||typeof body.travelMinutes!=="number") throw new Error(body.error||"We could not find a postcode for your current location.");
        const checked={postcode:body.postcode,locality:body.locality,widerArea:body.widerArea??null,travelMinutes:body.travelMinutes,withinServiceArea:Boolean(body.withinServiceArea)};
        setPostcodeSuggestionsOpen(false); setPostcode(checked.postcode); setPostcodeCheck(checked); setPostcodeSuggestions([]); setSlots([]); setSlot(""); setJourney(null);
        if(checked.withinServiceArea) setPostcodeConfirmed(checked.postcode);
        else { setPostcodeConfirmed(""); setPostcodeError("Sorry, we don’t service your area yet. Online booking is currently available for locations up to 1 hour 5 minutes from Guildford."); }
      } catch(cause) { setPostcodeError(cause instanceof Error?cause.message:"We could not use your current location."); }
      finally { setLocating(false); }
    },(geolocationError)=>{ setLocating(false); setPostcodeError(geolocationError.code===1?"Location permission was not allowed. Please enter the postcode instead.":"We could not get your current location. Please enter the postcode instead."); },{enableHighAccuracy:true,timeout:10_000,maximumAge:60_000});
  }

  async function requestAppointments() {
    const response = await fetch(`/api/booking-availability?recordId=${encodeURIComponent(recordId)}&keyType=${encodeURIComponent(option.keyType)}&serviceType=${encodeURIComponent(option.serviceType)}&postcode=${encodeURIComponent(postcode)}`, { cache: "no-store" });
    const body = await response.json() as AvailabilityResponse;
    if (!response.ok) throw new Error(body.error || "Unable to load appointments.");
    if (!body.bookable) throw new Error("Online booking needs complete stock supplier shipping, an exact price and a job time before it can be offered.");
    return body;
  }

  function applyAvailability(body: AvailabilityResponse) {
    setSlots(mergeAvailability(body.slots, body.unavailableSlots));
    setJourney({ travelMinutes: body.travelMinutes ?? 0, jobMinutes: body.jobMinutes ?? 0, bufferMinutes: body.bufferMinutes ?? 15 });
  }

  async function findAppointments() {
    if (!postcodeConfirmed || !postcodeCheck?.withinServiceArea) { setError("Confirm the vehicle’s town or city first."); return; }
    setLoading(true); setError(""); setSlot(""); setJourney(null);
    try { applyAvailability(await requestAppointments()); }
    catch (cause) { setSlots([]); setError(cause instanceof Error ? cause.message : "Unable to load appointments."); }
    finally { setLoading(false); }
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSubmitting(true); setError("");
    const form = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/bookings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
        recordId, keyType: option.keyType, serviceType: option.serviceType, quoteReference, startsAt: slot,
        customerName: form.get("customerName"), contactNumber: form.get("contactNumber"), email: form.get("email"),
        vehicleRegistration: form.get("vehicleRegistration"), vehicleLocation: `${vehicleLocation}, ${postcodeCheck?.locality ?? ""}`.replace(/, $/, ""), vehiclePostcode: postcodeCheck?.postcode ?? postcode, notes: form.get("notes"),
      }) });
      const body = await response.json() as { bookingId?: string; bookingReference?: string; appointmentAt?: string; code?: string; error?: string };
      if (body.code === "SLOT_UNAVAILABLE") {
        setSlot("");
        setLoading(true);
        try { applyAvailability(await requestAppointments()); }
        catch { setSlots((current) => current.map((item) => item.startsAt === slot ? { ...item, available: false, unavailableReason: "Unavailable" } : item)); }
        finally { setLoading(false); }
        setError("That appointment was just booked or blocked. The available times have been refreshed—please choose another time.");
        return;
      }
      if (!response.ok) throw new Error(body.error || "Unable to reserve that appointment.");
      if (!body.bookingId) throw new Error("Your booking was created, but its confirmation could not be loaded.");
      const appointmentLabel = slots.find((item) => item.startsAt === (body.appointmentAt ?? slot))?.label
        ?? new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", dateStyle: "full", timeStyle: "short" }).format(new Date(body.appointmentAt ?? slot));
      const bookingReference = body.bookingReference ?? body.bookingId.slice(0, 8).toUpperCase();
      rememberBooking({ id: body.bookingId, reference: bookingReference });
      setConfirmedBooking({ id: body.bookingId, reference: bookingReference, appointmentLabel });
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to reserve that appointment."); }
    finally { setSubmitting(false); }
  }

  if (!bookable) return null;
  return (
    <div>
      {!hideTrigger ? <button type="button" onClick={() => { setError(""); setOpen((value) => !value); }} aria-expanded={open} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-[#1677FF] px-4 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-[#0D63DA]"><CalendarDays size={17} /> {open ? "Close booking form" : "Book now online"}</button> : null}
      {open ? <div className="mt-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <h3 className="text-lg font-extrabold">Your quote</h3>
        <div className="mt-3 grid grid-cols-[96px_minmax(0,1fr)] gap-3 overflow-hidden rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-[150px_minmax(0,1fr)] sm:gap-5 sm:p-4">
          <div className="flex min-h-28 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-white sm:min-h-36">
            <img
              src={keyImageUrl}
              alt={`${option.displayName} included in this quote`}
              className="h-full max-h-36 w-full object-contain p-2"
              onError={(event) => {
                event.currentTarget.hidden = true;
                event.currentTarget.nextElementSibling?.classList.remove("hidden");
                event.currentTarget.nextElementSibling?.classList.add("flex");
              }}
            />
            <span className="hidden flex-col items-center gap-2 px-2 text-center text-[11px] font-semibold text-slate-400"><ImageIcon size={22} />Key photo unavailable</span>
          </div>
          <dl className="grid min-w-0 content-start gap-2.5 text-sm sm:grid-cols-2 sm:gap-x-5 sm:gap-y-3">
            <div className="min-w-0"><dt className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Make &amp; model</dt><dd className="mt-0.5 break-words font-extrabold text-slate-950">{vehicleMakeModel}</dd></div>
            {vehicleYearAndGeneration ? <div className="min-w-0"><dt className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Year / generation</dt><dd className="mt-0.5 break-words font-bold text-slate-800">{vehicleYearAndGeneration}</dd></div> : null}
            <div className="min-w-0"><dt className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Key</dt><dd className="mt-0.5 break-words font-bold text-slate-800">{option.displayName}</dd></div>
            <div><dt className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Total price</dt><dd className="mt-0.5 text-xl font-black text-[#1677FF]">{price}</dd></div>
          </dl>
          <p className="col-span-2 border-t border-slate-200 pt-3 text-xs leading-5 text-slate-600">Price includes the key, cutting, programming and mobile service at your location. No payment is taken while the booking system is being tested.</p>
        </div>
        {confirmedBooking ? <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-center shadow-sm sm:p-7"><CheckCircle2 className="mx-auto h-11 w-11 text-emerald-600" /><p className="mt-3 text-xl font-extrabold text-slate-950">Booking confirmed</p><p className="mt-4 text-sm text-slate-600">Your appointment is booked for</p><p className="mt-1 text-xl font-extrabold text-[#1677FF]">{confirmedBooking.appointmentLabel}</p><p className="mx-auto mt-4 max-w-lg text-sm leading-6 text-slate-700">We’re going to send you a WhatsApp confirmation and keep you updated in case any further information is required.</p><p className="mt-3 text-xs font-semibold text-slate-500">Quote and booking reference <strong className="text-slate-800">{confirmedBooking.reference}</strong></p><Link href={`/manage-booking?reference=${encodeURIComponent(confirmedBooking.reference)}&bookingId=${encodeURIComponent(confirmedBooking.id)}`} className="mt-5 inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-[#1677FF] px-5 text-sm font-extrabold text-white shadow-sm transition hover:bg-[#0D63DA] sm:w-auto">Manage booking</Link></div> :
        <form onSubmit={submit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <BookingInput name="customerName" label="Full name" required />
            <BookingInput name="contactNumber" label="Contact number" required inputMode="tel" />
            <BookingInput name="email" label="Email (optional)" inputMode="email" />
            <BookingInput name="vehicleRegistration" label="Vehicle registration" required defaultValue={registration} />
          </div>
          <section className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <h4 className="flex items-center gap-2 text-sm font-extrabold text-slate-900"><MapPin className="h-4 w-4 text-[#1677FF]" /> Where is the vehicle?</h4>
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              <label className="relative block text-sm font-semibold text-slate-700"><span className="flex items-center justify-between gap-2"><span>Postcode<span aria-hidden="true" className="text-red-600"> *</span></span><button type="button" onClick={useCurrentLocation} disabled={locating} className="inline-flex items-center gap-1 text-xs font-bold text-[#1677FF] disabled:opacity-60"><MapPin className="h-3.5 w-3.5" />{locating ? "Finding you…" : "Use current location"}</button></span>
                <input name="vehiclePostcode" required autoComplete="off" value={postcode} onChange={(event) => { let next=event.target.value.toUpperCase(); const outward=postcodeSuggestions[0]?.postcode.split(" ")[0]; const compact=next.replace(/\s/g,""); if(outward&&!next.includes(" ")&&compact.startsWith(outward)&&compact.length>outward.length) next=`${outward} ${compact.slice(outward.length)}`; setPostcodeSuggestionsOpen(true); setPostcode(next); setPostcodeCheck(null); setPostcodeConfirmed(""); setPostcodeError(""); setSlots([]); setSlot(""); setJourney(null); }} onBlur={()=>setPostcodeSuggestionsOpen(false)} onKeyDown={(event)=>{if(event.key==="Escape"){setPostcodeSuggestionsOpen(false);return;}if(event.key==="Enter"&&postcodeSuggestionsOpen&&postcodeSuggestions[0]){event.preventDefault();void selectPostcode(postcodeSuggestions[0]);}}} placeholder="e.g. GU1 4AA" role="combobox" aria-autocomplete="list" aria-controls="postcode-suggestions" aria-expanded={postcodeSuggestionsOpen&&postcodeSuggestions.length>0} className="mt-2 h-11 w-full rounded-xl border border-slate-300 px-3 font-normal" />
                {postcodeSuggestionsOpen&&postcodeSuggestions.length>0 ? <div id="postcode-suggestions" role="listbox" className="absolute z-20 mt-1 max-h-[312px] w-full overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-lg">{postcodeSuggestions.map((suggestion,index)=><button key={suggestion.postcode} type="button" role="option" aria-selected={index===0} onMouseDown={(event)=>event.preventDefault()} onClick={()=>void selectPostcode(suggestion)} className="flex min-h-[50px] w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left font-normal hover:bg-slate-50 focus:bg-slate-50 focus:outline-none"><span><strong className="block text-sm text-slate-900">{suggestion.postcode}</strong><span className="block text-xs text-slate-600">{suggestion.locality}{suggestion.widerArea?`, ${suggestion.widerArea}`:""}</span></span>{index===0?<span className="shrink-0 text-[11px] font-bold text-slate-400">Press Enter</span>:null}</button>)}</div> : null}
              </label>
              <BookingInput name="vehicleLocation" label="House number and street or location name" required autoComplete="street-address" value={vehicleLocation} onChange={(event) => setVehicleLocation(event.target.value)} placeholder="e.g. 24 High Street or Tesco car park" />
            </div>
            {postcodeChecking ? <p className="mt-3 flex items-center gap-2 text-sm font-semibold text-slate-600"><Loader2 className="h-4 w-4 animate-spin" /> Checking postcode…</p> : null}
            {postcodeError ? <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm font-semibold text-red-700">{postcodeError}</p> : null}
            <p className="mt-3 text-xs leading-5 text-slate-500">For a house, enter the number and street. If the vehicle is elsewhere, enter the car park, business or nearest landmark.</p>
          </section>
          <button type="button" onClick={() => void findAppointments()} disabled={loading || !postcodeConfirmed || !postcodeCheck?.withinServiceArea || !vehicleLocation.trim()} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#171C22] px-4 text-sm font-bold text-white disabled:opacity-50">
            {loading ? <><Loader2 className="h-4 w-4 animate-spin" /> Calculating travel time…</> : "Find available appointment times"}
          </button>
          {journey ? <AvailabilitySlotPicker slots={slots} value={slot} onChange={(value) => { setSlot(value); const selected=slots.find(item=>item.startsAt===value); if(selected?.travelMinutes!==undefined)setJourney(current=>current?{...current,travelMinutes:selected.travelMinutes!}:current); }} /> : null}
          <label className="block text-sm font-semibold text-slate-700">Anything else we should know? (optional)<textarea name="notes" rows={3} placeholder="For example: where the car is parked, access instructions, floor number or a contact preference" className="mt-2 w-full rounded-xl border border-slate-300 px-3 py-2 font-normal" /></label>
          {error ? <p className="rounded-lg bg-red-50 p-3 text-sm font-medium text-red-700">{error}</p> : null}
          <button disabled={submitting || loading || !slot || !vehicleLocation.trim()} className="flex min-h-12 w-full items-center justify-center rounded-xl bg-[#1677FF] px-4 font-bold text-white disabled:opacity-50">{submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Confirm booking"}</button>
        </form>}
      </div> : null}
    </div>
  );
}

function BookingInput({ label, ...props }: React.InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return <label className="block text-sm font-semibold text-slate-700">{label}{props.required ? <span aria-hidden="true" className="text-red-600"> *</span> : null}<input {...props} className="mt-2 h-11 w-full rounded-xl border border-slate-300 px-3 font-normal" /></label>;
}
