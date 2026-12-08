import { Phone, MessageCircle } from "lucide-react";
import PageLayout from "@/components/layout/PageLayout";
import ServiceCoverageSection from "@/components/sections/ServiceCoverageSection";
import LockoutCoverageCheck from "@/components/booking/LockoutCoverageCheck";
import { CallLink } from "@/components/contact/CallAvailability";
import StickyCallBar from "@/components/layout/StickyCallBar";
import VehicleQuoteSearch from "@/components/sections/VehicleQuoteSearch";
import { siteContent } from "@/content/siteContent";
import { trackCallClick, trackWhatsAppClick } from "@/lib/analytics";
import LocksmithHero from "@/components/sections/LocksmithHero";
import {
  LocksmithActionCard, LocksmithBenefits, LocksmithFaqs, LocksmithServicePrompt, LocksmithSteps,
} from "@/components/sections/LocksmithPageSections";

const phoneHref = `tel:${siteContent.business.phoneE164}`;

const pageFaqs = [
  {
    q: "Do I need a working key?",
    a: "Choose Yes for a spare key or No if you’ve lost all your keys. We’ll confirm availability before you book.",
  },
  {
    q: "Can you make remote keys?",
    a: "We can help with many remote key jobs, but support depends on the vehicle, key type and available stock. Send your vehicle details and we'll check before booking.",
  },
  {
    q: "How much does a spare car key cost?",
    a: "Pricing depends on the vehicle, key type and programming requirements. We'll confirm the exact price before booking.",
  },
  {
    q: "Do you cover my area?",
    a: "We operate from Guildford and cover many areas across Surrey and nearby locations. Send your location and we'll confirm availability.",
  },
];

const spareKeyMessage = [
    "Hi, I'd like a quote for a spare car key.",
    "",
    "Vehicle make:",
    "Vehicle model:",
    "Year:",
    "Vehicle registration:",
    "Postcode / area:",
    "",
    "Do you have a working original key? Yes / No",
    "",
    "Any additional information:",
    "",
    "My name:",
  ].join("\n");
const whatsappUrl = `https://wa.me/${siteContent.business.whatsappNumber}?text=${encodeURIComponent(spareKeyMessage)}`;

export default function SpareCarKeyPage() {
  return (
    <PageLayout
      meta={{
        title: "Spare Car Key Surrey | Mobile Auto Locksmith",
        description:
          "Need a spare car key in Surrey? Mobile spare car key service from Guildford. Send your vehicle details to get a quote before we attend.",
        canonical: `${siteContent.seo.siteUrl}/spare-car-key`,
        ogTitle: "Spare Car Key Surrey | Mish Auto Locksmiths",
        ogDescription:
          "Mobile spare car key service across Surrey. Send your vehicle details for a quote before dispatch.",
      }}
      stickyBar={<StickyCallBar whatsappHref={whatsappUrl} />}
    >
      <LocksmithHero
        title="Need a Spare Car Key?"
        alternateService={{
          href: "/vehicle-lockout",
          question: "Locked out of your car?",
          label: "Get a vehicle entry quote",
        }}
        highlight="Mobile spare key service across Surrey."
        description="Find a spare key for your vehicle and check the price before booking."
        benefits={[
          "Compatibility checked before booking",
          "Remote and transponder keys",
          "Mobile key cutting and programming",
        ]}
        quoteBackdrop="dark"
        quote={
          <section id="spare-key-quote" aria-labelledby="spare-key-quote-heading" className="scroll-mt-24">
            <VehicleQuoteSearch />
          </section>
        }
        phoneHref={phoneHref}
        whatsappHref={whatsappUrl}
        analyticsSource="spare-key-hero"
        photoLabel="Mobile auto locksmith work"
        featuredPhotos={[
          { src: "/images/hero-key-white-car.webp", alt: "Car key fob held in front of a white car" },
          { src: "/images/hero-key-beige-car.webp", alt: "Car key fob held in front of a beige car" },
        ]}
      />

      <LocksmithServicePrompt
        testId="section-lockout-prompt"
        title="Locked Out Instead?"
        description="Need immediate vehicle entry? Get a quote for non-destructive vehicle entry across Surrey."
        href="/vehicle-lockout"
        label="Visit Vehicle Lockout Page"
      />

      <LocksmithSteps
        title="What Happens Next"
        steps={[
          { title: "Enter Your Vehicle Details", desc: "Enter your registration or choose your vehicle by make, model and year." },
          { title: "Calculate Your Quote", desc: "Tell us whether you have a working key and where the vehicle is located to see your price." },
          { title: "Book a Mobile Appointment", desc: "We arrange a convenient time and location to cut and programme your key." },
        ]}
        note="We’ll confirm key availability and coverage for your location before you book."
      />

      <ServiceCoverageSection
        title="Mobile Spare Key Service Across Surrey"
        description="Based in Guildford, we provide mobile spare car key services across Surrey and nearby areas. Send your location and vehicle details and we'll confirm availability."
      >
        <LockoutCoverageCheck phoneHref={phoneHref} quoteHref="#spare-key-quote" />
      </ServiceCoverageSection>

      <LocksmithBenefits benefits={[
        "Compatibility checked before booking",
        "Clear pricing before booking",
        "Mobile service across Surrey",
        "Remote and transponder programming for compatible vehicles",
      ]} />

      <LocksmithFaqs questions={pageFaqs} testId="section-faq" />

      <LocksmithActionCard
        testId="section-cta-final"
        title="Ready to Get a Quote?"
        description="Search for your vehicle online, or send us your vehicle details on WhatsApp and we’ll check compatibility."
      >
        <div id="quote" className="flex flex-wrap justify-center gap-3 scroll-mt-24">
          <CallLink
            href={phoneHref}
            onClick={() => trackCallClick("spare-key-final")}
            className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded bg-[#1677FF] px-6 py-3 font-bold text-[#171C22] transition-colors hover:bg-[#0D63DA]"
            data-testid="button-call-final"
          >
            <Phone size={18} /> Call Now
          </CallLink>
          <a href="#spare-key-quote" className="inline-flex min-h-[52px] items-center justify-center rounded bg-[#1677FF] px-6 py-3 font-bold text-[#171C22] transition-colors hover:bg-[#0D63DA]" data-testid="button-instant-quote-spare-final">
            Get instant quote
          </a>
          {siteContent.business.whatsappEnabled && (
            <a
              href={whatsappUrl}
              onClick={() => trackWhatsAppClick("spare-key-final")}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded border border-white/25 px-6 py-3 font-semibold text-white transition-colors hover:border-white/55"
              data-testid="button-whatsapp-final"
            >
              <MessageCircle size={18} /> WhatsApp Quote
            </a>
          )}
        </div>
      </LocksmithActionCard>
    </PageLayout>
  );
}
