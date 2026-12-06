import { useState, useEffect } from "react";
import { QuotePageLink } from "@/components/sections/InstantQuoteLink";
import { Link, useLocation } from "wouter";
import { Menu, X, Phone, Search } from "lucide-react";
import { siteContent } from "@/content/siteContent";
import { trackCallClick } from "@/lib/analytics";
import { useCallAvailability } from "@/components/contact/CallAvailability";

const navLinks = [
  { label: "Home", href: "/" },
  { label: "Services", href: "/services" },
  { label: "Vehicle Lockout", href: "/vehicle-lockout" },
  { label: "Spare Car Key", href: "/spare-car-key" },
  { label: "Areas We Cover", href: "/areas-we-cover" },
  { label: "Prices", href: "/pricing" },
  { label: "FAQs", href: "/faqs" },
  { label: "About", href: "/about" },
  { label: "Contact", href: "/contact" },
];

const phone = siteContent.business.phone;
const phoneHref = `tel:${siteContent.business.phoneE164}`;

export default function SiteHeader() {
  const callAvailable = useCallAvailability();
  const [menuOpen, setMenuOpen] = useState(false);
  const [location, navigate] = useLocation();

  const isHome = location === "/" || location === "";

  useEffect(() => {
    if (!menuOpen) return;
    function onScroll() { setMenuOpen(false); }
    const listenerDelay = window.setTimeout(() => {
      window.addEventListener("scroll", onScroll, { passive: true });
    }, 250);
    return () => {
      window.clearTimeout(listenerDelay);
      window.removeEventListener("scroll", onScroll);
    };
  }, [menuOpen]);

  function handleHashLink(e: React.MouseEvent, href: string) {
    e.preventDefault();
    const id = href.replace("/#", "");
    setMenuOpen(false);
    if (isHome) {
      setTimeout(() => {
        document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
      }, 60);
    } else {
      sessionStorage.setItem("scrollTarget", id);
      navigate("/");
    }
  }

  return (
    <div className="sticky top-0 z-40" data-testid="site-header">

      {/* ── Compact header row ──────────────────────────────────────────── */}
      <header className="bg-[#171C22]">
        <div className="mx-auto flex h-[var(--site-header-height)] max-w-[1150px] items-center gap-2 px-3 lg:max-w-none">

          {/* Logo */}
          <Link
            href="/"
            className="flex h-full min-w-0 flex-1 items-center md:w-[280px] md:flex-none"
            aria-label="Mish Auto Locksmiths — home"
            data-testid="header-logo"
          >
            <img
              src="/logo-on-dark.svg?v=20260905-auto-locksmiths"
              alt="Mish Auto Locksmiths"
              className="block w-full max-w-[210px] md:max-w-[280px] h-auto max-h-[48px] object-contain object-left"
            />
          </Link>

          {/* Spacer */}
          <div className="hidden md:block flex-1" />

          {/* Call — mobile: icon only */}
          {callAvailable ? <a
            href={phoneHref}
            onClick={() => trackCallClick("header")}
            className="md:hidden flex items-center justify-center w-11 h-11 bg-[#1677FF] rounded-lg hover:bg-[#0D63DA] active:scale-95 transition-all shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            aria-label={`Call us on ${phone}`}
            data-testid="button-call-header"
          >
            <Phone size={22} className="text-[#171C22]" />
          </a> : <QuotePageLink className="md:hidden flex items-center justify-center w-11 h-11 bg-[#1677FF] rounded-lg hover:bg-[#0D63DA] active:scale-95 transition-all shrink-0" aria-label="Get an instant quote"><Search size={21} className="text-[#171C22]" /></QuotePageLink>}

          {/* Call — desktop: pill with number */}
          {callAvailable ? <a
            href={phoneHref}
            onClick={() => trackCallClick("header")}
            className="hidden md:inline-flex items-center gap-2 px-4 py-2.5 bg-[#1677FF] rounded-lg hover:bg-[#0D63DA] active:scale-95 transition-all text-[#171C22] font-bold text-sm shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            aria-label={`Call us on ${phone}`}
            data-testid="button-call-header-desktop"
          >
            <Phone size={16} />
            Call Now — {phone}
          </a> : <QuotePageLink className="hidden md:inline-flex items-center gap-2 px-4 py-2.5 bg-[#1677FF] rounded-lg hover:bg-[#0D63DA] text-[#171C22] font-bold text-sm shrink-0"><Search size={16} />Instant quote</QuotePageLink>}

          {/* Hamburger */}
          <button
            onClick={() => setMenuOpen(!menuOpen)}
            className="flex items-center justify-center w-11 h-11 rounded-lg border border-[#1677FF] text-white/60 hover:text-white hover:bg-white/10 active:bg-white/15 transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1677FF]"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
            data-testid="button-menu-toggle"
          >
            {menuOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </header>

      {/* ── Nav drawer ──────────────────────────────────────────────────── */}
      {menuOpen && (
        <div className="absolute left-0 right-0 top-full bg-[#171C22] border-b border-white/10 shadow-xl" data-testid="nav-menu">
          <nav className="max-w-6xl mx-auto px-4 py-2" aria-label="Site navigation">
            {navLinks.map(link =>
              link.href.startsWith("/#") ? (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={e => handleHashLink(e, link.href)}
                  className="flex items-center py-3.5 border-b border-white/10 text-white/80 hover:text-white text-sm font-medium transition-colors last:border-0"
                >
                  {link.label}
                </a>
              ) : (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center py-3.5 border-b border-white/10 text-white/80 hover:text-white text-sm font-medium transition-colors last:border-0"
                  data-testid={`nav-link-${link.href.replace(/\//g, "")}`}
                >
                  {link.label}
                </Link>
              )
            )}

            <Link
              href="/manage-booking"
              onClick={() => setMenuOpen(false)}
              className="my-2 flex min-h-12 items-center justify-center rounded-lg bg-[#1677FF] px-4 py-3 text-sm font-extrabold text-white shadow-sm transition-colors hover:bg-[#0D63DA]"
              data-testid="nav-link-manage-booking"
            >
              Manage Booking
            </Link>

          </nav>
        </div>
      )}

    </div>
  );
}
