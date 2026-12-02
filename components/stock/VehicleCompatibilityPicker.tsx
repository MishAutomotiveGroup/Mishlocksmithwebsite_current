"use client";

import { useMemo, useState } from "react";
import { Plus, X } from "lucide-react";
import SearchableSelect from "@/components/vehicle-search/SearchableSelect";
import { formatVehicleYears } from "@/lib/key-records";
import type { VehicleCatalogueOption } from "@/lib/vehicle-catalogue";

function label(vehicle: VehicleCatalogueOption) {
  return `${vehicle.make} ${vehicle.model} · ${formatVehicleYears(vehicle.yearFrom, vehicle.yearTo)}${vehicle.generation ? ` (${vehicle.generation})` : ""}`;
}

export default function VehicleCompatibilityPicker({ catalogue, value, onChange, compact = false, showSearch = true, lockedIds = [] }: {
  catalogue: VehicleCatalogueOption[];
  value: string[];
  onChange: (value: string[]) => void;
  compact?: boolean;
  showSearch?: boolean;
  lockedIds?: string[];
}) {
  const [make, setMake] = useState("");
  const [model, setModel] = useState("");
  const [generationId, setGenerationId] = useState("");
  const makes = useMemo(() => [...new Set(catalogue.map((vehicle) => vehicle.make))].sort(), [catalogue]);
  const models = useMemo(() => [...new Set(catalogue.filter((vehicle) => vehicle.make === make).map((vehicle) => vehicle.model))].sort(), [catalogue, make]);
  const generations = useMemo(() => catalogue.filter((vehicle) => vehicle.make === make && vehicle.model === model).sort((a, b) => b.yearFrom - a.yearFrom), [catalogue, make, model]);
  const selected = value.map((id) => catalogue.find((vehicle) => vehicle.id === id)).filter((vehicle): vehicle is VehicleCatalogueOption => Boolean(vehicle));

  function add() {
    if (!generationId || value.includes(generationId)) return;
    onChange([...value, generationId]);
    setGenerationId("");
  }

  return <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
    {showSearch ? <div className={`grid gap-2 ${compact ? "" : "sm:grid-cols-[1fr_1fr_1.25fr_auto]"}`}>
      <SearchableSelect label="Make" value={make} options={makes.map((item) => ({ value: item, label: item }))} placeholder="Select make" variant="light" onChange={(next) => { setMake(next); setModel(""); setGenerationId(""); }}/>
      <SearchableSelect label="Model" value={model} options={models.map((item) => ({ value: item, label: item }))} placeholder="Select model" disabled={!make} variant="light" onChange={(next) => { setModel(next); setGenerationId(""); }}/>
      <SearchableSelect label="Generation" value={generationId} options={generations.map((vehicle) => ({ value: vehicle.id, label: `${formatVehicleYears(vehicle.yearFrom, vehicle.yearTo)}${vehicle.generation ? ` (${vehicle.generation})` : ""}` }))} placeholder="Select generation" disabled={!model} variant="light" onChange={setGenerationId}/>
      <button type="button" disabled={!generationId || value.includes(generationId)} onClick={add} className="mt-auto flex h-11 items-center justify-center gap-1 rounded-xl bg-[#1677FF] px-3 text-sm font-bold text-white disabled:opacity-40"><Plus className="h-4 w-4"/>Add</button>
    </div> : null}
    <div className={`${showSearch ? "mt-3 " : ""}flex flex-wrap gap-2`}>
      {selected.map((vehicle) => <span key={vehicle.id} className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-900">{label(vehicle)}{lockedIds.includes(vehicle.id)?<span className="ml-1 font-semibold text-blue-600">Current key record</span>:<button type="button" aria-label={`Remove ${label(vehicle)}`} onClick={() => onChange(value.filter((id) => id !== vehicle.id))}><X className="h-3.5 w-3.5"/></button>}</span>)}
      {!selected.length ? <p className="text-xs font-semibold text-amber-700">Add at least one compatible generation.</p> : null}
    </div>
  </div>;
}
