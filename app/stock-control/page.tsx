import type { Metadata } from "next";
import { redirect } from "next/navigation";
import StockControlAdmin from "@/components/stock/StockControlAdmin";
import { getAdminSession } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Stock and Suppliers | Mish Locksmiths", robots: { index:false, follow:false } };
export default async function StockControlPage() { const user=await getAdminSession(); if(!user) redirect("/admin-login"); return <StockControlAdmin adminName={user.displayName}/>; }
