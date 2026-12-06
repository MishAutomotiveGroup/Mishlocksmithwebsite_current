"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Loader2 } from "lucide-react";
import Link from "next/link";
import AdminHeader from "@/components/key-database/AdminHeader";
import { ukDateString } from "@/lib/booking-time";
import { carKeyHelperUrl } from "@/lib/car-key-helper";
import { formatLockoutPrice, LOCKOUT_SERVICE_LABELS } from "@/lib/lockout-pricing";
import { quoteServiceLabel, quoteVehicleYear, type QuoteDetails } from "@/lib/quote-details";

type Quote = {
  reference: string;
  createdAt: string;
  make: string;
  model: string;
  year: number;
  yearTo: number | null;
  generation: string | null;
  serviceType: string;
  hasWorkingKey: boolean;
  details: QuoteDetails | null;
};
type Appointment = { id: string; startsAt: string; status: string };
type Detail = { quote: Quote; appointment: Appointment | null };

const ukDateTime = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/London", dateStyle: "medium", timeStyle: "short",
});
const buttonClass = "inline-flex min-h-11 items-center justify-center rounded-xl px-5 py-2.5 text-sm font-bold";

export default function QuoteReview({ adminName, quoteId }: { adminName: string; quoteId: string }) {
  const [detail, setDetail] = useState<Detail | null>(null);
  const [loadError, setLoadError] = useState("");
  const [bookingOpen, setBookingOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [bookingError, setBookingError] = useState("");
  const endpoint = `/api/admin/quote-searches/${encodeURIComponent(quoteId)}`;

  useEffect(() => {
    const controller = new AbortController();
    async function loadQuote() {
      try {
        const response = await fetch(endpoint, { cache: "no-store", signal: controller.signal });
        if (response.status === 401) { window.location.assign("/admin-login"); return; }
        const body = await response.json() as Detail & { error?: string };
        if (!response.ok) throw new Error(body.error ?? "Unable to load quote.");
        setDetail(body);
      } catch (error) {
        if (!controller.signal.aborted) setLoadError(error instanceof Error ? error.message : "Unable to load quote.");
      }
    }
    void loadQuote();
    return () => controller.abort();
  }, [endpoint]);

  async function bookAppointment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const form = new FormData(event.currentTarget);
    setSaving(true);
    setBookingError("");
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ day: form.get("day"), time: form.get("time") }),
      });
      if (response.status === 401) { window.location.assign("/admin-login"); return; }
      const body = await response.json() as { appointment?: Appointment; error?: string };
      if (!response.ok || !body.appointment) throw new Error(body.error ?? "Unable to save the appointment.");
      const appointment = body.appointment;
      setDetail((current) => current && { ...current, appointment });
      setBookingOpen(false);
    } catch (error) {
      setBookingError(error instanceof Error ? error.message : "Unable to save the appointment.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="admin-shell">
      <AdminHeader adminName={adminName} sectionTitle="Quote log" />
      <div className="mx-auto max-w-4xl px-4 py-7 sm:px-6">
        <Link href="/quote-log" className="inline-flex min-h-11 items-center text-sm font-bold text-slate-600 hover:text-[#1677FF]">
          Back to quote log
        </Link>
        {loadError ? <p role="alert" className="mt-4 rounded-xl bg-red-50 p-4 text-sm font-semibold text-red-700">{loadError}</p> : null}
        {!detail && !loadError ? (
          <div role="status" className="flex min-h-48 items-center justify-center gap-2 text-sm text-slate-600">
            <Loader2 className="size-5 animate-spin text-[#1677FF]" aria-hidden="true" /> Loading quote…
          </div>
        ) : null}
        {detail ? (
          <div className="mt-3 space-y-5">
            <QuoteSummary quote={detail.quote} />
            <section className="rounded-2xl border bg-white p-5 shadow-sm sm:p-6">
              <h2 className="text-lg font-extrabold">Booking calendar</h2>
              {detail.appointment ? (
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <p role="status" className="text-sm font-semibold text-emerald-800">
                    {detail.appointment.status === "completed" ? "Completed" : "Booked"} for {ukDateTime.format(new Date(detail.appointment.startsAt))}
                  </p>
                  <Link href={`/bookings#appointment-${detail.appointment.id}`} className={`${buttonClass} border border-slate-300 bg-white hover:bg-slate-50`}>
                    View in booking calendar
                  </Link>
                </div>
              ) : bookingOpen ? (
                <form onSubmit={bookAppointment} className="mt-4 space-y-4">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="text-sm font-bold">
                      Date
                      <input required autoFocus name="day" type="date" min={ukDateString(new Date())} className="mt-1 block h-11 w-full rounded-xl border px-3 font-normal" />
                    </label>
                    <label className="text-sm font-bold">
                      Time (UK)
                      <input required name="time" type="time" className="mt-1 block h-11 w-full rounded-xl border px-3 font-normal" />
                    </label>
                  </div>
                  {bookingError ? <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700">{bookingError}</p> : null}
                  <button disabled={saving} className={`${buttonClass} bg-[#1677FF] text-white hover:bg-blue-700 disabled:opacity-60`}>
                    {saving ? "Saving…" : "Save appointment"}
                  </button>
                </form>
              ) : (
                <button type="button" onClick={() => setBookingOpen(true)} className={`${buttonClass} mt-4 bg-[#1677FF] text-white hover:bg-blue-700`}>
                  Book into calendar
                </button>
              )}
            </section>
          </div>
        ) : null}
      </div>
    </main>
  );
}

function QuoteSummary({ quote }: { quote: Quote }) {
  const { details } = quote;
  const lockout = quote.serviceType === "vehicle_lockout";
  const keySituation = lockout ? details?.keySituation ?? (quote.hasWorkingKey ? "locked_inside" : "lost") : null;
  const keyPresent = keySituation === "locked_inside" || (!lockout && quote.hasWorkingKey)
    ? "Yes" : keySituation === "lost" ? "No" : "Not recorded";
  const workingKey = keySituation === "locked_inside" ? "Not recorded" : !lockout && quote.hasWorkingKey ? "Yes" : "No";
  const prices = details?.prices ?? [];
  return (
    <>
      <header>
        <p className="text-sm font-bold text-[#1677FF]">{quote.reference}</p>
        <h1 className="mt-1 text-3xl font-extrabold">{quoteServiceLabel(quote.serviceType)}</h1>
        <p className="mt-1 text-sm text-slate-500">{ukDateTime.format(new Date(quote.createdAt))}</p>
      </header>
      <section className="rounded-2xl border bg-white p-5 shadow-sm sm:p-6">
        <h2 className="text-lg font-extrabold">Customer quote details</h2>
        <dl className="mt-4 grid grid-cols-2 gap-x-5 gap-y-4 sm:grid-cols-3">
          <Field label="Make" value={quote.make} />
          <Field label="Model" value={quote.model} />
          <Field label="Year" value={quoteVehicleYear(quote)} />
          {quote.generation ? <Field label="Generation" value={quote.generation} /> : null}
          <Field label="Key present" value={keyPresent} />
          <Field label="Working key" value={workingKey} />
          {keySituation ? <Field label="Key situation" value={keySituation === "locked_inside" ? "Locked inside" : "Lost"} /> : null}
          {details?.registration ? <Field label="Registration" value={details.registration} /> : null}
          {details?.address ? <Field label="Vehicle location" value={details.address} /> : null}
          {details?.postcode && details.postcode !== details.address ? <Field label="Postcode" value={details.postcode} /> : null}
          {details?.pricePence !== undefined ? <Field label="Quoted price" value={details.pricePence === null ? "To be confirmed" : formatLockoutPrice(details.pricePence)} /> : null}
          {prices.map(({ service, pricePence }) => (
            <Field key={service} label={LOCKOUT_SERVICE_LABELS[service]} value={pricePence === null ? "To be confirmed" : formatLockoutPrice(pricePence)} />
          ))}
        </dl>
        <a
          href={carKeyHelperUrl({ make: quote.make, model: quote.model, yearFrom: quote.year }, details?.exactYear)}
          target="_blank"
          rel="noopener noreferrer"
          className={`${buttonClass} mt-5 bg-[#171C22] text-white hover:bg-black`}
        >
          Open in Car Key Helper
        </a>
      </section>
    </>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-sm text-slate-600">{label}</dt>
      <dd className="mt-1 break-words font-semibold text-slate-900">{value}</dd>
    </div>
  );
}
