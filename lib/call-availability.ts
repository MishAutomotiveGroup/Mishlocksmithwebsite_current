export type PublicCallAvailability = {
  available: boolean;
  reason: "available" | "outside_hours" | "manual_closed" | null;
  closesAt: string | null;
};
