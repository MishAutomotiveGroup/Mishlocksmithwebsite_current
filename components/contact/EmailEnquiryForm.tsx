"use client";

import { useState } from "react";
import { CheckCircle2, Loader2, Mail, X } from "lucide-react";

type Props = {
  quoteReference?: string | null;
  sourcePage?: string;
  buttonLabel?: string;
};

export default function EmailEnquiryForm({ quoteReference, sourcePage = "contact", buttonLabel = "Send email enquiry" }: Props) {
  const [open, setOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError("");
    const form = new FormData(event.currentTarget);
    const response = await fetch("/api/contact-enquiries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: form.get("name"),
        email: form.get("email"),
        phone: form.get("phone"),
        message: form.get("message"),
        website: form.get("website"),
        quoteReference,
        sourcePage,
      }),
    });
    const body = await response.json() as { error?: string };
    setSubmitting(false);
    if (!response.ok) {
      setError(body.error ?? "We couldn't send your enquiry. Please try again.");
      return;
    }
    setSubmitted(true);
  }

  if (submitted) {
    return <div className="rounded-lg border border-emerald-300 bg-emerald-50 p-4 text-sm font-semibold text-emerald-900" role="status"><CheckCircle2 className="mr-2 inline h-5 w-5" />Enquiry sent. We’ll reply by email as soon as possible.</div>;
  }

  return <div className="w-full">
    <button type="button" onClick={() => setOpen((value) => !value)} aria-expanded={open} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-[#1677FF] bg-white px-4 py-3 text-sm font-bold text-[#171C22] transition hover:bg-blue-50">
      <Mail size={17} /> {buttonLabel}
    </button>
    {open ? <form onSubmit={submit} className="mt-3 space-y-3 rounded-xl border border-[#171C22]/15 bg-white p-4 text-left shadow-sm">
      <div className="flex items-center justify-between gap-3"><h3 className="font-extrabold text-[#171C22]">Email enquiry</h3><button type="button" onClick={() => setOpen(false)} className="rounded p-1 text-[#171C22]/55 hover:bg-slate-100" aria-label="Close email form"><X size={18} /></button></div>
      {quoteReference ? <p className="text-xs font-semibold text-[#171C22]/60">Quote reference: {quoteReference}</p> : null}
      <label className="block text-xs font-bold text-[#171C22]">Name<span aria-hidden="true" className="text-red-600"> *</span><input required name="name" autoComplete="name" className="mt-1 h-11 w-full rounded-lg border border-[#171C22]/20 px-3 text-sm font-normal" /></label>
      <label className="block text-xs font-bold text-[#171C22]">Email<span aria-hidden="true" className="text-red-600"> *</span><input required name="email" type="email" autoComplete="email" className="mt-1 h-11 w-full rounded-lg border border-[#171C22]/20 px-3 text-sm font-normal" /></label>
      <label className="block text-xs font-bold text-[#171C22]">Phone number <span className="font-normal text-[#171C22]/50">(optional)</span><input name="phone" type="tel" autoComplete="tel" className="mt-1 h-11 w-full rounded-lg border border-[#171C22]/20 px-3 text-sm font-normal" /></label>
      <label className="block text-xs font-bold text-[#171C22]">How can we help?<span aria-hidden="true" className="text-red-600"> *</span><textarea required name="message" rows={5} className="mt-1 w-full rounded-lg border border-[#171C22]/20 p-3 text-sm font-normal" /></label>
      <label className="hidden" aria-hidden="true">Website<input name="website" tabIndex={-1} autoComplete="off" /></label>
      {error ? <p className="rounded-lg bg-red-50 p-3 text-xs font-semibold text-red-800" role="alert">{error}</p> : null}
      <button disabled={submitting} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#1677FF] px-4 py-3 text-sm font-extrabold text-white hover:bg-[#0D63DA] disabled:opacity-60">{submitting ? <Loader2 size={17} className="animate-spin" /> : <Mail size={17} />} Submit enquiry</button>
    </form> : null}
  </div>;
}
