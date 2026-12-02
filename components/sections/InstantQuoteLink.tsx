"use client";

import { Search } from "lucide-react";
import { useCallAvailability } from "@/components/contact/CallAvailability";

export default function InstantQuoteLink({ className, label = "Instant quote", testId }: { className: string; label?: string; testId?: string }) {
  const callAvailable = useCallAvailability();
  if (callAvailable) return null;
  return <a href="/#instant-quote" className={className} data-testid={testId}><Search size={20} />{label}</a>;
}
