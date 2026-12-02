import type { Metadata } from "next";
import { redirect } from "next/navigation";
import BookingCalendarAdmin from "@/components/booking/BookingCalendarAdmin";
import { getAdminSession } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Booking Calendar | Mish Locksmiths", robots: { index: false, follow: false } };
export default async function BookingsPage() { const user = await getAdminSession(); if (!user) redirect("/admin-login"); return <BookingCalendarAdmin adminName={user.displayName} />; }
