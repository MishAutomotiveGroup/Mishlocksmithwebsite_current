import type { Metadata } from "next";
import { redirect } from "next/navigation";
import CallAvailabilityAdmin from "@/components/contact/CallAvailabilityAdmin";
import { getAdminSession } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Calls and Enquiries | Mish Locksmiths", robots: { index: false, follow: false } };

export default async function CallAvailabilityPage() {
  const user = await getAdminSession();
  if (!user) redirect("/admin-login");
  return <CallAvailabilityAdmin adminName={user.displayName} />;
}
