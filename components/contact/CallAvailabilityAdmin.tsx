"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, Trash2 } from "lucide-react";
import AdminHeader from "@/components/key-database/AdminHeader";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const DEFAULT_HOURS = DAYS.map((_, weekday) => ({ weekday, enabled: weekday !== 0, opensAt: "10:00", closesAt: "22:00" }));
type Hours = { weekday: number; enabled: boolean; opensAt: string; closesAt: string };
type Block = { id: string; startsAt: string; endsAt: string; reason: string };
type Enquiry = { id: string; createdAt: string; name: string; email: string; phone: string | null; message: string; quoteReference: number | null; sourcePage: string; status: string };
type Current = { available: boolean; reason: string; overrideMode: "auto" | "on" | "off" };

const reasonLabels: Record<string, string> = {
  available: "Call buttons are visible",
  outside_hours: "Hidden — outside calling hours",
  manual_off: "Hidden — manually switched off",
  blocked: "Hidden — blocked time",
  in_job: "Hidden — a customer job is in progress",
};

export default function CallAvailabilityAdmin({ adminName }: { adminName: string }) {
  const [hours, setHours] = useState<Hours[]>(DEFAULT_HOURS);
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [enquiries, setEnquiries] = useState<Enquiry[]>([]);
  const [overrideMode, setOverrideMode] = useState<"auto" | "off">("auto");
  const [current, setCurrent] = useState<Current | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    const response = await fetch("/api/admin/call-availability", { cache: "no-store" });
    if (!response.ok) throw new Error("Unable to load call availability.");
    const body = await response.json() as { settings: { overrideMode: "auto" | "on" | "off" }; hours: Hours[]; blocks: Block[]; enquiries: Enquiry[]; current: Current };
    setOverrideMode(body.settings.overrideMode === "off" ? "off" : "auto");
    setHours(DAYS.map((_, weekday) => body.hours.find((row) => row.weekday === weekday) ?? DEFAULT_HOURS[weekday]));
    setBlocks(body.blocks); setEnquiries(body.enquiries); setCurrent(body.current); setLoading(false);
  }, []);

  useEffect(() => { const timer = window.setTimeout(() => void load().catch(() => { setMessage("Unable to load call availability."); setLoading(false); }), 0); return () => window.clearTimeout(timer); }, [load]);

  async function action(payload: object, success = "Call availability updated.") {
    setSaving(true); setMessage("");
    const response = await fetch("/api/admin/call-availability", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    const body = await response.json() as { error?: string };
    setSaving(false);
    if (!response.ok) { setMessage(body.error ?? "Unable to save."); return false; }
    await load(); setMessage(success); return true;
  }

  return <main className="admin-shell">
    <AdminHeader adminName={adminName} sectionTitle="Calls and enquiries" />
    <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <p className="text-sm font-semibold uppercase tracking-[0.16em] text-[#1677FF]">Internal tools</p>
      <h1 className="mt-2 text-3xl font-extrabold">Calls and enquiries</h1>
      <p className="mt-2 text-sm text-slate-600">Control when call buttons appear and review email-form enquiries.</p>
      {message ? <p className="mt-5 rounded-xl bg-blue-50 p-3 text-sm font-semibold text-blue-800">{message}</p> : null}
      {loading ? <div className="flex min-h-56 items-center justify-center"><Loader2 className="animate-spin" /></div> : <div className="mt-7 grid gap-6 xl:grid-cols-[23rem_1fr]">
        <aside className="space-y-6">
          <section className="rounded-2xl border bg-white p-5 shadow-sm">
            <div className="border-l-4 border-l-[#1677FF] pl-3"><h2 className="font-extrabold">Call-button status</h2><p className={`mt-1 text-sm font-bold ${current?.available ? "text-emerald-700" : "text-red-700"}`}>{reasonLabels[current?.reason ?? ""] ?? "Status unavailable"}</p></div>
            <label className="mt-4 block text-sm font-bold">Override<select value={overrideMode} onChange={(event) => setOverrideMode(event.target.value === "off" ? "off" : "auto")} className="mt-1 h-11 w-full rounded-xl border bg-white px-3 font-normal"><option value="auto">Use weekly hours</option><option value="off">Turn call buttons off</option></select></label>
            <p className="mt-2 text-xs leading-5 text-slate-500">Call buttons appear when weekly calling hours overlap with dispatch opening hours. Booked jobs and blocked times hide them.</p>
            <button type="button" disabled={saving} onClick={() => void action({ action: "settings", overrideMode })} className="mt-4 flex min-h-11 w-full items-center justify-center rounded-xl bg-[#1677FF] font-bold text-white">Save status</button>
          </section>

          <section className="rounded-2xl border bg-white p-5 shadow-sm">
            <h2 className="border-l-4 border-l-[#1677FF] pl-3 font-extrabold">Weekly calling hours</h2>
            <div className="mt-4 space-y-3">{hours.map((row) => <div key={row.weekday} className="rounded-xl border p-3"><div className="flex items-center justify-between"><span className="text-sm font-bold">{DAYS[row.weekday]}</span><input type="checkbox" role="switch" checked={row.enabled} onChange={(event) => setHours((value) => value.map((item) => item.weekday === row.weekday ? { ...item, enabled: event.target.checked } : item))} aria-label={`${DAYS[row.weekday]} calls enabled`} className="h-5 w-5 accent-[#1677FF]" /></div>{row.enabled ? <div className="mt-3 grid grid-cols-2 gap-2"><input aria-label={`${DAYS[row.weekday]} start time`} type="time" value={row.opensAt} onChange={(event) => setHours((value) => value.map((item) => item.weekday === row.weekday ? { ...item, opensAt: event.target.value } : item))} className="h-10 rounded-lg border px-2" /><input aria-label={`${DAYS[row.weekday]} end time`} type="time" value={row.closesAt} onChange={(event) => setHours((value) => value.map((item) => item.weekday === row.weekday ? { ...item, closesAt: event.target.value } : item))} className="h-10 rounded-lg border px-2" /></div> : null}</div>)}</div>
            <button type="button" disabled={saving} onClick={() => void action({ action: "hours", hours })} className="mt-4 flex min-h-11 w-full items-center justify-center rounded-xl bg-[#171C22] font-bold text-white">Save hours</button>
          </section>

          <CallBlockForm blocks={blocks} saving={saving} onSave={action} onDelete={(id) => void action({ action: "delete_block", id }, "Blocked time removed.")} />
        </aside>

        <section className="overflow-hidden rounded-2xl border bg-white shadow-sm">
          <div className="border-b border-l-4 border-l-[#1677FF] p-5"><h2 className="text-lg font-extrabold">Email enquiries</h2><p className="mt-1 text-sm text-slate-500">{enquiries.filter((item) => item.status === "new").length} unread</p></div>
          <div className="divide-y">{enquiries.length ? enquiries.map((item) => <article key={item.id} className="p-5"><div className="flex flex-col justify-between gap-3 sm:flex-row"><div><p className="font-extrabold">{item.name}</p><p className="mt-1 text-sm text-slate-600"><a className="text-[#1677FF] underline" href={`mailto:${item.email}`}>{item.email}</a>{item.phone ? ` · ${item.phone}` : ""}</p><p className="mt-1 text-xs text-slate-500">{new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", dateStyle: "medium", timeStyle: "short" }).format(new Date(item.createdAt))}{item.quoteReference ? ` · Quote ${item.quoteReference}` : ""}</p></div><select aria-label={`Status for ${item.name}`} value={item.status} onChange={(event) => void action({ action: "enquiry_status", id: item.id, status: event.target.value }, "Enquiry updated.")} className="h-10 rounded-xl border bg-white px-3 text-sm font-bold"><option value="new">New</option><option value="read">Read</option><option value="resolved">Resolved</option></select></div><p className="mt-4 whitespace-pre-wrap rounded-xl bg-slate-50 p-4 text-sm leading-6 text-slate-700">{item.message}</p></article>) : <p className="p-10 text-center text-sm text-slate-500">No email enquiries yet.</p>}</div>
        </section>
      </div>}
    </section>
  </main>;
}

function CallBlockForm({ blocks, saving, onSave, onDelete }: { blocks: Block[]; saving: boolean; onSave: (payload: object, success?: string) => Promise<boolean>; onDelete: (id: string) => void }) {
  return <section className="rounded-2xl border bg-white p-5 shadow-sm"><h2 className="border-l-4 border-l-[#1677FF] pl-3 font-extrabold">Block call times</h2><p className="mt-1 text-xs text-slate-500">Use this for one-off periods when you cannot answer.</p><form className="mt-4 space-y-3" onSubmit={async (event) => { event.preventDefault(); const form = new FormData(event.currentTarget); const startsAt = new Date(String(form.get("startsAt"))); const endsAt = new Date(String(form.get("endsAt"))); if (await onSave({ action: "block", startsAt: startsAt.toISOString(), endsAt: endsAt.toISOString(), reason: form.get("reason") }, "Call time blocked.")) event.currentTarget.reset(); }}><label className="block text-xs font-bold text-slate-700">Starts<span aria-hidden="true" className="text-red-600"> *</span><input required name="startsAt" type="datetime-local" className="mt-1 h-11 w-full rounded-xl border px-3 font-normal" /></label><label className="block text-xs font-bold text-slate-700">Ends<span aria-hidden="true" className="text-red-600"> *</span><input required name="endsAt" type="datetime-local" className="mt-1 h-11 w-full rounded-xl border px-3 font-normal" /></label><input name="reason" placeholder="Reason (optional)" className="h-11 w-full rounded-xl border px-3" /><button disabled={saving} className="flex min-h-11 w-full items-center justify-center rounded-xl bg-[#171C22] font-bold text-white">Block call time</button></form>{blocks.length ? <div className="mt-4 space-y-2">{blocks.map((block) => <div key={block.id} className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 p-2 text-xs"><span>{new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", dateStyle: "medium", timeStyle: "short" }).format(new Date(block.startsAt))} · {block.reason}</span><button type="button" onClick={() => onDelete(block.id)} aria-label="Remove blocked time" className="rounded p-1 text-red-600"><Trash2 className="h-4 w-4" /></button></div>)}</div> : null}</section>;
}
