import type { Metadata } from "next";
import { redirect } from "next/navigation";
import QuoteReview from "@/components/key-database/QuoteReview";
import { getAdminSession } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Quote Review | Mish Locksmiths", robots: { index: false, follow: false, nocache: true } };

export default async function QuoteReviewPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await getAdminSession();
  if (!user) redirect("/admin-login");
  const { id } = await params;
  return <QuoteReview adminName={user.displayName} quoteId={id} />;
}
