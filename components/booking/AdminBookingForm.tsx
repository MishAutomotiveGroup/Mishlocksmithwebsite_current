"use client";

import { useState } from "react";
import Link from "next/link";
import AvailabilitySlotPicker, { type SharedAvailabilitySlot } from "@/components/booking/AvailabilitySlotPicker";

export type AdminBookableRecord = { id: string; label: string };

function RequiredLabel({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block text-xs font-bold text-slate-700">{label}<span aria-hidden="true" className="text-red-600"> *</span>{children}</label>;
}

export default function AdminBookingForm({ records, initialRecordId = "", initialRegistration = "", initialServiceType = "add_key", initialOpen = false, onBooked }: { records: AdminBookableRecord[]; initialRecordId?: string; initialRegistration?: string; initialServiceType?: "akl" | "add_key"; initialOpen?: boolean; onBooked?: () => void | Promise<void> }) {
  const [open, setOpen] = useState(initialOpen);
  const [recordId, setRecordId] = useState(initialRecordId);
  const [keyType, setKeyType] = useState("universal");
  const [serviceType, setServiceType] = useState<"akl" | "add_key">(initialServiceType);
  const [postcode, setPostcode] = useState("");
  const [slots, setSlots] = useState<SharedAvailabilitySlot[]>([]);
  const [slot, setSlot] = useState("");
  const [force, setForce] = useState(false);
  const [forcedTime, setForcedTime] = useState("");
  const [assessment, setAssessment] = useState<{ valid: boolean; reasons: string[] } | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function availability(candidateStartsAt?: string) {
    setError("");
    const params = new URLSearchParams({ recordId, keyType, postcode, serviceType });
    if (candidateStartsAt) params.set("candidateStartsAt", candidateStartsAt);
    const response = await fetch(`/api/booking-availability?${params}`, { cache: "no-store" });
    const body = await response.json() as { bookable?: boolean; slots?: SharedAvailabilitySlot[]; unavailableSlots?: SharedAvailabilitySlot[]; candidateAssessment?: { valid: boolean; reasons: string[] }; error?: string };
    if (!response.ok) throw new Error(body.error ?? "Unable to find times.");
    if (!body.bookable) throw new Error("This key option needs complete stock, supplier, price and job-duration details before it can be booked.");
    return body;
  }

  async function findSlots() {
    try {
      const body = await availability(); setSlots([...(body.slots ?? []), ...(body.unavailableSlots ?? [])].sort((left, right) => left.startsAt.localeCompare(right.startsAt))); setSlot(""); setForce(false); setAssessment(null);
    } catch (cause) { setSlots([]); setError(cause instanceof Error ? cause.message : "Unable to find times."); }
  }

  async function checkForcedTime() {
    try {
      const iso = new Date(forcedTime).toISOString();
      const body = await availability(iso); setAssessment(body.candidateAssessment ?? null); setSlot(iso);
    } catch (cause) { setAssessment(null); setError(cause instanceof Error ? cause.message : "Unable to assess that time."); }
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setError("");
    const form = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/admin/bookings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
        action: "manual_booking", recordId, keyType, serviceType, vehiclePostcode: postcode, startsAt: slot,
        force, overrideReason: form.get("overrideReason"), customerName: form.get("customerName"),
        contactNumber: form.get("contactNumber"), vehicleRegistration: form.get("vehicleRegistration"),
        vehicleLocation: form.get("vehicleLocation"), notes: form.get("notes"),
      }) });
      const body = await response.json() as { error?: string };
      if (!response.ok) throw new Error(body.error ?? "Unable to create booking.");
      setOpen(false); setSlots([]); setSlot(""); setAssessment(null); setForcedTime("");
      await onBooked?.();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to create booking."); }
    finally { setSaving(false); }
  }

  if (!open) return <button type="button" onClick={() => setOpen(true)} className="w-full rounded-2xl bg-[#1677FF] px-5 py-4 font-extrabold text-white">Book appointment</button>;
  const readyForDetails = Boolean(slot && (!force || assessment));
  return <section className="rounded-2xl border border-blue-200 bg-white p-5 shadow-sm">
    <h2 className="font-extrabold">Book appointment</h2><p className="mt-1 text-xs text-slate-500">Uses the same live 15-minute availability list customers see.</p>
    <form className="mt-4 space-y-3" onSubmit={submit}>
      <RequiredLabel label="Key record"><select required value={recordId} onChange={(event) => { setRecordId(event.target.value); setSlots([]); setSlot(""); }} className="mt-1 h-11 w-full rounded-xl border px-3 font-normal"><option value="">Select an existing key record</option>{records.map((record) => <option key={record.id} value={record.id}>{record.label}</option>)}</select></RequiredLabel>
      <RequiredLabel label="Service type"><select value={serviceType} onChange={(event) => { setServiceType(event.target.value as "akl" | "add_key"); setSlots([]); setSlot(""); }} className="mt-1 h-11 w-full rounded-xl border px-3 font-normal"><option value="add_key">Spare / add key</option><option value="akl">All keys lost</option></select></RequiredLabel>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2"><RequiredLabel label="Key type"><select value={keyType} onChange={(event) => { setKeyType(event.target.value); setSlots([]); setSlot(""); }} className="mt-1 h-11 w-full min-w-0 rounded-xl border px-3 font-normal"><option value="universal">Universal</option><option value="aftermarket">Aftermarket</option><option value="oem">Genuine OEM</option></select></RequiredLabel><RequiredLabel label="Vehicle postcode"><input required value={postcode} onChange={(event) => { setPostcode(event.target.value); setSlots([]); setSlot(""); setAssessment(null); }} className="mt-1 h-11 w-full min-w-0 rounded-xl border px-3 font-normal" /></RequiredLabel></div>
      {!force ? <><button type="button" onClick={() => void findSlots()} disabled={!recordId || !postcode} className="h-11 w-full rounded-xl border font-bold">Find available times</button>{slots.length ? <AvailabilitySlotPicker slots={slots} value={slot} onChange={setSlot} /> : null}<button type="button" onClick={() => { setForce(true); setSlots([]); setSlot(""); }} className="w-full rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-bold text-amber-900">Force a different time</button></> : <section className="rounded-xl border border-amber-300 bg-amber-50 p-4"><p className="text-sm font-extrabold text-amber-950">Manual override</p><p className="mt-1 text-xs leading-5 text-amber-900">The system will explain why the time is normally invalid before it can be forced.</p><div className="mt-3 grid items-end gap-2 sm:grid-cols-[1fr_auto]"><RequiredLabel label="Appointment date and time"><input type="datetime-local" value={forcedTime} onChange={(event) => { setForcedTime(event.target.value); setAssessment(null); setSlot(""); }} className="mt-1 h-11 w-full min-w-0 rounded-xl border border-amber-300 bg-white px-3 font-normal"/></RequiredLabel><button type="button" onClick={() => void checkForcedTime()} disabled={!recordId || !postcode || !forcedTime} className="h-11 rounded-xl bg-amber-900 px-4 font-bold text-white">Check time</button></div>{assessment ? <div className={`mt-3 rounded-lg p-3 text-sm ${assessment.valid ? "bg-emerald-50 text-emerald-800" : "bg-white text-amber-950"}`}><p className="font-bold">{assessment.valid ? "This time is normally available." : "This time is normally invalid because:"}</p>{assessment.reasons.length ? <ul className="mt-2 list-disc space-y-1 pl-5">{assessment.reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul> : null}</div> : null}<button type="button" onClick={() => { setForce(false); setAssessment(null); setSlot(""); }} className="mt-3 text-sm font-bold text-amber-900">Use normal availability</button></section>}
      {error ? <p className="rounded-lg bg-red-50 p-3 text-xs font-semibold text-red-700">{error}</p> : null}
      {readyForDetails ? <><RequiredLabel label="Customer name"><input required name="customerName" className="mt-1 h-11 w-full rounded-xl border px-3 font-normal"/></RequiredLabel><RequiredLabel label="Contact number"><input required name="contactNumber" className="mt-1 h-11 w-full rounded-xl border px-3 font-normal"/></RequiredLabel><RequiredLabel label="Registration"><input required name="vehicleRegistration" defaultValue={initialRegistration} className="mt-1 h-11 w-full rounded-xl border px-3 font-normal"/></RequiredLabel><RequiredLabel label="Full vehicle location"><input required name="vehicleLocation" className="mt-1 h-11 w-full rounded-xl border px-3 font-normal"/></RequiredLabel><textarea name="notes" placeholder="Notes (optional)" className="w-full rounded-xl border p-3"/>{force && assessment && !assessment.valid ? <label className="block text-sm font-bold text-amber-950">Why are you overriding availability?<span aria-hidden="true" className="text-red-600"> *</span><textarea required name="overrideReason" className="mt-2 w-full rounded-xl border border-amber-300 p-3" placeholder="For example: customer agreed an exceptional arrangement"/></label> : null}<button disabled={saving} className="h-11 w-full rounded-xl bg-[#1677FF] font-bold text-white">{force && assessment && !assessment.valid ? "Force booking and reserve stock" : "Create booking and reserve stock"}</button></> : null}
      <button type="button" onClick={() => setOpen(false)} className="w-full text-sm font-bold text-slate-500">Cancel</button><Link href="/key-database" className="block text-center text-sm font-bold text-[#1677FF]">Key missing? Create its key record first</Link>
    </form>
  </section>;
}
