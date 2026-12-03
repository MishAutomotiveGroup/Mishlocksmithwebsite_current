"use client";

import { useCallAvailability } from "@/components/contact/CallAvailability";

export default function OpenIndicator() {
  const available = useCallAvailability();

  if (!available) return null;

  return (
    <div className="flex justify-center pb-3" role="status">
      <span className="inline-flex items-center gap-1.5 rounded-xl border border-green-500/30 bg-[#171C22] px-3 py-1.5 text-xs font-semibold text-green-400">
        <span className="h-2 w-2 shrink-0 rounded-full bg-green-400" aria-hidden="true" />
        Open now
      </span>
    </div>
  );
}
