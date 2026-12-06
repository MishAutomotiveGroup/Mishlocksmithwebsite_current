"use client";

import { useCallback, useEffect, useState } from "react";
import { ChevronDown, Loader2, Minus, Plus, XCircle } from "lucide-react";
import AdminHeader from "@/components/key-database/AdminHeader";

type StockUsage = { id: string; stockItemId: string | null; itemNameSnapshot: string; categorySnapshot: string; plannedQuantity: number; actualQuantity: number | null; status: string };
type Booking = { id: string; startsAt: string; appointmentAt: string | null; endsAt: string; travelMinutes: number; jobMinutes: number; bufferMinutes: number; customerName: string; contactNumber: string; email: string | null; vehicleLabel: string; vehicleRegistration: string; vehicleLocation: string; vehiclePostcode: string; keyName: string; keyType: string; totalPricePence: number; depositPence: number; paymentStatus: string; paymentReference: string | null; notes: string | null; cancellationReason: string | null; status: string; stockUsage: StockUsage[] };
export default function BookingCalendarAdmin({ adminName }: { adminName: string }) {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const load = useCallback(async () => {
    const response = await fetch("/api/admin/bookings", { cache: "no-store" });
    if (!response.ok) throw new Error("Unable to load calendar.");
    const body = await response.json() as { bookings: Booking[] };
    setBookings(body.bookings); setLoading(false);
  }, []);
  useEffect(() => { const timer = window.setTimeout(() => void load().catch(() => { setMessage("Unable to load calendar."); setLoading(false); }), 0); return () => window.clearTimeout(timer); }, [load]);
  async function action(payload: object) {
    setSaving(true); setMessage("");
    const response = await fetch("/api/admin/bookings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    const body = await response.json() as { error?: string }; setSaving(false);
    if (!response.ok) { setMessage(body.error ?? "Unable to save."); return false; }
    await load(); setMessage("Calendar updated."); return true;
  }
  async function updateStatus(id: string, status: string) {
    setSaving(true); setMessage(""); const response = await fetch("/api/admin/bookings", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, status }) }); const body = await response.json() as { error?: string }; setSaving(false); if (!response.ok) { setMessage(body.error ?? "Unable to update appointment."); return; } await load(); setMessage("Appointment updated.");
  }
  async function cancelBooking(item: Booking) {
    if (!window.confirm(`Cancel the appointment for ${item.customerName}?${item.depositPence > 0 ? " Any paid deposit will be sent through the refund process." : ""}`)) return;
    setSaving(true);
    setMessage("");
    try {
      const response = await fetch("/api/admin/bookings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: item.id, status: "cancelled", cancellationReason: "Cancelled manually by admin" }),
      });
      const body = await response.json() as { error?: string };
      if (!response.ok) throw new Error(body.error ?? "Unable to cancel appointment.");
      await load();
      setMessage(item.depositPence > 0 ? "Appointment cancelled. The deposit has been sent through the refund process." : "Appointment cancelled.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to cancel appointment. Please try again.");
    } finally {
      setSaving(false);
    }
  }
  return <main className="admin-shell"><AdminHeader adminName={adminName} sectionTitle="Booking calendar"/><section className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
    <p className="text-sm font-semibold uppercase tracking-[0.16em] text-[#1677FF]">Internal tools</p><h1 className="mt-2 text-3xl font-extrabold">Booking calendar</h1><p className="mt-2 text-sm text-slate-600">Manage customer appointments. Unavailable periods, operating hours and routing live under Dispatch &amp; Availability.</p>
    {message ? <p className="mt-5 rounded-xl bg-blue-50 p-3 text-sm font-semibold text-blue-800">{message}</p> : null}
    {loading ? <div className="flex min-h-56 items-center justify-center"><Loader2 className="animate-spin"/></div> : <section className="mt-7 min-w-0 rounded-2xl border border-slate-200 bg-white shadow-sm"><div className="border-b border-l-4 border-l-[#1677FF] p-5"><h2 className="text-lg font-extrabold">Appointments</h2><p className="mt-1 text-sm text-slate-500">Select an appointment to view the complete job and stock details.</p></div><div className="divide-y">{bookings.length ? bookings.map((item) => <AppointmentCard key={item.id} item={item} saving={saving} onStatus={updateStatus} onCancel={cancelBooking} onSaveStock={(lines) => action({ action: "update_stock_quantities", bookingId: item.id, lines })}/>) : <div className="p-10 text-center text-sm text-slate-500">No bookings yet.</div>}</div></section>}
  </section></main>;
}

