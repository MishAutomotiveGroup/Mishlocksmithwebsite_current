"use client";

import { Search } from "lucide-react";
import type { ComponentProps } from "react";
import { Link, useLocation } from "wouter";
import { useCallAvailability } from "@/components/contact/CallAvailability";

export function QuotePageLink(props: Pick<ComponentProps<"a">, "children" | "className" | "aria-label"> & { "data-testid"?: string }) {
  const [location] = useLocation();
  const href = location === "/vehicle-lockout" || location === "/spare-car-key"
    ? location
    : "/services";

  return (
    <Link
      {...props}
      href={href}
      onClick={(event) => {
        if (location === href) {
          event.preventDefault();
          window.scrollTo(0, 0);
        }
      }}
    />
  );
}

export default function InstantQuoteLink({ className, label = "Instant quote", testId }: { className: string; label?: string; testId?: string }) {
  const callAvailable = useCallAvailability();
  if (callAvailable) return null;
  return <QuotePageLink className={className} data-testid={testId}><Search size={20} aria-hidden="true" />{label}</QuotePageLink>;
}
