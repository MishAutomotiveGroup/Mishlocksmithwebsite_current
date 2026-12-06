import { ukDateString, ukLocalToUtc } from "./booking-time";

export const LOCKOUT_PRICING = {
  basePence: 9000,
  travelThresholdMinutes: 30,
  travelSurchargePence: 1000,
  eveningThreshold: "20:00",
  eveningSurchargePence: 1000,
  spareKeyLockoutShare: 0.5,
  allKeysLostSurchargePence: 5000,
} as const;

export const LOCKOUT_SERVICE_LABELS = {
  lockout: "Lockout only",
  spare_key: "Lockout + spare key",
  all_keys_lost: "All keys lost",
} as const;

export type LockoutKeySituation = "locked_inside" | "lost";
export type LockoutQuotePrice = {
  service: keyof typeof LOCKOUT_SERVICE_LABELS;
  pricePence: number | null;
};

export function lockoutPricePence(driveSeconds: number, enquiredAt: Date) {
  const policy = LOCKOUT_PRICING;
  const eveningCutoff = ukLocalToUtc(ukDateString(enquiredAt), policy.eveningThreshold);
  return policy.basePence
    + (driveSeconds > policy.travelThresholdMinutes * 60 ? policy.travelSurchargePence : 0)
    + (enquiredAt > eveningCutoff ? policy.eveningSurchargePence : 0);
}

export function lockoutQuotePrices(situation: LockoutKeySituation, lockout: number, spareKey: number | null): LockoutQuotePrice[] {
  if (situation === "lost") {
    return [{
      service: "all_keys_lost",
      pricePence: spareKey === null ? null : spareKey + lockout + LOCKOUT_PRICING.allKeysLostSurchargePence,
    }];
  }
  return [
    { service: "lockout", pricePence: lockout },
    {
      service: "spare_key",
      pricePence: spareKey === null ? null : spareKey + Math.round(lockout * LOCKOUT_PRICING.spareKeyLockoutShare),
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
