"use client";
import { useState } from "react";
import { ArrowLeft, Car, KeyRound, MessageCircle, Phone } from "lucide-react";
import VehicleQuoteSearch from "@/components/sections/VehicleQuoteSearch";
import { siteContent } from "@/content/siteContent";
import { useCallAvailability } from "@/components/contact/CallAvailability";
import { trackCallClick, trackWhatsAppClick } from "@/lib/analytics";
type Service = "lockout" | "spare_key" | null;
const lockoutMessage =
  "Hi, I need a vehicle lockout quote.\n\nVehicle make:\nVehicle model:\nYear:\nRegistration:\nLocation/postcode:\nWhat happened:\n\nMy name:\nBest contact number:";
const lockoutWhatsApp = `https://wa.me/${siteContent.business.whatsappNumber}?text=${encodeURIComponent(lockoutMessage)}`;
export default function HomeInstantQuote() {
  const [service, setService] = useState<Service>(null);
  const callAvailable = useCallAvailability();
  return (
    <section
      id="instant-quote"
      className="scroll-mt-24 bg-[#171C22] px-4 py-10 text-white"
      data-testid="section-home-instant-quote"
    >
      {" "}
      <div className="mx-auto max-w-2xl">
        {" "}
        <p className="text-sm font-bold uppercase tracking-[0.14em] text-[#1677FF]">
          Instant quote
        </p>{" "}
        <h2 className="mt-2 text-2xl font-bold text-white sm:text-3xl">
          What service do you need?
        </h2>{" "}
        {service === null ? (
          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            {" "}
            <button
              type="button"
              onClick={() => setService("lockout")}
              className="flex min-h-20 items-center gap-4 rounded-xl border border-white/15 bg-white/5 p-4 text-left transition hover:border-[#1677FF] hover:bg-white/10"
            >
              {" "}
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[#1677FF] text-[#171C22]">
                <Car size={22} />
              </span>{" "}
              <span>
                <strong className="block text-base text-white">
                  Vehicle lockout
                </strong>
                <span className="mt-1 block text-sm text-white/55">
                  I’m locked out of my vehicle
                </span>
              </span>{" "}
            </button>{" "}
            <button
              type="button"
              onClick={() => setService("spare_key")}
              className="flex min-h-20 items-center gap-4 rounded-xl border border-white/15 bg-white/5 p-4 text-left transition hover:border-[#1677FF] hover:bg-white/10"
            >
              {" "}
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[#1677FF] text-[#171C22]">
                <KeyRound size={22} />
              </span>{" "}
              <span>
                <strong className="block text-base text-white">
                  Spare or replacement key
                </strong>
                <span className="mt-1 block text-sm text-white/55">
                  Find my vehicle and key options
                </span>
              </span>{" "}
            </button>{" "}
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setService(null)}
            className="mt-5 inline-flex min-h-11 items-center gap-2 text-sm font-bold text-white/75 hover:text-white"
          >
            <ArrowLeft size={17} /> Change service
          </button>
        )}{" "}
        {service === "spare_key" ? (
          <div className="mt-2">
            <VehicleQuoteSearch />
          </div>
        ) : null}{" "}
        {service === "lockout" ? (
          <>
            <div className="mt-2 rounded-xl border border-white/15 bg-white p-5 text-[#171C22] shadow-xl sm:p-6">
              {" "}
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#1677FF]">
                Vehicle lockout quote
              </p>{" "}
              <p className="mt-2 text-sm leading-6 text-[#171C22]/65">
                We’ll confirm the exact price and arrival time from your vehicle
                and location before travelling.
              </p>{" "}
            </div>{" "}
            <div className="mt-5 grid gap-2 sm:grid-cols-2">
              {" "}
              <a
                href={lockoutWhatsApp}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => trackWhatsAppClick("home-lockout-quote")}
                className="flex min-h-12 items-center justify-center gap-2 rounded-lg bg-[#25D366] px-4 py-3 text-sm font-extrabold text-[#171C22] hover:bg-[#20BD5A]"
              >
                <MessageCircle size={18} /> Send details on WhatsApp
              </a>{" "}
              {callAvailable ? (
                <a
                  href={`tel:${siteContent.business.phoneE164}`}
                  onClick={() => trackCallClick("home-lockout-quote")}
                  className="flex min-h-12 items-center justify-center gap-2 rounded-lg bg-[#1677FF] px-4 py-3 text-sm font-extrabold text-white hover:bg-[#0D63DA]"
                >
                  <Phone size={18} /> Call now
                </a>
              ) : (
                <a
                  href="/vehicle-lockout"
                  className="flex min-h-12 items-center justify-center rounded-lg border border-[#171C22]/20 px-4 py-3 text-sm font-bold hover:bg-slate-50"
                >
                  View lockout service
                </a>
              )}{" "}
            </div>{" "}
          </>
        ) : null}{" "}
      </div>{" "}
    </section>
  );
}
