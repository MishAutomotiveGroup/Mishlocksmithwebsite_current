import { ukDateString, ukLocalToUtc } from "./booking-time";

export type LockoutPricing = {
  basePence: number;
  travelSurchargePence: number;
  eveningSurchargePence: number;
  spareKeyLockoutBasisPoints: number;
  allKeysLostSurchargePence: number;
};

export const DEFAULT_LOCKOUT_PRICING: LockoutPricing = {
  basePence: 9000,
  travelSurchargePence: 1000,
  eveningSurchargePence: 1000,
  spareKeyLockoutBasisPoints: 5000,
  allKeysLostSurchargePence: 5000,
};

export const LOCKOUT_PRICING = {
  travelThresholdMinutes: 30,
  eveningThreshold: "20:00",
  additionalKeyShare: 0.6,
} as const;

export const LOCKOUT_PRICING_FIELDS = {
  basePence: { label: "Base lockout price", unit: "£", max: 1_000_000 },
  travelSurchargePence: { label: `Drive over ${LOCKOUT_PRICING.travelThresholdMinutes} minutes`, unit: "£", max: 1_000_000 },
  eveningSurchargePence: { label: `Enquiry after ${LOCKOUT_PRICING.eveningThreshold} UK time`, unit: "£", max: 1_000_000 },
  spareKeyLockoutBasisPoints: { label: "Lockout + spare key", unit: "%", max: 100 },
  allKeysLostSurchargePence: { label: "All keys lost surcharge", unit: "£", max: 1_000_000 },
} satisfies Record<keyof LockoutPricing, { label: string; unit: string; max: number }>;

export const LOCKOUT_PRICING_KEYS = Object.keys(LOCKOUT_PRICING_FIELDS) as (keyof LockoutPricing)[];

export const LOCKOUT_SERVICE_LABELS = {
  lockout: "Lockout only",
  spare_key: "Lockout + spare key",
  all_keys_lost: "All keys lost",
  additional_key: "Each additional key",
} as const;

export type LockoutKeySituation = "locked_inside" | "lost";
export type LockoutQuotePrice = {
  service: keyof typeof LOCKOUT_SERVICE_LABELS;
  pricePence: number | null;
};

export function lockoutPricePence(driveSeconds: number, enquiredAt: Date, pricing = DEFAULT_LOCKOUT_PRICING) {
  const eveningCutoff = ukLocalToUtc(ukDateString(enquiredAt), LOCKOUT_PRICING.eveningThreshold);
  return pricing.basePence
    + (driveSeconds > LOCKOUT_PRICING.travelThresholdMinutes * 60 ? pricing.travelSurchargePence : 0)
    + (enquiredAt > eveningCutoff ? pricing.eveningSurchargePence : 0);
}

export function lockoutQuotePrices(situation: LockoutKeySituation, lockout: number, spareKey: number | null, pricing = DEFAULT_LOCKOUT_PRICING): LockoutQuotePrice[] {
  if (situation === "lost") {
    const prices: LockoutQuotePrice[] = [{
      service: "all_keys_lost",
      pricePence: spareKey === null ? null : spareKey + lockout + pricing.allKeysLostSurchargePence,
    }];
    if (spareKey !== null) {
      prices.push({ service: "additional_key", pricePence: Math.round(spareKey * LOCKOUT_PRICING.additionalKeyShare) });
    }
    return prices;
  }
  return [
    { service: "lockout", pricePence: lockout },
    {
      service: "spare_key",
      pricePence: spareKey === null ? null : spareKey + Math.round(lockout * pricing.spareKeyLockoutBasisPoints / 10_000),
    },
  ];
}

export function formatLockoutPrice(pence: number) {
  return new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: "GBP",
    minimumFractionDigits: pence % 100 === 0 ? 0 : 2,
  }).format(pence / 100);
}
