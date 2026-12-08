import type { Metadata } from "next";
import { redirect } from "next/navigation";
import AdminHeader from "@/components/key-database/AdminHeader";
import VehiclePriceDatabase from "@/components/key-database/VehiclePriceDatabase";
import otofixCoverage from "@/content/otofix-im1-coverage.json";
import keySpecifications from "@/content/vehicle-key-specifications.json";
import { getAdminSession } from "@/lib/admin-auth";
import { listSpareKeyGuidePrices } from "@/lib/spare-key-guide-server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Key Database | Mish Locksmiths",
  robots: { index: false, follow: false },
};

export default async function KeyDatabasePage({
  searchParams,
}: {
  searchParams: Promise<{ vehicle?: string; record?: string }>;
}) {
  const user = await getAdminSession();
  if (!user) redirect("/admin-login");
  const { vehicle = "", record = "" } = await searchParams;
  if (record) redirect(`/key-records?record=${encodeURIComponent(record)}`);

  let prices: Awaited<ReturnType<typeof listSpareKeyGuidePrices>> | null = null;
  try {
    prices = await listSpareKeyGuidePrices();
  } catch (error) {
    console.error("Unable to load vehicle guide prices", error);
  }

  return (
    <div className="min-h-screen bg-[#edf2f7] text-slate-900">
      <AdminHeader adminName={user.displayName} sectionTitle="Key database" />
      <main className="mx-auto max-w-[96rem] px-4 py-8 sm:px-6">
        <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">Key database</h1>
        <p className="mt-2 text-sm text-slate-600">Guide prices, key specifications and programming coverage by vehicle generation</p>
        <VehiclePriceDatabase
          key={vehicle}
          initialVehicleId={vehicle}
          prices={prices}
          coverage={otofixCoverage}
          keySpecifications={keySpecifications}
        />
      </main>
    </div>
  );
}
