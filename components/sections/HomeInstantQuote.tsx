import { Car, KeyRound } from "lucide-react";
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
      className="scroll-mt-24 bg-[#171C22] px-4 py-10 text-white"
      data-testid="section-home-instant-quote"
    >
      <div className="mx-auto max-w-2xl">
        <p className="text-sm font-bold uppercase tracking-[0.14em] text-[#1677FF]">
          Instant quote
        </p>
        <h2 className="mt-2 text-2xl font-bold text-white sm:text-3xl">
          What service do you need?
        </h2>
        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          {services.map(({ href, title, description, icon: Icon, clickEvent }) => (
            <Link
              key={href}
              href={href}
              onClick={() => trackEvent(clickEvent)}
              className="flex min-h-20 items-center gap-4 rounded-xl border border-white/15 bg-white/5 p-4 text-left transition hover:border-[#1677FF] hover:bg-white/10"
            >
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[#1677FF] text-[#171C22]">
                <Icon size={22} aria-hidden="true" />
              </span>
              <span>
                <strong className="block text-base text-white">{title}</strong>
                <span className="mt-1 block text-sm text-white/55">{description}</span>
              </span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
