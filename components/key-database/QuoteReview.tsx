"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import Link from "next/link";
import AdminHeader from "@/components/key-database/AdminHeader";
import KeyProfileSummaryCard from "@/components/key-database/KeyProfileSummaryCard";
import AdminBookingForm from "@/components/booking/AdminBookingForm";
import type { KeyProfileOptionView } from "@/lib/key-records";

type RecordMatch = { id: string; generation: string; yearFrom: number; yearTo: number | null; profileName: string; oemKeyPhotoUrl: string | null; quoteOptions: KeyProfileOptionView[] };
type Detail = { quote: { reference: string; createdAt: string; make: string; model: string; year: number; hasWorkingKey: boolean }; records: RecordMatch[] };

function slug(value: string) { return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""); }

export default function QuoteReview({ adminName, quoteId }: { adminName: string; quoteId: string }) {
  const [detail, setDetail] = useState<Detail | null>(null);
  const [error, setError] = useState("");
  const [vehicleConfirmed, setVehicleConfirmed] = useState(false);
  const [correcting, setCorrecting] = useState(false);
  const [keyConfirmed, setKeyConfirmed] = useState(false);
  const load = useCallback(async () => { const response = await fetch(`/api/admin/quote-searches/${encodeURIComponent(quoteId)}`, { cache: "no-store" }); if (response.status === 401) { window.location.assign("/admin-login"); return; } const body = await response.json() as Detail & { error?: string }; if (!response.ok) throw new Error(body.error ?? "Unable to load quote."); setDetail(body); }, [quoteId]);
  useEffect(() => { const timer = window.setTimeout(() => void load().catch((reason) => setError(reason instanceof Error ? reason.message : "Unable to load quote.")), 0); return () => window.clearTimeout(timer); }, [load]);
  async function update(payload: object) { setError(""); const response = await fetch(`/api/admin/quote-searches/${encodeURIComponent(quoteId)}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) }); const body = await response.json() as Detail & { error?: string }; if (!response.ok) { setError(body.error ?? "Unable to update quote."); return false; } setDetail(body); return true; }

  return <main className="admin-shell"><AdminHeader adminName={adminName} sectionTitle="Quote review" /><section className="mx-auto max-w-4xl px-4 py-7 sm:px-6">
    <Link href="/quote-log" className="inline-flex min-h-11 items-center text-sm font-bold text-slate-600 hover:text-[#1677FF]">Back to quote log</Link>
    {error ? <p className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-700">{error}</p> : null}
    {!detail ? <div className="flex min-h-64 items-center justify-center"><Loader2 className="animate-spin text-[#1677FF]" /></div> : <div className="mt-3 space-y-5">
      <header><p className="text-sm font-bold text-[#1677FF]">{detail.quote.reference}</p><h1 className="mt-1 text-3xl font-extrabold">Review quote</h1><p className="mt-1 text-sm text-slate-500">{new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" }).format(new Date(detail.quote.createdAt))}</p></header>
      <section className="rounded-2xl border bg-white p-5 shadow-sm sm:p-6"><p className="text-sm font-bold uppercase tracking-wide text-slate-500">1. Confirm vehicle</p><h2 className="mt-2 text-xl font-extrabold">Is this make, model and year correct?</h2><p className="mt-3 text-lg font-bold">{detail.quote.make} {detail.quote.model} · {detail.quote.year}</p>
        {!vehicleConfirmed && !correcting ? <div className="mt-5 grid gap-3 sm:grid-cols-2"><button onClick={() => setVehicleConfirmed(true)} className="min-h-12 rounded-xl bg-emerald-600 px-5 py-3 font-extrabold text-white hover:bg-emerald-700">Yes</button><button onClick={() => setCorrecting(true)} className="min-h-12 rounded-xl bg-red-600 px-5 py-3 font-extrabold text-white hover:bg-red-700">Make correction</button></div> : null}
        {correcting ? <form className="mt-5 grid gap-3 sm:grid-cols-3" onSubmit={async (event) => { event.preventDefault(); const form = new FormData(event.currentTarget); if (await update({ make: form.get("make"), model: form.get("model"), year: Number(form.get("year")) })) { setCorrecting(false); setVehicleConfirmed(true); } }}><label className="text-xs font-bold text-slate-700">Make<span aria-hidden="true" className="text-red-600"> *</span><input required name="make" defaultValue={detail.quote.make} className="mt-1 h-12 w-full rounded-xl border px-3 font-normal" /></label><label className="text-xs font-bold text-slate-700">Model<span aria-hidden="true" className="text-red-600"> *</span><input required name="model" defaultValue={detail.quote.model} className="mt-1 h-12 w-full rounded-xl border px-3 font-normal" /></label><label className="text-xs font-bold text-slate-700">Year<span aria-hidden="true" className="text-red-600"> *</span><input required name="year" type="number" defaultValue={detail.quote.year} className="mt-1 h-12 w-full rounded-xl border px-3 font-normal" /></label><button className="min-h-12 rounded-xl bg-red-600 px-5 font-extrabold text-white sm:col-span-3">Save correction</button></form> : null}
        {vehicleConfirmed ? <p className="mt-4 font-bold text-emerald-700">Vehicle confirmed</p> : null}
      </section>
      {vehicleConfirmed ? <section className="rounded-2xl border bg-white p-5 shadow-sm sm:p-6"><p className="text-sm font-bold uppercase tracking-wide text-slate-500">2. Confirm working key</p><h2 className="mt-2 text-xl font-extrabold">{detail.quote.hasWorkingKey ? <>Confirm there is a key present</> : <>Confirm there is <strong>NO</strong> key present</>}</h2>
        {!keyConfirmed ? <div className="mt-5 grid gap-3 sm:grid-cols-2"><button onClick={() => setKeyConfirmed(true)} className="min-h-12 rounded-xl bg-emerald-600 px-5 py-3 font-extrabold text-white hover:bg-emerald-700">Correct</button><button onClick={async () => { if (await update({ hasWorkingKey: !detail.quote.hasWorkingKey })) setKeyConfirmed(true); }} className="min-h-12 rounded-xl border-2 border-[#171C22] bg-white px-5 py-3 font-extrabold text-[#171C22] hover:bg-slate-50">{detail.quote.hasWorkingKey ? "No key present" : "Key is present"}</button></div> : <p className="mt-4 font-bold text-emerald-700">Working-key status confirmed</p>}
      </section> : null}
      {vehicleConfirmed && keyConfirmed ? <section className="rounded-2xl border bg-white p-5 shadow-sm sm:p-6"><p className="text-sm font-bold uppercase tracking-wide text-slate-500">3. Possible keys</p><h2 className="mt-2 text-xl font-extrabold">Database matches</h2>
        {detail.records.length ? <div className="mt-5 space-y-4">{detail.records.map((record) => <KeyProfileSummaryCard key={record.id} recordId={record.id} profileName={record.profileName} vehicleLabel={`${detail.quote.make} ${detail.quote.model} · ${record.generation || `${record.yearFrom}–${record.yearTo ?? "present"}`}`} oemKeyPhotoUrl={record.oemKeyPhotoUrl} options={record.quoteOptions} />)}</div> : <p className="mt-5 rounded-xl bg-amber-50 p-4 text-sm font-semibold text-amber-900">No matching key records are currently in the database.</p>}
        <a href={`https://www.carkeyhelper.com/keys/${slug(detail.quote.make)}/${slug(detail.quote.model)}/${detail.quote.year}?market=eu`} target="_blank" rel="noopener noreferrer" className="mt-5 flex min-h-12 w-full items-center justify-center rounded-xl bg-[#171C22] px-5 py-3 font-extrabold text-white hover:bg-black">Open {detail.quote.make} {detail.quote.model} on Car Key Helper</a>
      </section> : null}
      {vehicleConfirmed && keyConfirmed && detail.records.length ? <section className="rounded-2xl border bg-white p-5 shadow-sm sm:p-6"><p className="text-sm font-bold uppercase tracking-wide text-slate-500">4. Appointment</p><h2 className="mt-2 text-xl font-extrabold">Book from this quote</h2><p className="mt-2 mb-4 text-sm text-slate-600">Choose from the same route-aware 15-minute times offered to customers, or use a clearly explained manual override.</p><AdminBookingForm initialOpen initialRecordId={detail.records[0].id} initialServiceType={detail.quote.hasWorkingKey ? "add_key" : "akl"} records={detail.records.map((record) => ({ id: record.id, label: `${detail.quote.make} ${detail.quote.model} · ${record.generation || `${record.yearFrom}–${record.yearTo ?? "present"}`}` }))}/></section> : null}
    </div>}
  </section></main>;
}
