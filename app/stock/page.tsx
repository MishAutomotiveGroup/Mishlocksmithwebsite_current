import { and, asc, inArray, sql } from "drizzle-orm";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import AdminHeader from "@/components/key-database/AdminHeader";
import StockItemForm from "@/components/stock/StockItemForm";
import { getDb } from "@/db";
import { stockItems } from "@/db/schema";
import { getAdminSession } from "@/lib/admin-auth";

const categories = [
  { id: "lishi", label: "Lishis" },
  { id: "key_blank", label: "Blank Blades" },
];

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Stock | Mish Locksmiths",
  robots: { index: false, follow: false },
};

async function listStock() {
  return getDb()
    .select({ id: stockItems.id, category: stockItems.category, name: stockItems.name, quantityOnHand: stockItems.quantityOnHand })
    .from(stockItems)
    // The inventory database can store this flag as either an integer or a boolean.
    .where(and(sql`${stockItems.active}::boolean`, inArray(stockItems.category, categories.map(({ id }) => id))))
    .orderBy(asc(stockItems.name), asc(stockItems.id));
}

export default async function StockPage() {
  const user = await getAdminSession();
  if (!user) redirect("/admin-login");

  let items: Awaited<ReturnType<typeof listStock>> | null = null;
  try {
    items = await listStock();
  } catch (error) {
    console.error("Unable to load admin stock", error);
  }

  return (
    <div className="admin-shell">
      <AdminHeader adminName={user.displayName} sectionTitle="Stock" />
      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
        <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">Stock</h1>
        {items === null ? (
          <p role="alert" className="mt-6 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-900">
            Unable to load stock. Reload the page to try again.
          </p>
        ) : (
          <div className="mt-6 grid gap-5 md:grid-cols-2 md:items-start">
            {categories.map(({ id, label }) => {
              const categoryItems = items.filter((item) => item.category === id);
              return (
                <section key={id} aria-labelledby={id} className="rounded-2xl border border-slate-300 bg-white p-4 sm:p-5">
                  <h2 id={id} className="text-xl font-extrabold">{label}</h2>
                  {categoryItems.length ? (
                    <ul className="mt-3 divide-y divide-slate-200">
                      {categoryItems.map((item) => (
                        <li key={item.id} className="py-3">
                          <StockItemForm item={item} />
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-3 text-sm text-slate-600">No items added yet.</p>
                  )}
                  <div className="mt-4 border-t border-slate-200 pt-4">
                    <StockItemForm category={id} />
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
