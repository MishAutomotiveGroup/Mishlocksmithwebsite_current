"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import AdminHeader from "@/components/key-database/AdminHeader";
import BookingBlockForm, { type BookingBlock } from "@/components/booking/BookingBlockForm";
import { MAX_LOCKOUT_COVERAGE_MINUTES } from "@/lib/lockout-coverage";
import { LOCKOUT_PRICING_FIELDS, LOCKOUT_PRICING_KEYS, type LockoutPricing } from "@/lib/lockout-pricing";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const DEFAULT_HOURS = DAYS.map((_, weekday) => ({ weekday, enabled: weekday !== 0, opensAt: "10:00", closesAt: "22:00" }));
type Hours = { weekday: number; enabled: boolean; opensAt: string; closesAt: string };
type RoutingSettings = {
  operatingBasePostcode: string;
  defaultBufferMinutes: number;
  lockoutCoverageMinutes: number;
};
type View = { settings: RoutingSettings & { pricing: LockoutPricing }; hours: Hours[]; blocks: BookingBlock[]; status: string; closedOverride: boolean };
type DispatchAction = ({ action: "settings" } & RoutingSettings)
  | ({ action: "pricing" } & LockoutPricing)
  | { action: "hours"; hours: Hours[] }
  | { action: "closed_override"; closed: boolean };

