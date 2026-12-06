"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, MapPin } from "lucide-react";
import AdminHeader from "@/components/key-database/AdminHeader";
import BookingBlockForm, { type BookingBlock } from "@/components/booking/BookingBlockForm";
import { MAX_LOCKOUT_COVERAGE_MINUTES } from "@/lib/lockout-coverage";
import { formatLockoutPrice, LOCKOUT_PRICING, LOCKOUT_SERVICE_LABELS } from "@/lib/lockout-pricing";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const DEFAULT_HOURS = DAYS.map((_, weekday) => ({ weekday, enabled: weekday !== 0, opensAt: "10:00", closesAt: "22:00" }));
type Hours = { weekday: number; enabled: boolean; opensAt: string; closesAt: string };
type RoutingSettings = {
  operatingBasePostcode: string;
  defaultBufferMinutes: number;
  lockoutCoverageMinutes: number;
  liveLocationTrackingEnabled: boolean;
};
type View = { settings: RoutingSettings & { livePostcode: string | null; liveLocationUpdatedAt: string | null }; hours: Hours[]; blocks: BookingBlock[]; status: string; operating: boolean; trackingAllowed: boolean; detectedLocation: string };

export default function DispatchAvailabilityAdmin({ adminName }: { adminName: string }) {
  const [view, setView] = useState<View | null>(null); const [hours, setHours] = useState<Hours[]>(DEFAULT_HOURS);
  const [routingDraft, setRoutingDraft] = useState<Partial<RoutingSettings>>({});
  const [message, setMessage] = useState(""); const [saving, setSaving] = useState(false); const [locationError, setLocationError] = useState("");
  const applyView = useCallback((body: View) => { setView(body); setHours(DAYS.map((_, weekday) => body.hours.find((row) => row.weekday === weekday) ?? DEFAULT_HOURS[weekday])); }, []);
  const load = useCallback(async () => { const response = await fetch("/api/admin/dispatch-availability", { cache: "no-store" }); if (response.status === 401) { window.location.assign("/admin-login"); return; } if (!response.ok) throw new Error("Unable to load dispatch settings."); applyView(await response.json() as View); }, [applyView]);
  useEffect(() => { const timer = window.setTimeout(() => void load().catch((cause) => setMessage(cause instanceof Error ? cause.message : "Unable to load settings.")), 0); const poll = window.setInterval(() => void load().catch(() => undefined), 60_000); return () => { window.clearTimeout(timer); window.clearInterval(poll); }; }, [load]);

  const sendLocation = useCallback(async (position: GeolocationPosition) => {
    const response = await fetch("/api/admin/dispatch-availability", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "live_location", latitude: position.coords.latitude, longitude: position.coords.longitude }) });
    const body = await response.json() as View & { error?: string }; if (!response.ok) throw new Error(body.error ?? "Unable to update location."); applyView(body); setLocationError("");
  }, [applyView]);
  useEffect(() => {
    if (!view?.trackingAllowed) return;
    if (!("geolocation" in navigator)) return;
    const watch = navigator.geolocation.watchPosition((position) => void sendLocation(position).catch((cause) => setLocationError(cause instanceof Error ? cause.message : "Unable to update location.")), (error) => setLocationError(error.code === 1 ? "Location permission is blocked. Allow it in this browser to use live dispatch." : "The current location could not be detected."), { enableHighAccuracy: true, maximumAge: 60_000, timeout: 15_000 });
    return () => navigator.geolocation.clearWatch(watch);
  }, [sendLocation, view?.trackingAllowed]);

  async function save(payload: ({ action: "settings" } & RoutingSettings) | { action: "hours"; hours: Hours[] }, success: string) {
    setSaving(true);
    setMessage("");
    try {
      const response = await fetch("/api/admin/dispatch-availability", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = await response.json() as View & { error?: string };
      if (!response.ok) throw new Error(body.error ?? "Unable to save.");
      applyView(body);
      if (payload.action === "settings") setRoutingDraft({});
      setMessage(success);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to save.");
    } finally {
      setSaving(false);
    }
  }
  async function saveBlock(payload: object) { setSaving(true); setMessage(""); const response = await fetch("/api/admin/bookings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) }); const body = await response.json() as { error?: string }; setSaving(false); if (!response.ok) { setMessage(body.error ?? "Unable to block time."); return false; } await load(); setMessage("Unavailable time added."); return true; }
  async function deleteBlock(id: string) { setSaving(true); setMessage(""); const response = await fetch(`/api/admin/booking-blocks/${id}`, { method: "DELETE" }); setSaving(false); if (!response.ok) { setMessage("Unable to remove blocked time."); return; } await load(); setMessage("Unavailable time removed."); }
  const operatingBasePostcode = routingDraft.operatingBasePostcode ?? view?.settings.operatingBasePostcode ?? "";
  const lockoutCoverageMinutes = routingDraft.lockoutCoverageMinutes ?? view?.settings.lockoutCoverageMinutes ?? 50;
  const defaultBufferMinutes = routingDraft.defaultBufferMinutes ?? view?.settings.defaultBufferMinutes ?? 15;
  const liveLocationTrackingEnabled = routingDraft.liveLocationTrackingEnabled ?? view?.settings.liveLocationTrackingEnabled ?? false;
  return <main className="admin-shell"><AdminHeader adminName={adminName} sectionTitle="Dispatch & Availability"/><section className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
    <p className="text-sm font-semibold uppercase tracking-[0.16em] text-[#1677FF]">Internal tools</p><h1 className="mt-2 text-3xl font-extrabold">Dispatch &amp; Availability</h1><p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">Control where journeys begin, when live location may be used, the default travel buffer and your bookable operating hours.</p>
    {message ? <p className="mt-5 rounded-xl bg-blue-50 p-3 text-sm font-semibold text-blue-800">{message}</p> : null}
    {!view ? <div className="flex min-h-56 items-center justify-center"><Loader2 className="animate-spin"/></div> : <div className="mt-7 grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="min-w-0 space-y-6">
        <form className="rounded-2xl border border-slate-300 bg-white p-5 shadow-sm sm:p-6" onSubmit={(event) => {
          event.preventDefault();
          void save({
            action: "settings", operatingBasePostcode, lockoutCoverageMinutes,
            defaultBufferMinutes, liveLocationTrackingEnabled,
          }, "Dispatch settings saved.");
        }}>
          <div className="border-l-4 border-l-[#1677FF] pl-4">
            <h2 className="text-lg font-extrabold">Routing settings</h2>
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
            <label className="mt-5 flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <input type="checkbox" role="switch" checked={liveLocationTrackingEnabled}
                onChange={(event) => setRoutingDraft((draft) => ({ ...draft, liveLocationTrackingEnabled: event.target.checked }))}
                className="mt-0.5 h-5 w-5 accent-[#1677FF]"/>
              <span><strong className="block text-sm">Live-location tracking</strong><span className="mt-1 block text-xs leading-5 text-slate-600">Uses this signed-in device when calendar evidence is no longer a better location anchor.</span></span>
            </label>
            <div className="mt-3 flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
              <span aria-hidden className="flex h-5 w-5 items-center justify-center rounded bg-emerald-600 text-xs font-bold text-white">&#10003;</span>
              <p className="text-sm font-bold text-emerald-900">Tracking only during operating hours is always enforced.</p>
            </div>
            <button type="submit" className="mt-5 min-h-11 w-full rounded-xl bg-[#1677FF] px-4 font-bold text-white">Save routing settings</button>
          </fieldset>
        </form>
        <section className="rounded-2xl border border-slate-300 bg-white p-5 shadow-sm sm:p-6" aria-labelledby="lockout-pricing-heading">
          <div className="border-l-4 border-l-[#1677FF] pl-4">
            <h2 id="lockout-pricing-heading" className="text-lg font-extrabold">Lockout quote pricing</h2>
            <p className="mt-1 text-sm text-slate-600">Based on the drive from the dispatch postcode and the time of enquiry.</p>
          </div>
          <dl className="mt-4 divide-y divide-slate-200 text-sm">
            <div className="flex justify-between gap-4 py-3">
              <dt>Base lockout price</dt>
              <dd className="shrink-0 font-bold">{formatLockoutPrice(LOCKOUT_PRICING.basePence)}</dd>
            </div>
            <div className="flex justify-between gap-4 py-3">
              <dt>Drive over {LOCKOUT_PRICING.travelThresholdMinutes} minutes</dt>
              <dd className="shrink-0 font-bold">+{formatLockoutPrice(LOCKOUT_PRICING.travelSurchargePence)}</dd>
            </div>
            <div className="flex justify-between gap-4 py-3">
              <dt>Enquiry after {LOCKOUT_PRICING.eveningThreshold} UK time</dt>
              <dd className="shrink-0 font-bold">+{formatLockoutPrice(LOCKOUT_PRICING.eveningSurchargePence)}</dd>
            </div>
            <div className="py-3">
              <dt className="font-bold">Keys locked inside</dt>
              <dd className="mt-1 text-slate-600">
                Show {LOCKOUT_SERVICE_LABELS.lockout.toLowerCase()} first, then {LOCKOUT_SERVICE_LABELS.spare_key.toLowerCase()}
                {" at the catalogue spare-key price plus "}{LOCKOUT_PRICING.spareKeyLockoutShare * 100}% of the lockout price.
              </dd>
            </div>
            <div className="py-3">
              <dt className="font-bold">{LOCKOUT_SERVICE_LABELS.all_keys_lost}</dt>
              <dd className="mt-1 text-slate-600">
                Show one price using the catalogue spare-key price plus the full lockout price and {formatLockoutPrice(LOCKOUT_PRICING.allKeysLostSurchargePence)}.
              </dd>
            </div>
          </dl>
        </section>
        <section className="rounded-2xl border border-slate-300 bg-white p-5 shadow-sm sm:p-6"><div className="border-l-4 border-l-[#1677FF] pl-4"><h2 className="text-lg font-extrabold">Operating hours</h2><p className="mt-1 text-sm text-slate-600">Booking slots and the website call button follow these hours.</p></div><div className="mt-5 grid gap-3 sm:grid-cols-2">{hours.map((row) => <div key={row.weekday} className="rounded-xl border border-slate-200 p-3"><div className="flex items-center justify-between"><span className="text-sm font-bold">{DAYS[row.weekday]}</span><input type="checkbox" role="switch" checked={row.enabled} onChange={(event) => setHours((current) => current.map((item) => item.weekday === row.weekday ? { ...item, enabled: event.target.checked } : item))} aria-label={`${DAYS[row.weekday]} operating`} className="h-5 w-5 accent-[#1677FF]"/></div>{row.enabled ? <div className="mt-3 grid grid-cols-2 gap-2"><input aria-label={`${DAYS[row.weekday]} opening time`} type="time" value={row.opensAt} onChange={(event) => setHours((current) => current.map((item) => item.weekday === row.weekday ? { ...item, opensAt: event.target.value } : item))} className="h-10 min-w-0 rounded-lg border px-2"/><input aria-label={`${DAYS[row.weekday]} closing time`} type="time" value={row.closesAt} onChange={(event) => setHours((current) => current.map((item) => item.weekday === row.weekday ? { ...item, closesAt: event.target.value } : item))} className="h-10 min-w-0 rounded-lg border px-2"/></div> : null}</div>)}</div><button disabled={saving} onClick={() => void save({ action: "hours", hours }, "Operating hours saved.")} className="mt-5 min-h-11 w-full rounded-xl bg-[#171C22] px-4 font-bold text-white">Save operating hours</button></section>
        <BookingBlockForm onSave={saveBlock} saving={saving} blocks={view.blocks ?? []} onDelete={(id) => void deleteBlock(id)}/></div>
      <aside className="space-y-4"><section className="rounded-2xl border border-slate-300 bg-[#111820] p-5 text-white shadow-sm"><p className="text-xs font-bold uppercase tracking-[0.14em] text-[#70adff]">Current status</p><p className="mt-2 text-2xl font-extrabold">{view.status}</p><div className="mt-5 border-t border-white/15 pt-4"><p className="text-xs font-bold text-slate-400">CURRENT LOCATION ANCHOR</p><p className="mt-2 flex items-center gap-2 break-words font-bold"><MapPin className="h-4 w-4 shrink-0 text-[#70adff]"/>{view.detectedLocation}</p></div><div className="mt-4 border-t border-white/15 pt-4"><p className="text-xs font-bold text-slate-400">LIVE LOCATION</p><p className="mt-2 text-sm font-semibold">{view.settings.livePostcode ?? "No location recorded"}</p><p className="mt-1 text-xs text-slate-400">{view.settings.liveLocationUpdatedAt ? `Updated ${new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", dateStyle: "medium", timeStyle: "short" }).format(new Date(view.settings.liveLocationUpdatedAt))}` : "Enable tracking during operating hours to begin."}</p></div></section>{locationError ? <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm font-semibold text-amber-900">{locationError}</p> : null}<section className="rounded-2xl border border-slate-200 bg-white p-5 text-sm leading-6 text-slate-600"><h2 className="font-extrabold text-slate-950">Anchor priority</h2><ol className="mt-3 list-decimal space-y-2 pl-5"><li>Operating base after closing or unavailable periods.</li><li>Previous appointment while its calendar location is predictive.</li><li>Fresh live location during open hours when the calendar no longer explains where you are.</li></ol><p className="mt-3 border-t pt-3">Return travel to base is never blocked, allowing jobs to chain directly.</p></section></aside>
    </div>}
  </section></main>;
}
