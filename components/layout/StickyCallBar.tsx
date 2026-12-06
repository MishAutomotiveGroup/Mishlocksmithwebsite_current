import { Phone, MessageCircle, Search } from "lucide-react";
import { QuotePageLink } from "@/components/sections/InstantQuoteLink";
import { siteContent } from "@/content/siteContent";
import { trackCallClick, trackWhatsAppClick } from "@/lib/analytics";
import { useCallAvailability } from "@/components/contact/CallAvailability";

const hasPhone = siteContent.business.phone !== "PHONE_NUMBER_PLACEHOLDER";
const phoneHref = hasPhone
  ? `tel:${siteContent.business.phone.replace(/\s/g, "")}`
  : "/contact";

const lockoutWhatsAppMsg =
  "Hi, I need help with a vehicle lockout.\n\nVehicle make:\nVehicle model:\nLocation:\nWhat happened:\n\nIs the key locked inside the vehicle? Yes / No\n\nMy name:\nBest contact number:";
const lockoutWhatsAppHref = siteContent.business.whatsappEnabled
  ? `https://wa.me/${siteContent.business.whatsappNumber}?text=${encodeURIComponent(lockoutWhatsAppMsg)}`
  : "/contact";

interface StickyCallBarProps {
  whatsappHref?: string;
}

const actionClassName = "flex flex-1 items-center justify-center gap-2 rounded px-3 py-3 min-h-[52px] text-sm font-bold transition-colors active:scale-[0.99]";
const primaryClassName = "bg-[#1677FF] text-[#171C22] hover:bg-[#0D63DA]";
const secondaryClassName = "bg-white/10 text-white hover:bg-white/20";

export default function StickyCallBar({ whatsappHref }: StickyCallBarProps) {
  const callAvailable = useCallAvailability();

  return (
    <div
      className="fixed bottom-0 left-0 right-0 z-30 md:hidden bg-[#171C22] border-t border-white/10 py-3 px-4"
      data-testid="sticky-call-bar"
    >
      <div className="flex items-center gap-3">
        {callAvailable && (
          <a
            href={phoneHref}
            onClick={() => trackCallClick(whatsappHref ? "sticky-spare-key" : "sticky")}
            className={`${actionClassName} ${primaryClassName}`}
            data-testid="button-call-sticky"
          >
            <Phone size={18} aria-hidden="true" />
            Call Now
          </a>
        )}
        {!callAvailable && siteContent.business.whatsappEnabled && (
          <a
            href={whatsappHref ?? lockoutWhatsAppHref}
            onClick={() => trackWhatsAppClick(whatsappHref ? "sticky-spare-key" : "sticky-lockout")}
            target="_blank"
            rel="noopener noreferrer"
            className={`${actionClassName} ${secondaryClassName}`}
            data-testid="button-whatsapp-sticky"
          >
            <MessageCircle size={18} aria-hidden="true" />
            WhatsApp
          </a>
        )}
        <QuotePageLink
          className={`${actionClassName} ${callAvailable ? secondaryClassName : primaryClassName}`}
          data-testid="button-instant-quote-sticky"
        >
          <Search size={18} aria-hidden="true" />
          Instant Quote
        </QuotePageLink>
      </div>
    </div>
  );
}
