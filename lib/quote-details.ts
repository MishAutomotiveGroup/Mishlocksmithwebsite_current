import type { LockoutKeySituation, LockoutQuotePrice } from "@/lib/lockout-pricing";

export type QuoteDetails = {
  registration?: string;
  exactYear?: number;
  address?: string;
  postcode?: string;
  keySituation?: LockoutKeySituation;
  prices?: LockoutQuotePrice[];
  pricePence?: number | null;
};

export function quoteRegistration(input: unknown) {
  const registration = typeof input === "string" ? input.trim().toUpperCase() : "";
  return /^[A-Z0-9]{2,10}$/.test(registration) ? registration : undefined;
}

export function quoteServiceLabel(serviceType: string) {
  if (serviceType === "vehicle_lockout") return "Vehicle lockout";
  return serviceType === "all_keys_lost" ? "All keys lost" : "Spare car key";
}

export function quoteVehicleYear(quote: { year: number; yearTo: number | null; details: QuoteDetails | null }) {
  if (quote.details?.exactYear) return String(quote.details.exactYear);
  return quote.yearTo && quote.yearTo !== quote.year ? `${quote.year}–${quote.yearTo}` : String(quote.year);
}