export default function DispatchAvailabilityAdmin({ adminName }: { adminName: string }) {
  const [view, setView] = useState<View | null>(null);
  const [hoursDraft, setHoursDraft] = useState<Hours[] | null>(null);
  const [routingDraft, setRoutingDraft] = useState<Partial<RoutingSettings>>({});
  const [pricingDraft, setPricingDraft] = useState<Partial<Record<keyof LockoutPricing, string>>>({});
  const [message, setMessage] = useState(""); const [saving, setSaving] = useState(false);
  const [pricingMessage, setPricingMessage] = useState("");
  const viewRevision = useRef(0);
  const load = useCallback(async (statusOnly = false) => {
    const revision = viewRevision.current;
    const response = await fetch("/api/admin/dispatch-availability", { cache: "no-store" });
    if (response.status === 401) { window.location.assign("/admin-login"); return; }
    if (!response.ok) throw new Error("Unable to load dispatch settings.");
    const body = await response.json() as View;
    if (revision !== viewRevision.current) return;
    setView((current) => statusOnly && current
      ? { ...current, status: body.status, closedOverride: body.closedOverride }
      : body);
  }, []);
  useEffect(() => { const timer = window.setTimeout(() => void load().catch((cause) => setMessage(cause instanceof Error ? cause.message : "Unable to load settings.")), 0); const poll = window.setInterval(() => void load(true).catch(() => undefined), 60_000); return () => { window.clearTimeout(timer); window.clearInterval(poll); }; }, [load]);

  async function save(payload: DispatchAction, success: string) {
    const report = payload.action === "pricing" ? setPricingMessage : setMessage;
    setSaving(true);
    report("");
    try {
      const response = await fetch("/api/admin/dispatch-availability", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = await response.json() as View & { error?: string };
      if (!response.ok) throw new Error(body.error ?? "Unable to save.");
      viewRevision.current += 1;
      setView(body);
      if (payload.action === "settings") setRoutingDraft({});
      if (payload.action === "pricing") setPricingDraft({});
      if (payload.action === "hours") setHoursDraft(null);
      report(success);
    } catch (error) {
      report(error instanceof Error ? error.message : "Unable to save.");
    } finally {
      setSaving(false);
    }
  }
  async function saveBlock(payload: object) { setSaving(true); setMessage(""); const response = await fetch("/api/admin/bookings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) }); const body = await response.json() as { error?: string }; setSaving(false); if (!response.ok) { setMessage(body.error ?? "Unable to block time."); return false; } await load(); setMessage("Unavailable time added."); return true; }
  async function deleteBlock(id: string) { setSaving(true); setMessage(""); const response = await fetch(`/api/admin/booking-blocks/${id}`, { method: "DELETE" }); setSaving(false); if (!response.ok) { setMessage("Unable to remove blocked time."); return; } await load(); setMessage("Unavailable time removed."); }
  const operatingBasePostcode = routingDraft.operatingBasePostcode ?? view?.settings.operatingBasePostcode ?? "";
  const lockoutCoverageMinutes = routingDraft.lockoutCoverageMinutes ?? view?.settings.lockoutCoverageMinutes ?? 50;
  const defaultBufferMinutes = routingDraft.defaultBufferMinutes ?? view?.settings.defaultBufferMinutes ?? 15;
  const hours = hoursDraft ?? DAYS.map((_, weekday) => view?.hours.find((row) => row.weekday === weekday) ?? DEFAULT_HOURS[weekday]);
  function updateHour(weekday: number, changes: Partial<Hours>) {
    setHoursDraft((draft) => (draft ?? hours).map((row) => row.weekday === weekday ? { ...row, ...changes } : row));
  }
  return <main className="admin-shell"><AdminHeader adminName={adminName} sectionTitle="Dispatch & Availability"/><section className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
    <p className="text-sm font-semibold uppercase tracking-[0.16em] text-[#1677FF]">Internal tools</p><h1 className="mt-2 text-3xl font-extrabold">Dispatch &amp; Availability</h1><p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">Manage dispatch routing, lockout quote pricing and bookable operating hours.</p>
    {message ? <p role="status" className="mt-5 rounded-xl bg-blue-50 p-3 text-sm font-semibold text-blue-800">{message}</p> : null}
    {!view ? <div className="flex min-h-56 items-center justify-center"><Loader2 className="animate-spin"/></div> : <div className="mt-7 space-y-6">
      <section className="flex flex-col gap-4 rounded-2xl border border-slate-300 bg-[#111820] p-5 text-white shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-6" aria-labelledby="close-override-heading">
        <div>
          <h2 id="close-override-heading" className="text-sm font-bold text-slate-300">Close override</h2>
          <p className="mt-1 text-xl font-extrabold">{view.status}</p>
          <p className="mt-1 text-sm text-slate-300">
            {view.closedOverride ? "The website will show Closed until you turn off the override." : "Close the shop on the website until you turn off the override."}
          </p>
        </div>
        <button type="button" disabled={saving}
          onClick={() => void save({ action: "closed_override", closed: !view.closedOverride }, view.closedOverride ? "Close override off. The website follows operating hours." : "Close override on. The website shows Closed.")}
          className={`min-h-11 shrink-0 rounded-xl px-4 font-bold disabled:opacity-50 ${view.closedOverride ? "bg-white text-slate-900" : "bg-red-700 text-white hover:bg-red-800"}`}>
          {view.closedOverride ? "Turn off close override" : "Close shop now"}
        </button>
      </section>
      <section className="rounded-2xl border border-slate-300 bg-white p-5 shadow-sm sm:p-6">
        <div className="border-l-4 border-l-[#1677FF] pl-4">
          <h2 className="text-lg font-extrabold">Operating hours</h2>
          <p className="mt-1 text-sm text-slate-600">Booking slots and the website call button follow these hours.</p>
        </div>
        <fieldset disabled={saving}>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {hours.map((row) => <div key={row.weekday} className="rounded-xl border border-slate-200 p-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold">{DAYS[row.weekday]}</span>
                <input type="checkbox" role="switch" checked={row.enabled}
                  onChange={(event) => updateHour(row.weekday, { enabled: event.target.checked })}
                  aria-label={`${DAYS[row.weekday]} operating`} className="h-5 w-5 accent-[#1677FF]"/>
              </div>
              {row.enabled ? <div className="mt-3 grid grid-cols-2 gap-2">
                <input aria-label={`${DAYS[row.weekday]} opening time`} type="time" value={row.opensAt}
                  onChange={(event) => updateHour(row.weekday, { opensAt: event.target.value })} className="h-10 min-w-0 rounded-lg border px-2"/>
                <input aria-label={`${DAYS[row.weekday]} closing time`} type="time" value={row.closesAt}
                  onChange={(event) => updateHour(row.weekday, { closesAt: event.target.value })} className="h-10 min-w-0 rounded-lg border px-2"/>
              </div> : null}
            </div>)}
          </div>
          <button type="button" onClick={() => void save({ action: "hours", hours }, "Operating hours saved.")}
            className="mt-5 min-h-11 w-full rounded-xl bg-[#171C22] px-4 font-bold text-white">Save operating hours</button>
        </fieldset>
      </section>
      <BookingBlockForm onSave={saveBlock} saving={saving} blocks={view.blocks ?? []} onDelete={(id) => void deleteBlock(id)}/>

      <form className="rounded-2xl border border-slate-300 bg-white p-5 shadow-sm sm:p-6" onSubmit={(event) => {
        event.preventDefault();
        void save({
          action: "settings", operatingBasePostcode, lockoutCoverageMinutes,
          defaultBufferMinutes,
        }, "Dispatch settings saved.");
      }}>
        <div className="border-l-4 border-l-[#1677FF] pl-4">
          <h2 className="text-lg font-extrabold">Routing settings</h2>
          <p className="mt-1 text-sm text-slate-600">Travel time is based on the operating base or the previous appointment’s postcode.</p>
        </div>
        <fieldset disabled={saving} className="mt-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-bold text-slate-700">
              Dispatch postcode
              <input required value={operatingBasePostcode}
                onChange={(event) => setRoutingDraft((draft) => ({ ...draft, operatingBasePostcode: event.target.value.toUpperCase() }))}
                className="mt-2 h-11 w-full rounded-xl border border-slate-300 px-3 font-normal" placeholder="GU2 7UU"/>
            </label>
            <label className="text-sm font-bold text-slate-700">
              Maximum lockout drive time (minutes)
              <input required type="number" min="1" max={MAX_LOCKOUT_COVERAGE_MINUTES} step="1"
                value={lockoutCoverageMinutes}
                onChange={(event) => setRoutingDraft((draft) => ({ ...draft, lockoutCoverageMinutes: Number(event.target.value) }))}
                className="mt-2 h-11 w-full rounded-xl border border-slate-300 px-3 font-normal" aria-describedby="lockout-drive-time-help"/>
            </label>
            <p id="lockout-drive-time-help" className="text-sm text-slate-600 sm:col-span-2">
              Lockout coverage is based on the typical drive time from the dispatch postcode. Locations over the limit are outside the service area.
            </p>
            <label className="text-sm font-bold text-slate-700">
              Default travel buffer (minutes)
              <input type="number" min="0" max="120" step="1"
                value={defaultBufferMinutes}
                onChange={(event) => setRoutingDraft((draft) => ({ ...draft, defaultBufferMinutes: Number(event.target.value) }))}
                className="mt-2 h-11 w-full rounded-xl border border-slate-300 px-3 font-normal"/>
            </label>
          </div>
          <button type="submit" className="mt-5 min-h-11 w-full rounded-xl bg-[#1677FF] px-4 font-bold text-white">Save routing settings</button>
        </fieldset>
      </form>
      <form className="rounded-2xl border border-slate-300 bg-white p-5 shadow-sm sm:p-6" aria-labelledby="lockout-pricing-heading" onSubmit={(event) => {
        event.preventDefault();
        const pricing = { ...view.settings.pricing };
        for (const key of LOCKOUT_PRICING_KEYS) {
          if (pricingDraft[key] !== undefined) pricing[key] = Math.round(Number(pricingDraft[key]) * 100);
        }
        void save({ action: "pricing", ...pricing }, "Lockout pricing saved.");
      }}>
        <div className="border-l-4 border-l-[#1677FF] pl-4">
          <h2 id="lockout-pricing-heading" className="text-lg font-extrabold">Lockout quote pricing</h2>
          <p className="mt-1 text-sm text-slate-600">Based on the drive from the dispatch postcode and the time of enquiry.</p>
        </div>
        <fieldset disabled={saving} className="mt-4">
          <div className="divide-y divide-slate-200">
            {LOCKOUT_PRICING_KEYS.map((key) => {
              const { label, unit, max } = LOCKOUT_PRICING_FIELDS[key];
              const help = key === "spareKeyLockoutBasisPoints"
                ? "Percentage of the lockout price added to the catalogue spare-key price."
                : key === "allKeysLostSurchargePence"
                  ? "Added to the catalogue spare-key price and the full lockout price."
                  : undefined;
              return <div key={key} className="py-3">
                <label className="flex items-center justify-between gap-4 text-sm font-bold text-slate-700">
                  <span>{label} ({unit})</span>
                  <input required type="number" min="0" max={max} step="0.01"
                    value={pricingDraft[key] ?? view.settings.pricing[key] / 100}
                    onChange={(event) => setPricingDraft((draft) => ({ ...draft, [key]: event.target.value }))}
                    aria-describedby={help ? `pricing-help-${key}` : undefined}
                    className="h-11 w-28 shrink-0 rounded-xl border border-slate-300 px-3 font-normal"/>
                </label>
                {help ? <p id={`pricing-help-${key}`} className="mt-1 text-sm text-slate-600">{help}</p> : null}
              </div>;
            })}
          </div>
          <button type="submit" className="mt-4 min-h-11 w-full rounded-xl bg-[#1677FF] px-4 font-bold text-white">Save lockout pricing</button>
        </fieldset>
        {pricingMessage ? <p role="status" className="mt-3 rounded-xl bg-blue-50 p-3 text-sm font-semibold text-blue-800">{pricingMessage}</p> : null}
      </form>
    </div>}
  </section></main>;
}
