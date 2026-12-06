import { useRef } from "react";
import { QuotePageLink } from "@/components/sections/InstantQuoteLink";
import { Phone, CheckCircle } from "lucide-react";
import PageLayout from "@/components/layout/PageLayout";
import ServiceCoverageSection from "@/components/sections/ServiceCoverageSection";
import { CallLink } from "@/components/contact/CallAvailability";
import { siteContent } from "@/content/siteContent";
import { trackCallClick } from "@/lib/analytics";
import VehicleLockoutQuote, { type VehicleLockoutQuoteHandle } from "@/components/booking/VehicleLockoutQuote";
import LockoutCoverageCheck from "@/components/booking/LockoutCoverageCheck";
import LocksmithHero from "@/components/sections/LocksmithHero";
import {
  LocksmithActionCard, LocksmithBenefits, LocksmithFaqs, LocksmithPhotos, LocksmithServicePrompt, LocksmithSteps,
} from "@/components/sections/LocksmithPageSections";

const hasPhone = siteContent.business.phone !== "PHONE_NUMBER_PLACEHOLDER";
const phoneHref = hasPhone
  ? `tel:${siteContent.business.phoneE164}`
  : "/contact";

// Pre-filled WhatsApp messages
const urgentMsg = encodeURIComponent(
  "Hi, I need help with a vehicle lockout.\n\nVehicle make:\nVehicle model:\nLocation:\nWhat happened:\n\nIs the key locked inside the vehicle? Yes / No\n\nMy name:\nBest contact number:"
);
const waBase = `https://wa.me/${siteContent.business.whatsappNumber}`;
const urgentWhatsAppHref = `${waBase}?text=${urgentMsg}`;

const pageFaqs = [
  {
    q: "What information should I have ready when I call?",
    a: "Your current location, the make and model of your vehicle, and a brief description of the situation — for example, whether keys are locked inside or you cannot open the car at all.",
  },
  {
    q: "Can you help if my keys are locked inside the car?",
    a: "Yes. Keys locked inside the vehicle is one of the main situations we assist with. Call us to confirm and we will give you a clear quote and estimated arrival time.",
  },
  {
    q: "How much does vehicle entry cost?",
    a: "The lockout-only price depends on the drive from dispatch and the time you enquire. If you also need a key, the total includes the price of a key for your vehicle.",
  },
  {
    q: "Which areas do you cover?",
    a: `We are based in ${siteContent.business.baseArea} and cover locations across Surrey, including ${siteContent.business.coverageAreas.slice(0, 6).join(", ")} and surrounding areas. Call with your postcode and we will confirm availability.`,
  },
];

export default function VehicleLockoutPage() {
  const quoteRef = useRef<VehicleLockoutQuoteHandle>(null);

  return (
    <PageLayout
      meta={{
        title: "Car Lockout Surrey | Mobile Vehicle Entry Guildford",
        description:
          "Locked out of your car in Surrey? Mish Auto Locksmiths provides mobile vehicle entry across Guildford and surrounding areas. Call for an immediate quote and a clear ETA.",
        canonical: `${siteContent.seo.siteUrl}/vehicle-lockout`,
        ogTitle: "Car Lockout Surrey — Mish Auto Locksmiths",
        ogDescription:
          "Locked out of your car in Surrey? Mobile vehicle entry across Guildford and surrounding areas. Call for a clear quote before dispatch.",
      }}
    >
      <LocksmithHero
        title="Locked Out of Your Car?"
        alternateService={{
          href: "/spare-car-key",
          question: "Looking for a spare car key instead?",
          label: "Click here to visit our spare car key page",
        }}
        highlight={<>We can unlock your vehicle <br />with no damage.</>}
        description="Fast, professional vehicle entry across Surrey."
        benefits={[
          <>Immediate non-destructive<br />vehicle entry</>,
          "Clear ETA before we travel",
          "Local mobile auto locksmith",
        ]}
        quote={<VehicleLockoutQuote ref={quoteRef} />}
        phoneHref={phoneHref}
        whatsappHref={urgentWhatsAppHref}
        analyticsSource="lockout-hero"
      />

      <LocksmithPhotos label="Vehicle entry photos" />

      <LocksmithServicePrompt
        testId="section-spare-key-prompt"
        title="Looking for a spare key instead?"
        description="If you already have a working key and need a spare, visit our Spare Car Key page to find out more."
        href="/spare-car-key"
        label="Visit our Spare Car Key page"
      />

      <LocksmithSteps
        title="What Happens When You Call"
        steps={[
          { title: "Tell us your vehicle and location or quote reference number" },
          { title: "We confirm availability and ETA" },
          { title: "Vehicle Entry", desc: "We arrive on site and get you back in as quickly as possible." },
        ]}
        note="We may need to confirm you are entitled to access the vehicle before entry."
      />

      <ServiceCoverageSection
        title="Mobile Vehicle Entry Across Surrey"
        description="Based in Guildford, we provide mobile vehicle lockout help across Surrey and nearby areas. We’ll confirm availability and ETA before we set off."
      >
        <LockoutCoverageCheck phoneHref={phoneHref} onGetQuote={(location) => quoteRef.current?.prefillLocation(location)} />
      </ServiceCoverageSection>

      <LocksmithBenefits benefits={[
        "Clear pricing before dispatch",
        "Mobile across Surrey",
        "Non-destructive entry methods",
        "No Call-Out Fee",
      ]} />

      <LocksmithFaqs questions={pageFaqs} />

      <LocksmithActionCard
        testId="section-cta-vehicle-lockout-final"
        title="Locked Out Now?"
        description="Call Mish Auto Locksmiths for an immediate quote and a clear ETA. Mobile vehicle entry across Surrey."
      >
        <CallLink
          href={phoneHref}
          onClick={() => trackCallClick("lockout-final")}
          className="inline-flex items-center justify-center gap-3 px-7 py-4 bg-[#1677FF] text-[#171C22] font-bold text-lg rounded hover:bg-[#0D63DA] transition-colors min-h-[56px] mb-6"
          data-testid="button-call-final"
        >
          <Phone size={20} />
          {hasPhone ? `Call Now — ${siteContent.business.phone}` : "Call Now"}
        </CallLink>
        <QuotePageLink className="mb-6 inline-flex min-h-14 items-center justify-center gap-3 rounded bg-[#1677FF] px-7 py-4 text-lg font-bold text-[#171C22] hover:bg-[#0D63DA]" data-testid="button-instant-quote-lockout-final">Get instant quote</QuotePageLink>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 sm:gap-6">
          {["Estimated arrival time", "Clear quote before dispatch", "Immediate dispatch if available"].map(pt => (
            <span key={pt} className="inline-flex items-center gap-1.5 text-xs text-white/55">
              <CheckCircle size={13} className="text-[#1677FF] shrink-0" />
              {pt}
            </span>
          ))}
        </div>
      </LocksmithActionCard>
    </PageLayout>
  );
}
