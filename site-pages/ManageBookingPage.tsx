"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, CalendarDays, Clock3, ImageIcon, KeyRound, Loader2, MapPin, MessageCircle, Search, XCircle } from "lucide-react";
import { useSearch } from "wouter";
import PageLayout from "@/components/layout/PageLayout";
import { siteContent } from "@/content/siteContent";
import { trackWhatsAppClick } from "@/lib/analytics";
import { getRememberedBookings, rememberBooking } from "@/lib/customer-bookings";

type ManagedBooking = {
  id: string; reference: string; status: string; appointmentAt: string; customerName: string;
  vehicleRegistration: string; vehicleLabel: string; vehicleLocation: string; vehicleMake: string;
  vehicleModel: string; vehicleYears: string; vehicleGeneration: string; keyName: string;
  keyImageUrl: string | null; totalPricePence: number; jobMinutes: number; cancellationReason: string | null;
};

const statusLabels: Record<string, string> = { deposit_pending: "Awaiting confirmation", confirmed: "Confirmed", completed: "Completed", cancelled: "Cancelled" };
const appointmentFormatter = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", dateStyle: "full", timeStyle: "short" });

function durationLabel(minutes: number) {
  if (minutes < 60) return `${minutes} minutes`;
  const hours = Math.floor(minutes / 60); const remainder = minutes % 60;
  return `${hours} ${hours === 1 ? "hour" : "hours"}${remainder ? ` ${remainder} minutes` : ""}`;
}

