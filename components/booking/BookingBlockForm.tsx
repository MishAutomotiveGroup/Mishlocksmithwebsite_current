"use client";

export type BookingBlock = { id: string; startsAt: string; endsAt: string; reason: string };

export default function BookingBlockForm({ onSave, saving, blocks, onDelete }: { onSave: (payload: object) => Promise<boolean>; saving: boolean; blocks: BookingBlock[]; onDelete: (id: string) => void }) {
  return <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
    <div className="border-l-4 border-l-[#1677FF] pl-4"><h2 className="font-extrabold">Block time</h2><p className="mt-1 text-sm text-slate-600">Add one-off periods when appointments must not be offered.</p></div>
    <form className="mt-4 space-y-3" onSubmit={async (event) => { event.preventDefault(); const form = new FormData(event.currentTarget); const startsAt = new Date(String(form.get("startsAt"))); const endsAt = new Date(String(form.get("endsAt"))); if (await onSave({ action: "block", startsAt: startsAt.toISOString(), endsAt: endsAt.toISOString(), reason: form.get("reason") })) event.currentTarget.reset(); }}>
      <label className="block text-xs font-bold text-slate-700">Starts<span aria-hidden="true" className="text-red-600"> *</span><input required name="startsAt" type="datetime-local" className="mt-1 h-11 w-full rounded-xl border px-3 font-normal"/></label>
      <label className="block text-xs font-bold text-slate-700">Ends<span aria-hidden="true" className="text-red-600"> *</span><input required name="endsAt" type="datetime-local" className="mt-1 h-11 w-full rounded-xl border px-3 font-normal"/></label>
      <input name="reason" placeholder="Reason (optional)" className="h-11 w-full rounded-xl border px-3"/>
      <button disabled={saving} className="flex min-h-11 w-full items-center justify-center rounded-xl bg-[#171C22] font-bold text-white disabled:opacity-50">Block time</button>
    </form>
    {blocks.length ? <div className="mt-4 space-y-2">{blocks.map((block) => <div key={block.id} className="flex min-w-0 items-center justify-between gap-2 rounded-lg bg-slate-50 p-2 text-xs"><span className="min-w-0 break-words">{new Date(block.startsAt).toLocaleString("en-GB")} · {block.reason}</span><button type="button" onClick={() => onDelete(block.id)} className="shrink-0 font-bold text-red-600">Remove</button></div>)}</div> : null}
  </section>;
}
