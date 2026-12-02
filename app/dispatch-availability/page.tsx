import type { Metadata } from "next";
import { redirect } from "next/navigation";
import DispatchAvailabilityAdmin from "@/components/booking/DispatchAvailabilityAdmin";
import { getAdminSession } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Dispatch & Availability | Mish Locksmiths", robots: { index: false, follow: false } };
export default async function DispatchAvailabilityPage() { const user = await getAdminSession(); if (!user) redirect("/admin-login"); return <DispatchAvailabilityAdmin adminName={user.displayName}/>; }
