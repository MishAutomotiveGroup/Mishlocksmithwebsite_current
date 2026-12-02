"use client";

import Link from "next/link";
import { useRef, type ReactNode } from "react";

const adminPages = [
  { href: "/admin", label: "Admin hub" },
  { href: "/key-database", label: "Key database" },
  { href: "/quote-log", label: "Quote log" },
  { href: "/bookings", label: "Booking calendar" },
  { href: "/stock-control", label: "Stock and suppliers" },
  { href: "/call-availability", label: "Calls and enquiries" },
  { href: "/dispatch-availability", label: "Dispatch & Availability" },
];

export default function AdminHeader({
  adminName,
  sectionTitle,
  actions,
}: {
  adminName: string;
  sectionTitle: string;
  actions?: ReactNode;
}) {
  const menuRef = useRef<HTMLDetailsElement>(null);

  async function signOut() {
    await fetch("/api/admin/logout", { method: "POST" });
    window.location.assign("/admin-login");
  }

  function closeMenu() {
    if (menuRef.current) menuRef.current.open = false;
  }

  return (
    <header className="sticky top-0 z-40 border-b-4 border-[#1677FF] bg-[#111820] text-white shadow-lg shadow-slate-950/10">
      <div className="mx-auto flex min-h-16 max-w-7xl items-center justify-between gap-3 px-3 py-3 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-3 sm:gap-4">
          <Link href="/" aria-label="Return to website" className="shrink-0">
            <img src="/mish-locksmiths-on-dark.png" alt="Mish Locksmiths" className="h-6 w-auto sm:h-8" />
          </Link>
          <div className="hidden h-8 w-px bg-slate-700 sm:block" />
          <div className="hidden min-w-0 sm:block">
            <p className="truncate text-sm font-semibold">{sectionTitle}</p>
            <p className="truncate text-xs text-slate-400">Private admin</p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span className="hidden max-w-48 truncate text-xs text-slate-400 lg:block">{adminName}</span>
          {actions}
          <Link href="/admin" className="inline-flex min-h-10 items-center rounded-lg border border-slate-600 bg-slate-800 px-3 text-xs font-extrabold tracking-wide text-white transition hover:border-[#1677FF] hover:bg-slate-700 sm:text-sm">
            HUB HOME
          </Link>
          <details ref={menuRef} className="relative">
            <summary aria-label="Open admin page menu" className="inline-flex min-h-10 cursor-pointer list-none items-center rounded-lg border border-slate-600 bg-slate-800 px-3 text-sm font-bold text-white transition hover:border-[#1677FF] hover:bg-slate-700 [&::-webkit-details-marker]:hidden">
              Menu <span aria-hidden="true" className="ml-2 text-xs">▼</span>
            </summary>
            <nav aria-label="Admin pages" className="absolute right-0 top-full z-50 mt-2 max-h-[min(75vh,30rem)] w-64 overflow-y-auto rounded-xl border border-slate-700 bg-[#111820] p-2 shadow-xl shadow-slate-950/30">
              <p className="px-3 pb-2 pt-2 text-xs font-bold uppercase tracking-wider text-slate-400">Admin pages</p>
              {adminPages.map((page) => (
                <Link key={page.href} href={page.href} onClick={closeMenu} className="block rounded-lg px-3 py-2.5 text-sm font-semibold text-slate-100 transition hover:bg-slate-800 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#1677FF]">
                  {page.label}
                </Link>
              ))}
              <div className="my-2 border-t border-slate-700" />
              <button type="button" onClick={() => void signOut()} className="w-full rounded-lg px-3 py-2.5 text-left text-sm font-semibold text-red-200 transition hover:bg-red-950/50 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-red-400">
                Log out
              </button>
            </nav>
          </details>
        </div>
      </div>
      <div className="border-t border-slate-700/80 px-3 py-2 text-sm font-bold text-slate-200 sm:hidden">{sectionTitle}</div>
    </header>
  );
}