export default function ManageBookingPage() {
  const search = useSearch();
  const searchParams = new URLSearchParams(search);
  const directBookingId = searchParams.get("bookingId") ?? "";
  const [reference, setReference] = useState(searchParams.get("reference")?.toUpperCase() ?? "");
  const [contactNumber, setContactNumber] = useState("");
  const [booking, setBooking] = useState<ManagedBooking | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [cancellationStage, setCancellationStage] = useState<"closed" | "reason" | "confirm" | "done">("closed");
  const [cancellationReason, setCancellationReason] = useState("");
  const [cancelling, setCancelling] = useState(false);

  function acceptBooking(found: ManagedBooking) {
    setBooking(found); setReference(found.reference); setError("");
    rememberBooking({ id: found.id, reference: found.reference });
  }

  async function loadBooking(params: URLSearchParams, updateAddress = false) {
    setLoading(true); setError("");
    try {
      const response = await fetch(`/api/bookings?${params.toString()}`, { cache: "no-store" });
      const body = await response.json() as { booking?: ManagedBooking; error?: string };
      if (!response.ok || !body.booking) throw new Error(body.error ?? "Unable to find that booking.");
      acceptBooking(body.booking);
      if (updateAddress) window.history.replaceState(null, "", `/manage-booking?reference=${encodeURIComponent(body.booking.reference)}&bookingId=${encodeURIComponent(body.booking.id)}`);
    } catch (cause) { setBooking(null); setError(cause instanceof Error ? cause.message : "Unable to find that booking."); }
    finally { setLoading(false); }
  }

  useEffect(() => {
    const bookingId = directBookingId || getRememberedBookings()[0]?.id || "";
    if (!bookingId) { Promise.resolve().then(() => setLoading(false)); return; }
    const controller = new AbortController();
    fetch(`/api/bookings?${new URLSearchParams({ bookingId }).toString()}`, { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        const body = await response.json() as { booking?: ManagedBooking; error?: string };
        if (!response.ok || !body.booking) throw new Error(body.error ?? "Unable to find that booking.");
        acceptBooking(body.booking);
      })
      .catch((cause: unknown) => {
        if (cause instanceof DOMException && cause.name === "AbortError") return;
        setBooking(null); setError(cause instanceof Error ? cause.message : "Unable to find that booking.");
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [directBookingId]);

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); void loadBooking(new URLSearchParams({ reference, contactNumber }), true);
  }

  async function cancelBooking() {
    if (!booking) return;
    setCancelling(true); setError("");
    try {
      const response = await fetch("/api/bookings", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ bookingId: booking.id, cancellationReason }) });
      const body = await response.json() as { saved?: boolean; error?: string };
      if (!response.ok) throw new Error(body.error ?? "Unable to cancel that booking.");
      setBooking({ ...booking, status: "cancelled", cancellationReason }); setCancellationStage("done");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to cancel that booking."); }
    finally { setCancelling(false); }
  }

  const whatsappUrl = booking ? `https://wa.me/${siteContent.business.whatsappNumber}?text=${encodeURIComponent(`Hi, I have a question about booking ${booking.reference}.`)}` : "";

  return <PageLayout meta={{ title: "Manage Your Booking | Mish Locksmiths", description: "View or cancel your Mish Locksmiths appointment.", canonical: "/manage-booking" }} stickyBar={null}>
    <section className="bg-[#171C22] px-4 py-10 text-white sm:py-14"><div className="mx-auto max-w-3xl"><div className="flex items-center gap-3"><span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#1677FF]"><CalendarDays size={22} /></span><div><p className="text-xs font-bold uppercase tracking-[0.16em] text-[#78B5FF]">Your appointment</p><h1 className="text-2xl font-black tracking-tight sm:text-3xl">Manage booking</h1></div></div><p className="mt-4 max-w-xl text-sm leading-6 text-white/70">View the full job details, ask us a question or cancel your appointment.</p></div></section>

    <section className="px-4 py-8 sm:py-12"><div className="mx-auto max-w-3xl">
      {loading ? <div className="flex min-h-48 items-center justify-center rounded-2xl border border-slate-200 bg-white"><Loader2 className="h-6 w-6 animate-spin text-[#1677FF]" /><span className="ml-2 text-sm font-semibold text-slate-600">Loading your booking…</span></div> : booking ? <div className="space-y-5">
        <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-blue-100 bg-blue-50 p-5 sm:p-6"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-wide text-[#1677FF]">Appointment date and time</p><p className="mt-1 text-xl font-extrabold text-slate-950">{appointmentFormatter.format(new Date(booking.appointmentAt))}</p></div><span className={`rounded-full px-3 py-1 text-xs font-bold shadow-sm ${booking.status === "cancelled" ? "bg-red-100 text-red-700" : "bg-white text-slate-700"}`}>{statusLabels[booking.status] ?? booking.status}</span></div></div>
          <div className="p-5 sm:p-6"><div className="grid gap-5 sm:grid-cols-[180px_minmax(0,1fr)]">
            <div className="flex min-h-44 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
              {booking.keyImageUrl ? <img src={booking.keyImageUrl} alt={`${booking.keyName} for this booking`} className="h-44 w-full object-contain p-3" onError={(event) => { event.currentTarget.hidden = true; event.currentTarget.nextElementSibling?.classList.remove("hidden"); event.currentTarget.nextElementSibling?.classList.add("flex"); }} /> : null}
              <span className={`${booking.keyImageUrl ? "hidden" : "flex"} flex-col items-center gap-2 px-3 text-center text-xs font-semibold text-slate-400`}><ImageIcon className="h-7 w-7" />Key photo unavailable</span>
            </div>
            <dl className="grid gap-4 text-sm sm:grid-cols-2">
              <Detail label="Make and model" value={[booking.vehicleMake, booking.vehicleModel].filter(Boolean).join(" ")} strong />
              <Detail label="Year and generation" value={[booking.vehicleYears, booking.vehicleGeneration].filter(Boolean).join(" · ") || "See vehicle details"} />
              <Detail label="Registration" value={booking.vehicleRegistration.toUpperCase()} />
              <Detail label="Customer" value={booking.customerName} />
              <Detail label="Key" value={booking.keyName} icon={<KeyRound className="h-3.5 w-3.5" />} />
              <Detail label="Job duration" value={durationLabel(booking.jobMinutes)} icon={<Clock3 className="h-3.5 w-3.5" />} />
              <div><dt className="text-xs font-bold uppercase tracking-wide text-slate-400">Total price</dt><dd className="mt-1 text-xl font-black text-[#1677FF]">£{(booking.totalPricePence / 100).toFixed(booking.totalPricePence % 100 ? 2 : 0)}</dd></div>
              <Detail label="Quote and booking reference" value={booking.reference} strong />
              <div className="sm:col-span-2"><dt className="flex items-center gap-1 text-xs font-bold uppercase tracking-wide text-slate-400"><MapPin className="h-3.5 w-3.5" /> Job location</dt><dd className="mt-1 text-slate-700">{booking.vehicleLocation}</dd></div>
            </dl>
          </div></div>
        </article>

        <section className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-center sm:p-6"><MessageCircle className="mx-auto h-7 w-7 text-emerald-600" /><h2 className="mt-2 font-extrabold text-slate-950">Message us for any questions</h2><p className="mt-1 text-sm text-slate-600">WhatsApp: +44 7404 349837</p><a href={whatsappUrl} target="_blank" rel="noopener noreferrer" onClick={() => trackWhatsAppClick("manage-booking")} className="mt-4 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#25D366] px-5 font-extrabold text-[#171C22] hover:bg-[#20BD5A] sm:w-auto"><MessageCircle size={18} /> Message us on WhatsApp</a></section>

        {booking.status === "cancelled" || cancellationStage === "done" ? <section className="rounded-2xl border border-red-200 bg-red-50 p-5"><div className="flex items-start gap-3"><XCircle className="mt-0.5 h-6 w-6 shrink-0 text-red-600" /><div><h2 className="font-extrabold text-red-900">Booking cancelled</h2><p className="mt-1 text-sm leading-6 text-red-800">This appointment has been cancelled and the time has been released.</p>{booking.cancellationReason ? <p className="mt-2 text-sm text-red-700"><strong>Reason:</strong> {booking.cancellationReason}</p> : null}</div></div></section> : booking.status !== "completed" ? <CancellationPanel stage={cancellationStage} reason={cancellationReason} appointment={appointmentFormatter.format(new Date(booking.appointmentAt))} cancelling={cancelling} error={error} setReason={setCancellationReason} setStage={setCancellationStage} cancel={() => void cancelBooking()} /> : null}
      </div> : <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <h2 className="text-lg font-extrabold text-slate-950">Find your booking</h2><p className="mt-1 text-sm leading-6 text-slate-600">This browser does not have a remembered booking. Enter your quote/booking reference and the contact number used to book.</p>
        <form onSubmit={submit} className="mt-5 space-y-4"><label className="block text-sm font-bold text-slate-700">Quote or booking reference<span aria-hidden="true" className="text-red-600"> *</span><input required value={reference} onChange={(event) => setReference(event.target.value.toUpperCase().replace(/[^A-F0-9#]/g, "").slice(0, 9))} autoComplete="off" className="mt-2 h-12 w-full rounded-xl border border-slate-300 px-4 font-normal uppercase" placeholder="e.g. #8207" /></label><label className="block text-sm font-bold text-slate-700">Contact number<span aria-hidden="true" className="text-red-600"> *</span><input required value={contactNumber} onChange={(event) => setContactNumber(event.target.value)} type="tel" autoComplete="tel" className="mt-2 h-12 w-full rounded-xl border border-slate-300 px-4 font-normal" /></label>{error ? <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</p> : null}<button disabled={loading} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#1677FF] px-5 font-extrabold text-white hover:bg-[#0D63DA]"><Search size={18} /> Find booking</button></form>
      </div>}
    </div></section>
  </PageLayout>;
}

function Detail({ label, value, icon, strong = false }: { label: string; value: string; icon?: React.ReactNode; strong?: boolean }) {
  return <div><dt className="flex items-center gap-1 text-xs font-bold uppercase tracking-wide text-slate-400">{icon}{label}</dt><dd className={`mt-1 text-slate-800 ${strong ? "font-extrabold" : "font-bold"}`}>{value}</dd></div>;
}

function CancellationPanel({ stage, reason, appointment, cancelling, error, setReason, setStage, cancel }: { stage: "closed" | "reason" | "confirm" | "done"; reason: string; appointment: string; cancelling: boolean; error: string; setReason: (value: string) => void; setStage: (value: "closed" | "reason" | "confirm" | "done") => void; cancel: () => void }) {
  return <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
    {stage === "closed" ? <><h2 className="font-extrabold text-slate-950">Need to cancel?</h2><p className="mt-1 text-sm leading-6 text-slate-600">Cancelling releases this appointment time and returns any reserved stock.</p><button type="button" onClick={() => setStage("reason")} className="mt-4 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-red-300 bg-white px-4 font-bold text-red-700 hover:bg-red-50 sm:w-auto"><XCircle size={17} /> Cancel booking</button></> : stage === "reason" ? <><h2 className="font-extrabold text-slate-950">Why do you need to cancel?</h2><label className="mt-4 block text-sm font-bold text-slate-700">Cancellation reason<span aria-hidden="true" className="text-red-600"> *</span><textarea value={reason} onChange={(event) => setReason(event.target.value)} rows={3} maxLength={500} className="mt-2 w-full rounded-xl border border-slate-300 px-3 py-2 font-normal" placeholder="Please tell us why you need to cancel" /></label><div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row"><button type="button" onClick={() => { setStage("closed"); setReason(""); }} className="min-h-11 rounded-xl border border-slate-300 px-4 font-bold text-slate-700">Keep booking</button><button type="button" disabled={reason.trim().length < 3} onClick={() => setStage("confirm")} className="min-h-11 rounded-xl bg-red-600 px-4 font-bold text-white disabled:opacity-50">Review cancellation</button></div></> : <div className="rounded-xl border border-red-200 bg-red-50 p-4"><AlertTriangle className="h-7 w-7 text-red-600" /><h2 className="mt-2 font-extrabold text-red-950">Are you sure you want to cancel?</h2><p className="mt-2 text-sm leading-6 text-red-800">Your appointment for <strong>{appointment}</strong> will be released.</p><p className="mt-2 rounded-lg bg-white p-3 text-sm text-slate-700"><strong>Reason:</strong> {reason}</p><div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row"><button type="button" onClick={() => setStage("reason")} className="min-h-11 rounded-xl border border-slate-300 bg-white px-4 font-bold text-slate-700">Go back</button><button type="button" disabled={cancelling} onClick={cancel} className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-red-600 px-4 font-bold text-white disabled:opacity-60">{cancelling ? <Loader2 className="h-4 w-4 animate-spin" /> : <XCircle className="h-4 w-4" />} Yes, cancel booking</button></div></div>}
    {error ? <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</p> : null}
  </section>;
}
