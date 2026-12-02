"use client";

import { useMemo } from "react";
import Link from "next/link";
import { ArrowLeft, CalendarDays, CheckCircle2 } from "lucide-react";
import { useSearch } from "wouter";
import PageLayout from "@/components/layout/PageLayout";
import BookingForm from "@/components/booking/BookingForm";

type BookingSelection = {
  recordId: string;
  keyType: "universal" | "aftermarket" | "oem";
  serviceType: "akl" | "add_key";
  keyName: string;
  pricePence: number;
  vehicle: string;
  registration: string;
  reference: string;
};

export default function BookOnlinePage() {
  const search = useSearch();
  const selection = useMemo<BookingSelection | null>(() => {
    const params = new URLSearchParams(search);
    const keyType = params.get("keyType");
    const pricePence = Number(params.get("pricePence"));
    if (
      params.get("recordId")
      && (keyType === "universal" || keyType === "aftermarket" || keyType === "oem")
      && Number.isInteger(pricePence)
      && pricePence > 0
      && params.get("vehicle")
      && params.get("keyName")
    ) {
      return {
        recordId: params.get("recordId")!,
        keyType,
        serviceType: params.get("serviceType") === "akl" ? "akl" : "add_key",
        keyName: params.get("keyName")!,
        pricePence,
        vehicle: params.get("vehicle")!,
        registration: params.get("registration") ?? "",
        reference: params.get("reference") ?? "",
      };
    }
    return null;
  }, [search]);

  return (
    <PageLayout
      meta={{
        title: "Book Your Spare Car Key | Mish Locksmiths",
        description: "Choose an available appointment and book your spare car key service online.",
        canonical: "/book-online",
      }}
      stickyBar={null}
    >
      <section className="bg-[#171C22] px-4 py-10 text-white sm:py-14">
        <div className="mx-auto max-w-3xl">
          <Link href="/spare-car-key" className="inline-flex items-center gap-2 text-sm font-bold text-white/70 hover:text-white">
            <ArrowLeft size={16} /> Back to your quote
          </Link>
          <div className="mt-6 flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#1677FF]"><CalendarDays size={22} /></span>
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#78B5FF]">Online booking</p>
              <h1 className="text-2xl font-black tracking-tight sm:text-3xl">Choose your appointment</h1>
            </div>
          </div>
          <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-sm text-white/75">
            <span className="flex items-center gap-2"><CheckCircle2 size={15} className="text-[#78B5FF]" /> Travel-aware appointment times</span>
            <span className="flex items-center gap-2"><CheckCircle2 size={15} className="text-[#78B5FF]" /> No payment during testing</span>
          </div>
        </div>
      </section>

      <section className="px-4 py-8 sm:py-12">
        <div className="mx-auto max-w-3xl">
          {selection ? (
            <>
              {selection.reference ? (
                <p className="mb-3 text-sm font-semibold text-slate-600">Quote reference <strong className="text-slate-900">{selection.reference}</strong></p>
              ) : null}
              <BookingForm
                option={{
                  id: selection.recordId,
                  keyType: selection.keyType,
                  serviceType: selection.serviceType,
                  displayName: selection.keyName,
                  priceMinPence: selection.pricePence,
                  priceMaxPence: selection.pricePence,
                  priceStatus: "confirmed",
                  leadTime: "Confirmed",
                }}
                vehicleLabel={selection.vehicle}
                registration={selection.registration}
                quoteReference={selection.reference}
                initiallyOpen
                hideTrigger
              />
            </>
          ) : (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 shadow-sm">
              <h2 className="font-extrabold text-slate-900">Your key selection is missing</h2>
              <p className="mt-2 text-sm leading-6 text-slate-700">Return to the spare-key quote, choose your vehicle and key, then select online booking again.</p>
              <Link href="/spare-car-key" className="mt-4 inline-flex min-h-11 items-center rounded-lg bg-[#1677FF] px-4 text-sm font-bold text-white">Return to spare-key quote</Link>
            </div>
          )}
        </div>
      </section>
    </PageLayout>
  );
}
