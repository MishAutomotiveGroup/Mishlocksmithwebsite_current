import Link from "next/link";
import AdminHeader from "@/components/key-database/AdminHeader";

const tools = [
  { href: "/key-database", number: "01", title: "Key database", description: "Find vehicles, review possible keys and manage complete key records." },
  { href: "/quote-log", number: "02", title: "Quote log", description: "Review customer searches, vehicle details and match results." },
  { href: "/bookings", number: "03", title: "Booking calendar", description: "Set working hours, block time and manage appointments." },
  { href: "/stock-control", number: "04", title: "Stock and suppliers", description: "Log restocks, view inventory and manage supplier delivery options." },
  { href: "/call-availability", number: "05", title: "Calls and enquiries", description: "Control call availability and review customer enquiries." },
  { href: "/dispatch-availability", number: "06", title: "Dispatch & Availability", description: "Set the operating base, live location, travel buffer and bookable hours." },
];

export default function AdminHub({ adminName }: { adminName: string }) {
  return (
    <main className="admin-shell">
      <AdminHeader adminName={adminName} sectionTitle="Admin hub" />

      <section className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
        <p className="text-sm font-semibold uppercase tracking-[0.16em] text-[#1677FF]">Internal tools</p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">Admin hub</h1>
        <p className="mt-3 max-w-2xl text-base leading-6 text-slate-600">Choose the area you want to manage.</p>

        <div className="mt-7 overflow-hidden rounded-2xl border border-slate-300 bg-white shadow-sm">
          {tools.map((tool) => <Link key={tool.href} href={tool.href} className="group grid grid-cols-[3.25rem_minmax(0,1fr)] border-b border-slate-200 last:border-b-0 hover:bg-blue-50/70 focus-visible:bg-blue-50 focus-visible:outline-none sm:grid-cols-[4rem_minmax(0,1fr)]">
            <span className="flex items-center justify-center border-r border-slate-200 bg-[#111820] text-sm font-extrabold tracking-wider text-[#70adff]">{tool.number}</span>
            <span className="min-w-0 px-4 py-4 sm:px-5 sm:py-5"><span className="block text-lg font-extrabold text-slate-950 group-hover:text-[#0D63DA]">{tool.title}</span><span className="mt-1 block text-sm leading-5 text-slate-600">{tool.description}</span></span>
          </Link>)}
        </div>
      </section>
    </main>
  );
}
