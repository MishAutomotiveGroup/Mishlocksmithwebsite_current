export type PublicCallAvailability = {
  available: boolean;
  reason: "available" | "outside_hours" | null;
  closesAt: string | null;
};
