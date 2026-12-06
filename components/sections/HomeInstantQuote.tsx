"use client";

import { Car, KeyRound, Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link } from "wouter";
import { trackEvent } from "@/lib/analytics";

const services = [
  {
    href: "/vehicle-lockout",
    title: "Vehicle lockout",
    description: "I’m locked out of my vehicle",
    icon: Car,
    clickEvent: "homepage_lockout_card_click",
  },
  {
    href: "/spare-car-key",
    title: "Spare or replacement key",
    description: "Find my vehicle and key options",
    icon: KeyRound,
    clickEvent: "homepage_spare_key_card_click",
  },
] as const;

export default function HomeInstantQuote() {
  const [showServices, setShowServices] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (showServices) headingRef.current?.focus({ preventScroll: true });
  }, [showServices]);

  return (
    <section
      id="instant-quote"
      className="scroll-mt-24 text-[#171C22]"
      data-testid="section-home-instant-quote"
    >
      {showServices ? (
        <div className="rounded-xl border border-[#171C22]/15 bg-white p-4 shadow-sm sm:p-5">
          <h2 ref={headingRef} tabIndex={-1} className="text-xl font-bold">Get an instant quote</h2>
          <p className="mt-1 text-sm text-[#171C22]/70">What service do you need?</p>
          <div className="mt-4 grid gap-3">
            {services.map(({ href, title, description, icon: Icon, clickEvent }) => (
              <Link
                key={href}
                href={href}
                onClick={() => trackEvent(clickEvent)}
                className="flex min-h-20 items-center gap-4 rounded-lg border border-[#171C22]/15 bg-[#F4F6F8] p-3 text-left transition hover:border-[#1677FF] hover:bg-[#EAF3FF]"
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[#1677FF] text-[#171C22]">
                  <Icon size={22} aria-hidden="true" />
                </span>
                <span>
                  <strong className="block text-base">{title}</strong>
                  <span className="mt-1 block text-sm text-[#171C22]/70">{description}</span>
                </span>
              </Link>
            ))}
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setShowServices(true)}
          className="flex min-h-16 w-full items-center justify-center gap-3 rounded-lg bg-[#1677FF] px-6 py-4 text-xl font-bold transition-colors hover:bg-[#0D63DA] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#171C22]"
        >
          <Search size={22} aria-hidden="true" />
          Get instant quote
        </button>
      )}
    </section>
  );
}
