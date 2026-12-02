export type RememberedBooking = { id: string; reference: string };

const STORAGE_KEY = "mish-customer-bookings";

export function getRememberedBookings(): RememberedBooking[] {
  if (typeof window === "undefined") return [];
  try {
    const value = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "[]") as unknown;
    if (!Array.isArray(value)) return [];
    return value.filter((item): item is RememberedBooking => Boolean(
      item && typeof item === "object"
      && typeof (item as RememberedBooking).id === "string"
      && typeof (item as RememberedBooking).reference === "string",
    ));
  } catch {
    return [];
  }
}

export function rememberBooking(booking: RememberedBooking) {
  if (typeof window === "undefined") return;
  const bookings = [booking, ...getRememberedBookings().filter((item) => item.id !== booking.id)].slice(0, 10);
  try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(bookings)); } catch { /* Private browsing can disable storage. */ }
}
