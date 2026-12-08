"use client";

import { useState } from "react";
import { formatVehicleYears } from "@/lib/key-records";
import { findVehicleCatalogueOption, normaliseVehicleName, vehicleCatalogueOptions } from "@/lib/vehicle-catalogue";

const pageSize = 25;
const searchableVehicles = vehicleCatalogueOptions.map((vehicle) => ({
  vehicle,
  name: normaliseVehicleName(`${vehicle.make} ${vehicle.model} ${vehicle.generation}`),
}));

export default function VehicleCatalogueTable({ initialVehicleId }: { initialVehicleId: string }) {
  const initialVehicle = findVehicleCatalogueOption(initialVehicleId);
  const [search, setSearch] = useState(initialVehicle ? `${initialVehicle.make} ${initialVehicle.model}` : "");
  const [selectedVehicleId, setSelectedVehicleId] = useState(initialVehicle?.id ?? "");
  const [page, setPage] = useState(1);

  const terms = search.trim().split(/\s+/);
  const yearIndex = terms.findLastIndex((term) => /^(?:19|20)\d{2}$/.test(term));
  const year = yearIndex === -1 ? null : Number(terms[yearIndex]);
  const nameTerms = terms.filter((_, index) => index !== yearIndex).map(normaliseVehicleName).filter(Boolean);
  const matches = searchableVehicles.filter(({ name, vehicle }) => {
    if (selectedVehicleId) return vehicle.id === selectedVehicleId;
    return nameTerms.every((term) => name.includes(term))
      && (year === null || normaliseVehicleName(vehicle.model).includes(String(year))
        || (vehicle.yearFrom <= year && (vehicle.yearTo === null || year <= vehicle.yearTo)));
  });
  const start = (page - 1) * pageSize;
  const end = Math.min(start + pageSize, matches.length);

  return (
    <section aria-label="Vehicle catalogue" className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-200 p-4 sm:px-6">
        <label htmlFor="vehicle-catalogue-search" className="block text-sm font-bold">Search vehicles</label>
        <input
          id="vehicle-catalogue-search"
          type="search"
          placeholder="Make, model or year"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setSelectedVehicleId("");
            setPage(1);
          }}
          className="mt-2 min-h-11 w-full max-w-md rounded-lg border border-slate-300 px-3 text-base focus-visible:outline-2 focus-visible:outline-blue-600"
        />
      </div>

      {matches.length ? (
        <table aria-label="Vehicles by make, model and year" className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-slate-700">
            <tr>
              <th scope="col" className="px-3 py-3 sm:px-6">Make</th>
              <th scope="col" className="px-3 py-3">Model</th>
              <th scope="col" className="px-3 py-3 sm:px-6">Year</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {matches.slice(start, end).map(({ vehicle }) => (
              <tr key={vehicle.id}>
                <td className="px-3 py-3 sm:px-6">{vehicle.make}</td>
                <td className="px-3 py-3 font-semibold">{vehicle.model}</td>
                <td className="whitespace-nowrap px-3 py-3 tabular-nums sm:px-6">
                  {formatVehicleYears(vehicle.yearFrom, vehicle.yearTo)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : <p role="status" className="p-4 text-sm text-slate-600 sm:px-6">No matching vehicles.</p>}

      {matches.length > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 p-4 text-sm sm:px-6">
          <p aria-live="polite" className="text-slate-600">{start + 1}–{end} of {matches.length} vehicles</p>
          {matches.length > pageSize ? (
            <nav aria-label="Vehicle catalogue pages" className="flex gap-2">
              <button type="button" disabled={page === 1} onClick={() => setPage(page - 1)} className="min-h-11 rounded-lg border px-3 font-semibold disabled:opacity-40">Previous</button>
              <button type="button" disabled={end === matches.length} onClick={() => setPage(page + 1)} className="min-h-11 rounded-lg border px-3 font-semibold disabled:opacity-40">Next</button>
            </nav>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
