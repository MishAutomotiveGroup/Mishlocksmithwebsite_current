"use client";

import { useCallAvailabilityStatus } from "@/components/contact/CallAvailability";
import { siteContent } from "@/content/siteContent";

export default function ClosedQuoteNotice({ className }: { className: string }) {
  const { reason } = useCallAvailabilityStatus();
  if (reason !== "outside_hours" && reason !== "manual_closed") return null;

  return (
    <p role="status" className={className}>
      <strong>We’re currently closed.</strong>
      {siteContent.business.whatsappEnabled && siteContent.business.whatsappNumber
        ? reason === "manual_closed"
          ? " Message us on WhatsApp and we’ll respond when we reopen."
          : " Message us on WhatsApp and we’ll respond tomorrow."
        : null}
    </p>
  );
}
