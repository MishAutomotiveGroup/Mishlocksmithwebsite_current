import "server-only";

import { getDb } from "@/db";
import { bookings, quoteSearches } from "@/db/schema";
import { sql } from "drizzle-orm";
import type { QuoteDetails } from "@/lib/quote-details";

export async function createQuoteReference(quote: Omit<typeof quoteSearches.$inferInsert, "id" | "createdAt" | "referenceNumber">) {
  return getDb().transaction(async (tx) => {
    // Key quotes and lockout quotes draw from the same pool of four-digit references.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('mish.quote_searches.reference_number'))`);
    const quotes = await tx.select({ referenceNumber: quoteSearches.referenceNumber }).from(quoteSearches);
    const bookingRows = await tx.select({ referenceNumber: bookings.referenceNumber }).from(bookings);
    const used = new Set([...quotes, ...bookingRows].flatMap(({ referenceNumber }) =>
      referenceNumber !== null && referenceNumber >= 1000 && referenceNumber <= 9999 ? [referenceNumber] : [],
    ));
    const available = 9000 - used.size;
    if (available === 0) throw new Error("All quote reference numbers have been used.");

    let target = crypto.getRandomValues(new Uint32Array(1))[0] % available;
    let referenceNumber = 1000;
    for (; referenceNumber <= 9999; referenceNumber += 1) {
      if (used.has(referenceNumber)) continue;
      if (target === 0) break;
      target -= 1;
    }

    await tx.insert(quoteSearches).values({ ...quote, createdAt: new Date().toISOString(), referenceNumber });
    return referenceNumber;
  });
}

export function createLockoutReference(
  vehicle: { make: string; model: string; year: number; generation: string },
  details?: QuoteDetails & { hasWorkingKey: boolean; resultStatus: "matched" | "manual_check" },
) {
  const { hasWorkingKey = false, resultStatus = "matched", ...answers } = details ?? {};
  return createQuoteReference({
    ...vehicle,
    generation: vehicle.generation || null,
    serviceType: "vehicle_lockout",
    hasWorkingKey,
    resultStatus,
    details: details ? answers : null,
    sourcePage: "vehicle-lockout",
  });
}
