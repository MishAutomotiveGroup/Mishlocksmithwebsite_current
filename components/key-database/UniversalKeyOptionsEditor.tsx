"use client";

import { useCallback, useEffect, useState } from "react";
import { Trash2 } from "lucide-react";

type Item = { id: string; name: string; purchaseUrl: string; quantityOnHand: number; active: boolean; category?: string };
type Supplier = { id: string; name: string; category: "equipment" | "pin"; active: boolean };
type UniversalOption = { stockItemId: string; compatibleIds: string[] };

export default function UniversalKeyOptionsEditor({
  recordId,
  onChange,
}: {
  recordId?: string;
  onChange?: (options: UniversalOption[]) => void;
}) {
  const [items, setItems] = useState<Item[]>([]);
  const [rows, setRows] = useState<UniversalOption[]>([{ stockItemId: "", compatibleIds: [] }]);
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [addingForIndex, setAddingForIndex] = useState<number | null>(null);
  const [newName, setNewName] = useState("");
  const [purchaseUrl, setPurchaseUrl] = useState("");
  const [newQuantity, setNewQuantity] = useState("0");
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [newSupplierIds, setNewSupplierIds] = useState<string[]>([]);
  const [batteries, setBatteries] = useState<Item[]>([]);
  const [batterySelection, setBatterySelection] = useState("");

  const updateRows = useCallback((next: UniversalOption[]) => {
    setRows(next);
    onChange?.(next);
  }, [onChange]);

  const load = useCallback(async () => {
    const [stockResponse, optionsResponse] = await Promise.all([
      fetch("/api/admin/stock", { cache: "no-store" }),
      recordId ? fetch(`/api/admin/key-record-universal-options/${recordId}`, { cache: "no-store" }) : Promise.resolve(null),
    ]);
    const stockData = await stockResponse.json();
    if (stockResponse.ok) {
      setItems((stockData.items ?? []).filter((item: Item) => item.category === "key_remote_universal"));
      setBatteries((stockData.items ?? []).filter((item: Item) => item.category === "battery" && item.active));
      setSuppliers(stockData.suppliers ?? []);
    }
    if (optionsResponse?.ok) {
      const optionsData = await optionsResponse.json();
      updateRows(optionsData.options?.length ? optionsData.options : (optionsData.stockItemIds ?? []).map((stockItemId: string) => ({ stockItemId, compatibleIds: [] })).concat(optionsData.stockItemIds?.length ? [] : [{ stockItemId: "", compatibleIds: [] }]));
    }
  }, [recordId, updateRows]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    const refreshAfterSupplierTab = () => void load();
    window.addEventListener("focus", refreshAfterSupplierTab);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("focus", refreshAfterSupplierTab);
    };
  }, [load]);

  async function addProduct() {
    if (!newName.trim()) return;
    setSaving(true);
    const response = await fetch("/api/admin/stock", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "create_item", category: "key_remote_universal", name: newName.trim(), purchaseUrl, quantityOnHand: Number(newQuantity), supplierIds: newSupplierIds, batterySelection }),
    });
    const data = await response.json();
    setSaving(false);
    if (!response.ok) {
      setMessage(data.error ?? "Unable to add key.");
      return;
    }
    setItems((current) => [...current.filter((item) => item.id !== data.item.id), data.item]);
    const targetIndex = addingForIndex ?? 0;
    updateRows(rows.map((value, index) => index === targetIndex ? { ...value, stockItemId: data.item.id } : value));
    setNewName("");
    setPurchaseUrl("");
    setNewQuantity("0");
    setNewSupplierIds([]);
    setBatterySelection("");
    setAddingForIndex(null);
    setMessage("Universal key added.");
  }

  return (
    <div className="sm:col-span-2 lg:col-span-3">
      <h4 className="text-sm font-extrabold text-slate-800">Possible universal keys</h4>
      <div className="mt-3 space-y-2">
        {rows.map((option, index) => (
          <div key={index} className="rounded-xl border border-slate-200 p-3">
            <div className="flex gap-2">
            <select
              value={addingForIndex === index ? "__add" : option.stockItemId}
              onChange={(event) => {
                if (event.target.value === "__add") { setAddingForIndex(index); return; }
                setAddingForIndex(null);
                updateRows(rows.map((value, position) => position === index ? { ...value, stockItemId: event.target.value } : value));
              }}
              className="min-w-0 flex-1 rounded-xl border bg-white px-3 py-3"
            >
              <option value="">Select universal key</option>
              {items.filter((item) => item.active).map((item) => (
                <option key={item.id} value={item.id}>{item.name} · {item.quantityOnHand} in stock</option>
              ))}
              <option value="__add">+ Add new universal key</option>
            </select>
            {index > 0 ? <button type="button" aria-label="Remove universal key" onClick={() => updateRows(rows.filter((_, position) => position !== index))} className="rounded-xl border px-3 text-red-600"><Trash2 className="h-4 w-4" /></button> : null}
            </div>
            <div className="mt-3">
              <p className="text-xs font-bold text-slate-700">Compatible IDs <span className="font-normal text-slate-500">(optional)</span></p>
              <div className="mt-2 space-y-2">
                {option.compatibleIds.map((compatibleId, idIndex) => (
                  <div key={`${index}-${idIndex}`} className="flex gap-2">
                    <input value={compatibleId} onChange={(event) => updateRows(rows.map((value, position) => position === index ? { ...value, compatibleIds: value.compatibleIds.map((id, current) => current === idIndex ? event.target.value : id) } : value))} placeholder="Enter compatible ID" className="h-10 min-w-0 flex-1 rounded-xl border px-3 text-sm" />
                    <button type="button" aria-label="Remove compatible ID" onClick={() => updateRows(rows.map((value, position) => position === index ? { ...value, compatibleIds: value.compatibleIds.filter((_, current) => current !== idIndex) } : value))} className="rounded-xl border px-3 text-red-600"><Trash2 className="h-4 w-4" /></button>
                  </div>
                ))}
              </div>
              <button type="button" onClick={() => updateRows(rows.map((value, position) => position === index ? { ...value, compatibleIds: [...value.compatibleIds, ""] } : value))} className="mt-2 text-xs font-bold text-blue-700">+ Add compatible ID</button>
            </div>
          </div>
        ))}
      </div>
      {addingForIndex !== null ? (
        <div className="mt-3 space-y-3 rounded-xl border bg-white p-3">
          <input value={newName} onChange={(event) => setNewName(event.target.value)} placeholder="Enter universal key name or code" className="h-10 w-full rounded-xl border px-3" />
          <label className="block text-xs font-bold text-slate-700">Product listing URL (optional)<input type="url" value={purchaseUrl} onChange={(event) => setPurchaseUrl(event.target.value)} placeholder="https://supplier.com/product" className="mt-1 h-10 w-full rounded-xl border px-3 font-normal" /></label>
          <label className="block text-xs font-bold text-slate-700">Current stock<input type="number" min="0" value={newQuantity} onChange={(event) => setNewQuantity(event.target.value)} className="mt-1 h-10 w-full rounded-xl border px-3 font-normal" /></label>
          <label className="block text-xs font-bold text-slate-700">Battery <span className="text-red-600">*</span><select value={batterySelection} onChange={(event) => { if(event.target.value==="__add_battery"){window.open("/stock-control?addCategory=battery","_blank","noopener,noreferrer");return;} setBatterySelection(event.target.value); }} className="mt-1 h-10 w-full rounded-xl border bg-white px-3 font-normal"><option value="">Select battery</option>{batteries.map((battery) => <option key={battery.id} value={battery.id}>{battery.name} · {battery.quantityOnHand} in stock</option>)}<option value="included">Battery included</option><option value="none">No battery required</option><option value="__add_battery">+ Add new battery</option></select></label>
          <div>
            <div className="flex items-center justify-between gap-2"><p className="text-xs font-bold text-slate-700">Possible suppliers</p><a href="/stock-control#suppliers" target="_blank" rel="noreferrer" className="text-xs font-bold text-[#1677FF]">+ Add supplier</a></div>
            <div className="mt-2 max-h-32 space-y-1 overflow-y-auto rounded-lg border p-2">{suppliers.filter((supplier) => supplier.active && supplier.category === "equipment").map((supplier) => <label key={supplier.id} className="flex items-center gap-2 text-xs"><input type="checkbox" checked={newSupplierIds.includes(supplier.id)} onChange={(event) => setNewSupplierIds((current) => event.target.checked ? [...current, supplier.id] : current.filter((id) => id !== supplier.id))} /><span>{supplier.name}</span></label>)}{!suppliers.some((supplier) => supplier.active && supplier.category === "equipment") ? <p className="text-xs text-slate-500">No equipment suppliers added yet.</p> : null}</div>
            <p className="mt-1 text-xs text-slate-500">The list refreshes when you return from Stock and suppliers.</p>
          </div>
          <button type="button" disabled={saving || !newName.trim() || !batterySelection} onClick={addProduct} className="rounded-xl bg-slate-900 px-4 py-3 font-bold text-white disabled:opacity-40">Add new universal key</button>
        </div>
      ) : null}
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" disabled={rows.some((value) => !value.stockItemId)} onClick={() => updateRows([...rows, { stockItemId: "", compatibleIds: [] }])} className="inline-flex items-center gap-1 rounded-xl border px-3 py-2 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-40">
          Add option
        </button>
      </div>
      {message ? <p className="mt-2 text-xs font-semibold text-blue-700">{message}</p> : null}
    </div>
  );
}
