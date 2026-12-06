import { CheckCircle, Phone, Search } from "lucide-react";
import Image from "next/image";
import PageLayout from "@/components/layout/PageLayout";
import ServiceCoverageSection from "@/components/sections/ServiceCoverageSection";
import LockoutCoverageCheck from "@/components/booking/LockoutCoverageCheck";
import { CallLink } from "@/components/contact/CallAvailability";
import { siteContent } from "@/content/siteContent";
import { trackCallClick, trackEvent } from "@/lib/analytics";
import HomeInstantQuote from "@/components/sections/HomeInstantQuote";
import LocksmithHero from "@/components/sections/LocksmithHero";
import OpenIndicator from "@/components/sections/OpenIndicator";
import {
  LocksmithActionCard, LocksmithBenefits, LocksmithFaqs, LocksmithServicePrompt, LocksmithSteps,
} from "@/components/sections/LocksmithPageSections";

const phoneHref = `tel:${siteContent.business.phoneE164}`;
const hasPhone = siteContent.business.phone !== "PHONE_NUMBER_PLACEHOLDER";

const whatsappMessage = "Hi, I'd like a quote for auto locksmith help.\n\nService needed:\nVehicle make, model and year:\nPostcode / area:";
const whatsappUrl = `https://wa.me/${siteContent.business.whatsappNumber}?text=${encodeURIComponent(whatsappMessage)}`;

const homeHeroBenefits = [
  "Damage-free vehicle entry",
  "Compatibility checked before booking",
  "No call-out fee",
];

const homeHeroPhotos = [
  { src: "/images/job2.png", alt: "Mishkah unlocking a black car", position: "object-top" },
  { src: "/images/hero-key-white-car.webp", alt: "Car key fob held in front of a white car", position: "object-bottom" },
  { src: "/images/hero-key-beige-car.webp", alt: "Car key fob held in front of a beige car", position: "object-bottom" },
  { src: "/images/job7.png", alt: "Mishkah working on a driver's door lock", position: "object-center" },
];