function AppointmentCard({ item, saving, onStatus, onCancel, onSaveStock }: { item: Booking; saving: boolean; onStatus: (id: string, status: string) => Promise<void>; onCancel: (item: Booking) => Promise<void>; onSaveStock: (lines: Array<{ usageId: string; quantity: number }>) => Promise<boolean> }) {
  const [open, setOpen] = useState(false);
  const [quantities, setQuantities] = useState<Record<string, number>>(() => Object.fromEntries(item.stockUsage.map((row) => [row.id, row.status === "verified" ? row.actualQuantity ?? row.plannedQuantity : row.plannedQuantity])));
  const anchorId = `appointment-${item.id}`;
  useEffect(() => {
    if (window.location.hash !== `#${anchorId}`) return;
    const frame = window.requestAnimationFrame(() => {
      setOpen(true);
      document.getElementById(anchorId)?.scrollIntoView({ block: "start" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [anchorId]);
  const quoteAppointment = item.keyType === "quote_appointment";
  const price = quoteAppointment && item.totalPricePence === 0 ? "Price to confirm" : `£${(item.totalPricePence / 100).toFixed(2)}`;
  const vehicle = [item.vehicleLabel, item.vehicleRegistration].filter(Boolean).join(" · ");
  const appointment = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", dateStyle: "medium", timeStyle: "short" }).format(new Date(item.appointmentAt ?? item.startsAt));
  return <article id={anchorId} className="min-w-0 scroll-mt-5">
    <button type="button" aria-expanded={open} onClick={() => setOpen((current) => !current)} className="flex w-full items-start justify-between gap-4 p-5 text-left transition hover:bg-slate-50"><span className="min-w-0"><span className="block text-sm font-extrabold">{appointment}</span><span className="mt-1 block break-words text-base font-bold">{item.customerName} · {item.vehicleLabel}</span><span className="mt-1 block break-words text-sm text-slate-500">{[item.vehicleRegistration, item.keyName, price].filter(Boolean).join(" · ")}</span></span><span className="flex shrink-0 items-center gap-2 text-xs font-bold text-[#1677FF]">{open ? "Close details" : "View details"}<ChevronDown className={`h-5 w-5 transition ${open ? "rotate-180" : ""}`}/></span></button>
    {open ? <div className="border-t bg-slate-50/70 p-5">
      <div className="grid gap-3 text-sm sm:grid-cols-2"><Detail label="Customer" value={item.customerName}/><Detail label="Contact number" value={item.contactNumber || "Not supplied"}/><Detail label="Email" value={item.email || "Not supplied"}/><Detail label="Vehicle" value={vehicle}/><Detail label="Job" value={quoteAppointment ? item.keyName : `${item.keyName} · ${item.keyType}`}/><Detail label="Price" value={price}/><Detail label="Location" value={item.vehicleLocation || "Not supplied"}/><Detail label="Postcode" value={item.vehiclePostcode || "Not supplied"}/><Detail label="Job duration" value={`${item.jobMinutes} minutes`}/><Detail label="Travel and buffer" value={`${item.travelMinutes} min travel · ${item.bufferMinutes} min buffer`}/><Detail label="Calendar occupied" value={`${new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", timeStyle: "short" }).format(new Date(item.startsAt))}–${new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", timeStyle: "short" }).format(new Date(item.endsAt))}`}/><Detail label="Payment" value={item.depositPence > 0 ? `£${(item.depositPence / 100).toFixed(2)} deposit · ${item.paymentStatus.replaceAll("_", " ")}` : "No deposit taken"}/>{item.notes ? <Detail label="Notes" value={item.notes}/> : null}{item.cancellationReason ? <Detail label="Cancellation reason" value={item.cancellationReason}/> : null}</div>
      <section className="mt-5 rounded-xl border bg-white p-4"><h3 className="font-extrabold">Stock allocated / used</h3><p className="mt-1 text-xs text-slate-500">Adjusting these amounts also corrects the stock balance.</p><div className="mt-3 space-y-2">{item.stockUsage.length ? item.stockUsage.map((row) => { const stockLabel = row.categorySnapshot === "key_blank" ? `Key blade · ${row.itemNameSnapshot}` : row.itemNameSnapshot; return <div key={row.id} className="flex items-center justify-between gap-3 rounded-lg bg-slate-50 p-3"><div className="min-w-0"><p className="break-words text-sm font-bold">{stockLabel}</p><p className="text-xs capitalize text-slate-500">{row.status}</p></div><div className="flex shrink-0 items-center gap-2"><button type="button" aria-label={`Remove one ${stockLabel}`} disabled={item.status === "cancelled" || (quantities[row.id] ?? 0) <= 0} onClick={() => setQuantities((current) => ({ ...current, [row.id]: Math.max(0, (current[row.id] ?? 0) - 1) }))} className="flex h-9 w-9 items-center justify-center rounded-lg border bg-white disabled:opacity-40"><Minus className="h-4 w-4"/></button><span className="w-8 text-center font-extrabold">{quantities[row.id] ?? 0}</span><button type="button" aria-label={`Add one ${stockLabel}`} disabled={item.status === "cancelled"} onClick={() => setQuantities((current) => ({ ...current, [row.id]: (current[row.id] ?? 0) + 1 }))} className="flex h-9 w-9 items-center justify-center rounded-lg border bg-white disabled:opacity-40"><Plus className="h-4 w-4"/></button></div></div>; }) : <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-500">No stock is allocated to this appointment.</p>}</div>{item.stockUsage.length && item.status !== "cancelled" ? <button type="button" disabled={saving} onClick={() => void onSaveStock(item.stockUsage.map((row) => ({ usageId: row.id, quantity: quantities[row.id] ?? 0 })))} className="mt-3 w-full rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">Save stock amounts</button> : null}</section>
      <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">{item.status !== "cancelled" ? <select aria-label="Booking status" disabled={saving} value={item.status} onChange={(event) => void onStatus(item.id, event.target.value)} className="h-11 rounded-xl border bg-white px-3 text-sm font-bold"><option value="deposit_pending">Deposit pending</option><option value="confirmed">Confirmed</option><option value="completed">Completed</option></select> : <p className="font-bold text-red-700">Appointment cancelled</p>}{item.status !== "cancelled" && item.status !== "completed" ? <button type="button" disabled={saving} onClick={() => void onCancel(item)} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-red-300 bg-red-50 px-4 text-sm font-bold text-red-700"><XCircle className="h-4 w-4"/>Cancel appointment</button> : null}</div>{item.status !== "cancelled" ? <p className="mt-2 text-xs text-slate-500">When deposits are enabled, cancelling here will send a paid deposit through the refund process.</p> : null}
    </div> : null}
  </article>;
}

function Detail({ label, value }: { label: string; value: string }) { return <div className="rounded-lg border bg-white p-3"><p className="text-xs font-bold uppercase tracking-wide text-slate-500">{label}</p><p className="mt-1 break-words font-semibold text-slate-900">{value}</p></div>; }
