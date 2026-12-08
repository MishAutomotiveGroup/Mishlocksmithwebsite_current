"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition, type FormEvent } from "react";

type StockItem = { id: string; name: string; quantityOnHand: number };
type StockItemFormProps = { item: StockItem; category?: never } | { category: string; item?: never };

const inputClass = "mt-1 block min-h-10 w-full rounded-lg border bg-white px-2.5 text-sm";

export default function StockItemForm({ category, item }: StockItemFormProps) {
  const router = useRouter();
  const id = useId();
  const [saving, setSaving] = useState(false);
  const [refreshing, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<{ message: string; error?: boolean }>();
  const busy = saving || refreshing;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const values = new FormData(form);
    const quantityOnHand = Number(values.get("quantity"));
    const name = String(values.get("name") ?? "").trim();
    if (!item && !name) {
      setFeedback({ message: "Enter an item name.", error: true });
      return;
    }

    setSaving(true);
    setFeedback(undefined);
    try {
      const payload = item
        ? { action: "adjust_item", itemId: item.id, quantityOnHand, expectedQuantity: item.quantityOnHand }
        : { action: "create_item", category, name, quantityOnHand };
      const response = await fetch("/api/admin/stock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (response.status === 401) {
        router.push("/admin-login");
        return;
      }
      if (response.status === 409) {
        setFeedback({ message: "The quantity changed. Check the current stock and try again.", error: true });
        startTransition(() => router.refresh());
        return;
      }
      if (!response.ok) throw new Error("Unable to save stock. Try again.");
      if (!item && response.status === 200) {
        setFeedback({ message: "An item with this name already exists in this category.", error: true });
      } else {
        if (!item) form.reset();
        setFeedback({ message: item ? "Quantity saved." : "Item added." });
      }
      startTransition(() => router.refresh());
    } catch {
      setFeedback({ message: "Unable to save stock. Try again.", error: true });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save}>
      {item && <p id={`${id}-name`} className="font-semibold text-slate-900">{item.name}</p>}
      <fieldset disabled={busy} className="flex flex-wrap items-end gap-2 disabled:opacity-60">
        {!item && (
          <label className="min-w-36 flex-1 text-sm font-medium text-slate-700">
            Item name
            <input name="name" required className={inputClass} />
          </label>
        )}
        <label className="w-24 text-sm font-medium text-slate-700" htmlFor={`${id}-quantity`} id={`${id}-quantity-label`}>
          On hand
          <input
            key={item?.quantityOnHand}
            id={`${id}-quantity`}
            aria-labelledby={item ? `${id}-name ${id}-quantity-label` : undefined}
            name="quantity"
            type="number"
            min={0}
            max={2147483647}
            step={1}
            defaultValue={Math.max(0, item?.quantityOnHand ?? 0)}
            required
            className={inputClass}
          />
        </label>
        <button type="submit" className="min-h-10 rounded-lg bg-[#0D63DA] px-3 text-sm font-bold text-white hover:bg-blue-800">
          {saving ? "Saving…" : item ? "Save quantity" : "Add item"}
        </button>
      </fieldset>
      {feedback && (
        <p role={feedback.error ? "alert" : "status"} className={`mt-2 text-sm ${feedback.error ? "text-red-700" : "text-green-800"}`}>
          {feedback.message}
        </p>
      )}
    </form>
  );
}
