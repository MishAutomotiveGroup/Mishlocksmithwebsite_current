"use client";

import { useCallAvailabilityStatus } from "@/components/contact/CallAvailability";

export default function OpenIndicator() {
  const { available, reason } = useCallAvailabilityStatus();
  if (!available && reason !== "manual_closed") return null;

  return (
    <div className="flex justify-center pb-3" role="status">
      <span className={`inline-flex items-center gap-1.5 rounded-xl border bg-[#171C22] px-3 py-1.5 text-xs font-semibold ${available ? "border-green-500/30 text-green-400" : "border-amber-500/30 text-amber-300"}`}>
        <span className="h-2 w-2 shrink-0 rounded-full bg-current" aria-hidden="true" />
        {available ? "Open now" : "Closed"}
      </span>
    </div>
  );
}