function HomeHeroIntro() {
  return (
    <div className="grid content-center items-center gap-5 bg-[#171C22] px-4 pt-6 pb-2 sm:px-8 sm:pb-3 md:grid-cols-[minmax(0,47%)_minmax(0,1fr)] md:pt-8 lg:px-6 lg:pb-8 xl:gap-6 xl:px-9">
      <div>
        <p className="mb-2 text-sm font-semibold text-[#E2EAF5]">Based in Guildford</p>
        <h1 className="font-extrabold leading-[1.02] tracking-tight text-[#63ABFF] [font-size:clamp(2rem,9.5vw,3.75rem)] md:[font-size:clamp(2rem,5.5vw,3.75rem)] lg:[font-size:clamp(2rem,3.35vw,3.75rem)]">
          <span className="block">Mobile Auto</span>{" "}
          <span className="block">Locksmith</span>{" "}
          <span className="block">Across Surrey</span>
        </h1>
        <p className="mt-4 max-w-sm text-base leading-snug text-[#E2EAF5]">
          We come to you for vehicle lockouts, spare keys and replacement keys.
        </p>
        <div className="mt-4 w-fit rounded-lg border border-[#63ABFF]/25 bg-[#141D29]/90 px-3 py-2.5 sm:mt-5 sm:px-4">
          <p className="text-sm font-bold text-[#A4CDFF]">Clear quotes before we travel</p>
          <ul className="mt-2 grid gap-1.5">
            {homeHeroBenefits.map((benefit) => (
              <li key={benefit} className="flex items-start gap-2 text-sm leading-tight text-white">
                <CheckCircle aria-hidden="true" size={15} className="mt-px shrink-0 text-[#63ABFF]" />
                {benefit}
              </li>
            ))}
          </ul>
        </div>
        <div className="mt-2 w-fit empty:hidden"><OpenIndicator /></div>
      </div>
      <div className="grid gap-3">
        <a
          href="#instant-quote"
          onClick={(event) => {
            if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
            const quote = document.getElementById("instant-quote");
            if (!quote) return;
            event.preventDefault();
            quote.focus({ preventScroll: true });
            quote.scrollIntoView({
              behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
            });
          }}
          className="inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-[#1677FF] px-4 py-2.5 text-base font-bold text-[#171C22] transition-colors hover:bg-[#589FFF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A4CDFF]"
          data-testid="button-instant-quote-hero"
        >
          <Search aria-hidden="true" size={18} />
          Get instant quote
        </a>
        <div className="grid aspect-[4/3] w-full grid-cols-2 grid-rows-2 gap-1 overflow-hidden rounded-xl md:aspect-square" data-testid="home-hero-collage">
          {homeHeroPhotos.map(({ src, alt, position }) => (
            <div key={src} className="relative min-h-0">
              <Image
                src={src}
                alt={alt}
                fill
                sizes="(min-width: 1024px) 16vw, (min-width: 768px) 25vw, calc(50vw - 1rem)"
                className={`object-cover ${position}`}
                loading="eager"
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

const homeFaqs = [
  {
    q: "Can you help if I am locked out of my car?",
    a: "Yes. Vehicle lockout is our core service. Call with your location and vehicle details and we will confirm availability, give you a clear quote and an estimated arrival time before we set off.",
  },
  {
    q: "Can you make a spare or replacement car key?",
    a: "We offer spare and replacement key services for supported vehicles. Call with your vehicle make, model, year and whether you still have a working key and we will confirm whether we can help.",
  },
  {
    q: "Can you help if I have lost all my car keys?",
    a: "All-keys-lost work depends on the vehicle make, model and year. Call us with those details and your location and we will confirm whether we can assist.",
  },
  {
    q: "What details do you need when I call?",
    a: "Your current location, the vehicle make, model and year, and a description of the situation — for example, keys locked inside, need a spare key, or all keys lost.",
  },
  {
    q: "Do you need proof that I own the vehicle?",
    a: "Yes. We ask for proof of ownership or entitlement to access the vehicle before any work begins.",
  },
  {
    q: "How is the price confirmed?",
    a: "We confirm a clear price before travelling to you. The cost depends on your location, vehicle and the service needed. There are no hidden charges.",
  },
  {
    q: "Which areas do you cover?",
    a: "We cover Guildford and the wider Surrey area. Call with your location and postcode and we will confirm immediately.",
  },
];

export default function HomePage() {
  return (
    <PageLayout
      meta={{
        title: "Car Locksmith in Guildford & Surrey | Mish Auto Locksmiths",
        description:
          "Locked out, need a spare car key or lost all your keys? Mobile car locksmith services across Guildford and surrounding Surrey. Call for availability, a clear price and a clear ETA.",
        canonical: `${siteContent.seo.siteUrl}/`,
        ogTitle: "Car Locksmith in Guildford & Surrey | Mish Auto Locksmiths",
        ogDescription:
          "Locked out, need a spare car key or lost all your keys? Mobile car locksmith services across Guildford and Surrey.",
      }}
    >
      <LocksmithHero
        intro={<HomeHeroIntro />}
        quote={<HomeInstantQuote />}
        phoneHref={phoneHref}
        whatsappHref={whatsappUrl}
        analyticsSource="homepage-hero"
        photoLabel="Mobile auto locksmith work"
      />

      <LocksmithServicePrompt
        testId="section-spare-key-prompt"
        title="Need a Spare Car Key?"
        description="If you already have a working key, check compatibility and get a quote for a spare."
        href="/spare-car-key"
        label="Find a Spare Car Key"
      />

      <LocksmithSteps
        title="How It Works"
        steps={[
          { title: "Tell Us What You Need", desc: "Choose a service for an online quote or call with your location and vehicle details." },
          { title: "Price and Availability Confirmed", desc: "We confirm your quote and give you an estimated arrival time or arrange an appointment." },
          { title: "We Come to You", desc: "We attend with the right equipment for the service you need, where the job is supported." },
        ]}
        note="We ask for proof of ownership or entitlement to access the vehicle before work begins."
      />

      <ServiceCoverageSection
        title="Based in Guildford, Serving Surrey"
        description="We provide mobile car locksmith help across Surrey and nearby areas. We’ll confirm availability and ETA before we set off."
        onAreasClick={() => trackEvent("homepage_areas_click")}
      >
        <LockoutCoverageCheck phoneHref={phoneHref} quoteHref="#instant-quote" />
      </ServiceCoverageSection>

      <LocksmithBenefits benefits={[
        "Clear pricing before travel",
        "Mobile across Surrey",
        "Damage-free vehicle entry",
        "Compatibility checked before booking",
      ]} />

      <LocksmithFaqs questions={homeFaqs} title="Car Locksmith Questions" testId="section-faq" />

      <LocksmithActionCard
        testId="section-final-cta"
        title="Need Car Locksmith Help?"
        description="Call with your location and vehicle details, or choose your service for an online quote."
      >
        <div className="flex flex-wrap justify-center gap-3">
          <CallLink
            href={phoneHref}
            onClick={() => trackCallClick("homepage-final")}
            className="inline-flex min-h-14 items-center justify-center gap-3 rounded bg-[#1677FF] px-7 py-4 text-lg font-bold text-[#171C22] transition-colors hover:bg-[#0D63DA]"
            data-testid="button-call-final"
          >
            <Phone size={20} />
            {hasPhone ? `Call Now — ${siteContent.business.phone}` : "Call Now"}
          </CallLink>
          <a href="#instant-quote" className="inline-flex min-h-14 items-center justify-center rounded bg-[#1677FF] px-7 py-4 text-lg font-bold text-[#171C22] transition-colors hover:bg-[#0D63DA]" data-testid="button-instant-quote-final">
            Get instant quote
          </a>
        </div>
      </LocksmithActionCard>
    </PageLayout>
  );
}
