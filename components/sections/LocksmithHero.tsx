import type { ComponentProps, ReactNode } from "react";
import { ArrowRight, CheckCircle, MessageCircle, Phone } from "lucide-react";
import { Link } from "wouter";
import { CallLink } from "@/components/contact/CallAvailability";
import OpenIndicator from "@/components/sections/OpenIndicator";
import PhotoCollage from "@/components/sections/PhotoCollage";
import { siteContent } from "@/content/siteContent";
import { trackCallClick, trackWhatsAppClick } from "@/lib/analytics";

type LocksmithHeroProps = {
  quote: ReactNode;
  quoteBackdrop?: "light" | "dark";
  phoneHref: string;
  whatsappHref: string;
  analyticsSource: string;
  photoLabel?: string;
  featuredPhotos?: ComponentProps<typeof PhotoCollage>["featuredPhotos"];
} & (
  | { intro: ReactNode; title?: never; alternateService?: never; highlight?: never; description?: never; benefits?: never }
  | {
      intro?: never;
      title: string;
      alternateService?: { href: string; question: string; label: string };
      highlight: ReactNode;
      description: string;
      benefits: ReactNode[];
    }
);

export default function LocksmithHero({
  intro, title, alternateService, highlight, description, benefits, quote,
  phoneHref, whatsappHref, analyticsSource, photoLabel, featuredPhotos, quoteBackdrop = "light",
}: LocksmithHeroProps) {
  const hasPhone = siteContent.business.phone !== "PHONE_NUMBER_PLACEHOLDER";
  const lightQuoteBackdrop = quoteBackdrop === "light";
  const lightDesktopPanel = lightQuoteBackdrop && !intro;

  return (
    <section className="bg-[#171C22] text-white" data-testid="section-hero">
      <div className="relative overflow-hidden lg:grid lg:grid-cols-[minmax(0,60%)_minmax(0,40%)]">
        {intro ?? (
          <div className="relative lg:min-h-[calc(100svh-var(--site-header-height))] lg:self-start">
              <div
                className="pointer-events-none absolute inset-y-0 right-0 w-[64%] min-[360px]:w-[70%] md:w-[60%] md:max-w-[900px]"
                aria-hidden="true"
                style={{
                  WebkitMaskImage: "linear-gradient(to right, transparent 0%, rgba(0,0,0,0.6) 25%, black 55%)",
                  maskImage: "linear-gradient(to right, transparent 0%, rgba(0,0,0,0.6) 25%, black 55%)",
                  background: "black",
                }}
              >
                <img src="/images/technician-hero.png" alt="" className="w-full h-full object-cover object-[center_18%] md:object-[center_34%]" loading="eager" fetchPriority="high" decoding="sync" />
              </div>
              <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 hidden h-32 bg-linear-to-b from-transparent to-[#171C22] lg:block" />
              <div className="block md:hidden absolute inset-0 pointer-events-none" aria-hidden="true" style={{ background: "linear-gradient(to right, rgba(0,0,0,0.75) 0%, rgba(0,0,0,0.35) 45%, transparent 70%)" }} />
              <div className="absolute inset-0 hidden pointer-events-none md:block lg:hidden" aria-hidden="true" style={{ background: "linear-gradient(to right, #171C22 30%, rgba(23,28,34,0.8) 50%, rgba(23,28,34,0.5) 62%, transparent 80%)" }} />

            <div className="relative z-10 mx-auto max-w-[1150px] px-4 md:px-6 lg:mx-0 lg:pl-6 lg:pr-0">
              <div className="flex min-h-[400px] flex-col pt-7 md:max-w-[55%] md:pt-10 lg:max-w-[51%] lg:pb-6">
                <h1 className="mb-1 text-4xl font-bold leading-tight text-white sm:text-5xl lg:text-4xl xl:text-5xl">
                  {title}
                </h1>

                {alternateService && (
                  <Link
                    href={alternateService.href}
                    className="group mb-2 w-fit max-w-[54%] rounded-sm py-1 text-xs leading-snug text-[#b6bec8] text-shadow-sm text-shadow-black transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-offset-4 sm:text-sm md:max-w-full"
                  >
                    <span className="block text-pretty font-medium">{alternateService.question}</span>{" "}
                    <span className="block text-pretty underline-offset-2 group-hover:underline group-focus-visible:underline">
                      {alternateService.label} <ArrowRight aria-hidden="true" className="inline size-[0.85em] align-[-0.08em]" />
                    </span>
                  </Link>
                )}

                <p className="mb-1 w-fit text-xs leading-snug font-semibold text-[#1677FF] min-[400px]:text-sm">
                  {highlight}
                </p>

                <div className="max-w-[54%] md:max-w-none">
                  <p className="text-white/60 text-xs md:text-sm leading-relaxed mb-3">{description}</p>
                  <ul className="mb-4 flex flex-col gap-[6.5px]">
                    {benefits?.map((label, index) => (
                      <li key={index} className="inline-flex items-start gap-1.5 text-[11px] text-white/80">
                        <CheckCircle size={10} aria-hidden="true" className="text-[#1677FF] shrink-0 mt-[1px]" />
                        {label}
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="mt-auto"><OpenIndicator /></div>
              </div>
            </div>
          </div>
        )}

        <div className={`relative z-10 mx-auto max-w-[1150px] px-4 md:px-6 lg:mx-0 lg:max-w-none ${intro ? "lg:overflow-hidden" : ""} ${lightDesktopPanel ? "lg:bg-[#F4F6F8]" : ""}`}>
          <div className={`pb-4 lg:mx-auto lg:max-w-lg ${intro ? "md:mx-auto md:max-w-xl" : "md:max-w-[55%]"}`}>
            <div className={`relative isolate mb-4 ${intro ? "py-7 sm:py-9" : "py-5 sm:py-7 lg:pb-0 lg:pt-8"}`}>
              {lightQuoteBackdrop && (
                <div aria-hidden="true" className={`absolute inset-y-0 -inset-x-[100vw] -z-10 bg-[#F4F6F8] ${lightDesktopPanel ? "lg:hidden" : ""}`} />
              )}
              {quote}
            </div>
            <CallLink
              href={phoneHref}
              onClick={() => trackCallClick(analyticsSource)}
              className="flex flex-col items-center justify-center w-full px-6 py-4 bg-[#1677FF] text-[#171C22] font-bold text-lg rounded-lg hover:bg-[#0D63DA] transition-colors min-h-[64px] mb-3"
              data-testid="button-call-hero"
            >
              <span className="flex items-center gap-2.5"><Phone size={22} /> Call Now</span>
              {hasPhone && (
                <span className="text-[#171C22]/60 font-normal text-sm mt-0.5">{siteContent.business.phone}</span>
              )}
            </CallLink>

            {siteContent.business.whatsappEnabled && (
              <a
                href={whatsappHref}
                onClick={() => trackWhatsAppClick(analyticsSource)}
                target="_blank"
                rel="noopener noreferrer"
                className={`mb-6 flex min-h-[50px] w-full items-center justify-center gap-2 rounded-lg border border-white/25 px-5 py-3.5 text-center text-sm font-semibold text-white transition-colors hover:border-white/55 lg:mx-auto lg:w-fit ${lightDesktopPanel ? "lg:border-[#171C22]/25 lg:bg-white lg:text-[#171C22] lg:hover:border-[#171C22]/55" : ""}`}
                data-testid="button-whatsapp-hero"
              >
                <MessageCircle size={18} /> Message us on WhatsApp
              </a>
            )}
          </div>
        </div>
      </div>
      {photoLabel && (
        <section aria-label={photoLabel} className="px-4 pb-8 pt-16 lg:pb-10 lg:pt-24" data-testid="section-photo-collage">
          <div className="mx-auto lg:w-[70%]">
            <PhotoCollage featuredPhotos={featuredPhotos} />
          </div>
        </section>
      )}
    </section>
  );
}
