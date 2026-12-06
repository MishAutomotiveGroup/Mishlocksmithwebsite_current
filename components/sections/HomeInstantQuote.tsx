"use client";

import { Car, ChevronRight, KeyRound } from "lucide-react";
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
  return (
    <section
      id="instant-quote"
      aria-labelledby="home-quote-heading"
      tabIndex={-1}
      className="scroll-mt-[calc(var(--site-header-height)+0.75rem)] rounded-xl border border-[#1677FF]/20 bg-white p-4 text-[#171C22] shadow-sm sm:p-5"
      data-testid="section-home-instant-quote"
    >
      <h2 id="home-quote-heading" className="text-[1.65rem] leading-tight font-extrabold tracking-tight text-[#0754B8] sm:text-3xl">
        Get an instant quote
      </h2>
      <p className="mt-1 text-sm text-[#171C22]/75">What service do you need?</p>
      <div className="mt-4 grid gap-2.5">
        {services.map(({ href, title, description, icon: Icon, clickEvent }) => (
          <Link
            key={href}
            href={href}
            onClick={() => trackEvent(clickEvent)}
            className="flex min-h-[72px] items-center gap-3 rounded-lg border border-[#1677FF]/15 bg-[#F1F6FF] p-2.5 text-left transition-colors hover:border-[#1677FF] hover:bg-[#E4EFFF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0754B8]"
          >
            <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-[#0754B8] text-white">
              <Icon size={22} aria-hidden="true" />
            </span>
            <span className="flex-1">
              <strong className="block text-base leading-tight">{title}</strong>
              <span className="mt-1 block text-sm leading-snug text-[#171C22]/75">{description}</span>
            </span>
            <ChevronRight size={17} aria-hidden="true" className="shrink-0 text-[#0754B8]" />
          </Link>
        ))}
      </div>
    </section>
  );
}
