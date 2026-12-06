"use client";

import { useMemo, useState } from "react";
import { ExternalLink } from "lucide-react";
import { carKeyHelperUrl } from "@/lib/car-key-helper";
import { formatPrice, formatVehicleYears } from "@/lib/key-records";
import { allKeysLostSurchargePence } from "@/lib/spare-key-pricing";
import { findVehicleCatalogueOption, normaliseVehicleName, vehicleCatalogueOptions } from "@/lib/vehicle-catalogue";

const pageSize = 25;
const searchableVehicles = vehicleCatalogueOptions.map((vehicle) => ({
  vehicle,
  name: normaliseVehicleName(`${vehicle.make} ${vehicle.model} ${vehicle.generation}`),
}));

export default function VehiclePriceDatabase({
  initialVehicleId,
  prices,
}: {
  initialVehicleId: string;
  prices: { vehicleId: string; pricePence: number }[] | null;
}) {
  const initialVehicle = findVehicleCatalogueOption(initialVehicleId);
  const [search, setSearch] = useState(initialVehicle ? `${initialVehicle.make} ${initialVehicle.model} ${initialVehicle.generation}`.trim() : "");
  const [selectedVehicleId, setSelectedVehicleId] = useState(initialVehicle?.id ?? "");
  const [page, setPage] = useState(1);
  const priceByVehicle = useMemo(() => new Map(prices?.map(({ vehicleId, pricePence }) => [vehicleId, pricePence])), [prices]);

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
    <section aria-label="Vehicle guide prices" className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-200 p-4 sm:px-6">
        <label htmlFor="vehicle-price-search" className="block text-sm font-bold">Search vehicles</label>
        <input
          id="vehicle-price-search"
          type="search"
          placeholder="Make, model, generation or year"
          value={search}
          onChange={(event) => { setSearch(event.target.value); setSelectedVehicleId(""); setPage(1); }}
          className="mt-2 min-h-11 w-full max-w-md rounded-lg border border-slate-300 px-3 text-base focus-visible:outline-2 focus-visible:outline-blue-600"
        />
        {prices === null ? <p role="alert" className="mt-3 text-sm font-semibold text-red-700">Guide prices are unavailable. Refresh to try again.</p> : null}
      </div>

      {matches.length ? (
        <div className="overflow-x-auto">
          <table aria-label="Key guide prices by vehicle generation" className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-slate-700">
              <tr>
                <th scope="col" className="px-3 py-3 sm:px-6">Vehicle generation</th>
                <th scope="col" className="px-3 py-3">Spare key</th>
                <th scope="col" className="px-3 py-3">All keys lost</th>
                <th scope="col" className="px-3 py-3 sm:px-6">Car Key Helper</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {matches.slice(start, end).map(({ vehicle }) => {
                const price = priceByVehicle.get(vehicle.id) ?? null;
                const lostPrice = price === null ? null : price + allKeysLostSurchargePence;
                const vehicleName = `${vehicle.make} ${vehicle.model}`;
                const years = formatVehicleYears(vehicle.yearFrom, vehicle.yearTo);
                const generation = [vehicle.generation, years].filter(Boolean).join(" · ");
                const helperYear = year !== null && year >= vehicle.yearFrom && (vehicle.yearTo === null || year <= vehicle.yearTo) ? year : null;
                return (
                  <tr key={vehicle.id}>
                    <th scope="row" className="px-3 py-3 sm:px-6">
                      <span className="block font-extrabold">{vehicleName}</span>
                      <span className="block font-normal text-slate-600">{generation}</span>
                    </th>
                    <td className="whitespace-nowrap px-3 py-3 font-semibold tabular-nums">{prices === null ? "—" : formatPrice(price)}</td>
                    <td className="whitespace-nowrap px-3 py-3 font-semibold tabular-nums">{prices === null ? "—" : formatPrice(lostPrice)}</td>
                    <td className="px-3 py-3 sm:px-6">
                      <a
                        href={carKeyHelperUrl(vehicle, helperYear)}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Open ${vehicleName} ${generation} in Car Key Helper (new tab)`}
                        className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 font-bold text-blue-800 hover:bg-blue-100"
                      >
                        Open <ExternalLink size={15} aria-hidden="true" />
                      </a>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : <p role="status" className="p-4 text-sm text-slate-600 sm:px-6">No matching vehicle generations.</p>}

      {matches.length > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 p-4 text-sm sm:px-6">
          <p aria-live="polite" className="text-slate-600">{start + 1}–{end} of {matches.length} generations</p>
          {matches.length > pageSize ? (
            <nav aria-label="Vehicle price pages" className="flex gap-2">
              <button type="button" disabled={page === 1} onClick={() => setPage(page - 1)} className="min-h-11 rounded-lg border px-3 font-semibold disabled:opacity-40">Previous</button>
              <button type="button" disabled={end === matches.length} onClick={() => setPage(page + 1)} className="min-h-11 rounded-lg border px-3 font-semibold disabled:opacity-40">Next</button>
            </nav>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
