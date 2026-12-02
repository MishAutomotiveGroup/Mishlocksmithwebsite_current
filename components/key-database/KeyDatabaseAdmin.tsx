"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  Loader2,
  Upload,
  X,
} from "lucide-react";
import {
  emptyKeyRecord,
  formatPrice,
  formatVehicleYears,
  keyFrequencyOptions,
  vehicleMarketOptions,
  type KeyRecordPayload,
  type KeyRecordView,
  type PowerSupplyRequirement,
  type YesNoUnknown,
} from "@/lib/key-records";
import AdminHeader from "@/components/key-database/AdminHeader";
import SearchableSelect from "@/components/vehicle-search/SearchableSelect";
import type { VehicleCatalogueOption } from "@/lib/vehicle-catalogue";
import EquipmentCompatibilityEditor, { type EquipmentCompatibilityPayload } from "@/components/key-database/EquipmentCompatibilityEditor";
import UniversalKeyOptionsEditor from "@/components/key-database/UniversalKeyOptionsEditor";
import { supplierLeadLabel } from "@/lib/booking-options";
import VehicleCompatibilityPicker from "@/components/stock/VehicleCompatibilityPicker";
import KeyProfileSummaryCard from "@/components/key-database/KeyProfileSummaryCard";

type Props = {
  adminName: string;
  initialVehicleId?: string;
  initialRecordId?: string;
};

type PhotoFiles = {
  carPhoto: File | null;
  oemKeyPhoto: File | null;
  universalKeyPhoto: File | null;
  obdLocationPhoto: File | null;
  immobiliserLocationPhoto: File | null;
};

type RemovedPhotos = {
  carPhoto: boolean;
  oemKeyPhoto: boolean;
  universalKeyPhoto: boolean;
  obdLocationPhoto: boolean;
  immobiliserLocationPhoto: boolean;
};

type StockItem = {
  id: string;
  category: string;
  name: string;
  purchaseUrl: string;
  quantityOnHand: number;
  supplierId: string | null;
  active: boolean;
  batteryRequirement: string;
  batteryStockItemId: string | null;
};

type Supplier = { id: string; name: string; category: "equipment" | "pin"; active: boolean; deliveryDays: number; deliveryTime: string; cutoffTime: string };
type ShippingMethod = { id: string; name: string; active: boolean; deliveryBusinessDays: number; arrivalTime: string };
type SupplierShippingLink = { supplierId: string; shippingMethodId: string; cutoffTime: string; active: boolean };
type StockSupplierLink = { stockItemId: string; supplierId: string };
type StockVehicleCompatibility = { stockItemId: string; vehicleGenerationId: string };
type NewStockProductDraft = { category: string; name: string; purchaseUrl: string; quantity: number; supplierIds: string[]; compatibleVehicleIds: string[]; batterySelection: string };
type RegistrationVehicle = { registration: string; make: string; model: string; year: number | null };

function normaliseVehicleWords(value: string) {
  return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function normaliseVehicleMake(value: string) {
  const normalised = normaliseVehicleWords(value).replace(/\s+/g, "");
  if (normalised === "opel" || normalised === "vauxhall") return "vauxhall";
  if (normalised === "kgm" || normalised === "ssangyong") return "kgm";
  if (normalised === "ds" || normalised === "dsautomobiles") return "ds";
  return normalised;
}

function vehicleModelMatches(apiModel: string, catalogueModel: string) {
  const api = normaliseVehicleWords(apiModel);
  const catalogue = normaliseVehicleWords(catalogueModel);
  return api === catalogue || api.startsWith(`${catalogue} `) || catalogue.startsWith(`${api} `);
}

function carKeyHelperSlug(value: string) {
  return normaliseVehicleWords(value).replace(/\s+/g, "-");
}

function carKeyHelperUrl(vehicle: VehicleCatalogueOption, searchedYear?: number | null) {
  const year = searchedYear ?? vehicle.yearFrom;
  return `https://www.carkeyhelper.com/keys/${carKeyHelperSlug(vehicle.make)}/${carKeyHelperSlug(vehicle.model)}/${year}?market=eu`;
}

function clockMinutes(value: string) {
  const match = value.match(/^(\d{2}):(\d{2})$/);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

function ukClockMinutes(date: Date) {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(date);
  const value = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? 0);
  return value("hour") * 60 + value("minute");
}

function fastestDeliveryLabel(item: StockItem, suppliers: Supplier[], methods: ShippingMethod[], shippingLinks: SupplierShippingLink[], stockLinks: StockSupplierLink[]) {
  if (item.quantityOnHand > 0) return null;
  const now = new Date();
  const sunday = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", weekday: "short" }).format(now) === "Sun";
  const linkedIds = stockLinks.filter((link) => link.stockItemId === item.id).map((link) => link.supplierId);
  const supplierIds = linkedIds.length ? linkedIds : item.supplierId ? [item.supplierId] : [];
  const options = supplierIds.flatMap((supplierId) => {
    const supplier = suppliers.find((row) => row.id === supplierId);
    if (!supplier?.active) return [];
    const links = shippingLinks.filter((link) => link.supplierId === supplierId && link.active);
    const modern = links.flatMap((link) => {
      const method = methods.find((row) => row.id === link.shippingMethodId);
      if (!method?.active) return [];
      const cutoff = clockMinutes(link.cutoffTime);
      const missed = sunday || (cutoff !== null && ukClockMinutes(now) >= cutoff);
      return [{ supplierName: supplier.name, methodName: method.name, days: method.deliveryBusinessDays + (missed ? 1 : 0), time: method.arrivalTime }];
    });
    if (modern.length) return modern;
    if (!supplier.deliveryTime) return [];
    const cutoff = clockMinutes(supplier.cutoffTime);
    const missed = sunday || (cutoff !== null && ukClockMinutes(now) >= cutoff);
    return [{ supplierName: supplier.name, methodName: "Standard delivery", days: supplier.deliveryDays + (missed ? 1 : 0), time: supplier.deliveryTime }];
  });
  const fastest = options.sort((a, b) => a.days - b.days || a.time.localeCompare(b.time))[0];
  return fastest ? `${fastest.methodName} from ${fastest.supplierName} — ${supplierLeadLabel(fastest.days, fastest.time)}` : null;
}

const emptyFiles: PhotoFiles = {
  carPhoto: null,
  oemKeyPhoto: null,
  universalKeyPhoto: null,
  obdLocationPhoto: null,
  immobiliserLocationPhoto: null,
};

const emptyRemoved: RemovedPhotos = {
  carPhoto: false,
  oemKeyPhoto: false,
  universalKeyPhoto: false,
  obdLocationPhoto: false,
  immobiliserLocationPhoto: false,
};

function payloadFromRecord(record: KeyRecordView): KeyRecordPayload {
  const payload = { ...record } as KeyRecordPayload & Partial<KeyRecordView>;
  delete payload.id;
  delete payload.carPhotoUrl;
  delete payload.oemKeyPhotoUrl;
  delete payload.universalKeyPhotoUrl;
  delete payload.obdLocationPhotoUrl;
  delete payload.immobiliserLocationPhotoUrl;
  delete payload.createdAt;
  delete payload.updatedAt;
  delete payload.aklCapability;
  delete payload.addKeyCapability;
  delete payload.quoteOptions;
  return payload;
}

async function readApiError(response: Response) {
  try {
    const body = (await response.json()) as { error?: string };
    return body.error ?? "Something went wrong.";
  } catch {
    return "Something went wrong.";
  }
}

function vehicleGenerationLabel(record: Pick<VehicleCatalogueOption, "yearFrom" | "yearTo" | "generation">) {
  const years = formatVehicleYears(record.yearFrom, record.yearTo);
  return record.generation ? `${years} (${record.generation})` : years;
}

function recordMatchesVehicle(record: KeyRecordView, vehicle: VehicleCatalogueOption) {
  return record.make === vehicle.make
    && record.model === vehicle.model
    && record.yearFrom === vehicle.yearFrom
    && (record.yearTo ?? null) === (vehicle.yearTo ?? null)
    && record.generation.trim().toLowerCase() === vehicle.generation.trim().toLowerCase();
}

export default function KeyDatabaseAdmin({ adminName, initialVehicleId = "", initialRecordId = "" }: Props) {
  const [records, setRecords] = useState<KeyRecordView[]>([]);
  const [catalogue, setCatalogue] = useState<VehicleCatalogueOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [catalogueLoading, setCatalogueLoading] = useState(true);
  const [error, setError] = useState("");
  const [catalogueError, setCatalogueError] = useState("");
  const [make, setMake] = useState("");
  const [model, setModel] = useState("");
  const [marketFilter, setMarketFilter] = useState("");
  const [selectedVehicleId, setSelectedVehicleId] = useState(initialVehicleId);
  const [registration, setRegistration] = useState("");
  const [registrationLoading, setRegistrationLoading] = useState(false);
  const [registrationError, setRegistrationError] = useState("");
  const [registrationResult, setRegistrationResult] = useState<RegistrationVehicle | null>(null);
  const [editing, setEditing] = useState<KeyRecordView | null | "new">(null);
  const [newVehicle, setNewVehicle] = useState<VehicleCatalogueOption | null>(null);
  const initialRecordOpened = useRef(false);

  const loadRecords = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/key-records", { cache: "no-store" });
      if (!response.ok) throw new Error(await readApiError(response));
      const body = (await response.json()) as { records: KeyRecordView[] };
      setRecords(body.records);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Unable to load the database.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void fetch("/api/admin/session", { method: "POST" }).then((response) => {
      if (response.status === 401) window.location.assign("/admin-login");
    });
    fetch("/api/key-records", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error(await readApiError(response));
        return response.json() as Promise<{ records: KeyRecordView[] }>;
      })
      .then((body) => {
        if (active) setRecords(body.records);
      })
      .catch((loadError: unknown) => {
        if (active) {
          setError(loadError instanceof Error ? loadError.message : "Unable to load the database.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!initialRecordId || initialRecordOpened.current || !records.length) return;
    initialRecordOpened.current = true;
    const record = records.find((item) => item.id === initialRecordId);
    if (record) setEditing(record);
  }, [initialRecordId, records]);

  useEffect(() => {
    let active = true;
    fetch("/api/key-search-options", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("Unable to load the vehicle catalogue.");
        return response.json() as Promise<{ records: VehicleCatalogueOption[] }>;
      })
      .then((body) => {
        if (active) setCatalogue(body.records);
      })
      .catch((loadError: unknown) => {
        if (active) {
          setCatalogueError(loadError instanceof Error ? loadError.message : "Unable to load the vehicle catalogue.");
        }
      })
      .finally(() => {
        if (active) setCatalogueLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const makes = useMemo(() => (
    [...new Set(catalogue.map((vehicle) => vehicle.make))]
      .sort((a, b) => a.localeCompare(b, "en-GB"))
  ), [catalogue]);
  const models = useMemo(() => (
    [...new Set(catalogue.filter((vehicle) => vehicle.make === make).map((vehicle) => vehicle.model))]
      .sort((a, b) => a.localeCompare(b, "en-GB", { numeric: true }))
  ), [catalogue, make]);
  const generations = useMemo(() => (
    catalogue
      .filter((vehicle) => vehicle.make === make && vehicle.model === model)
      .sort((a, b) => b.yearFrom - a.yearFrom)
  ), [catalogue, make, model]);
  const makeOptions = useMemo(() => makes.map((item) => ({ value: item, label: item })), [makes]);
  const modelOptions = useMemo(() => models.map((item) => ({ value: item, label: item })), [models]);
  const generationOptions = useMemo(() => generations.map((vehicle) => ({
    value: vehicle.id,
    label: vehicleGenerationLabel(vehicle),
  })), [generations]);
  const selectedVehicle = selectedVehicleId
    ? catalogue.find((vehicle) => vehicle.id === selectedVehicleId) ?? null
    : null;
  const selectedVehicleRecords = selectedVehicle
    ? records.filter((record) => recordMatchesVehicle(record, selectedVehicle) && (!marketFilter || record.market === marketFilter))
    : [];
  const hasVehicleFilter = Boolean(registration || make || model || selectedVehicleId || marketFilter);
  useEffect(() => {
    if (!selectedVehicle) return;
    const timer = window.setTimeout(() => {
      setMake(selectedVehicle.make);
      setModel(selectedVehicle.model);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [selectedVehicle]);

  function clearVehicleFilters() {
    setRegistration("");
    setRegistrationError("");
    setRegistrationResult(null);
    setMake("");
    setModel("");
    setSelectedVehicleId("");
    setMarketFilter("");
    window.history.replaceState(null, "", "/key-database");
  }

  async function lookupRegistration() {
    const cleanedRegistration = registration.toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (cleanedRegistration.length < 2 || registrationLoading) {
      setRegistrationError("Enter a valid registration number.");
      return;
    }

    setRegistrationLoading(true);
    setRegistrationError("");
    setRegistrationResult(null);
    setMake("");
    setModel("");
    setSelectedVehicleId("");
    window.history.replaceState(null, "", "/key-database");
    try {
      const response = await fetch("/api/vehicle-registration", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ registration: cleanedRegistration }),
      });
      const body = await response.json() as { vehicle?: RegistrationVehicle; error?: string };
      if (!response.ok || !body.vehicle) throw new Error(body.error || "Registration search failed.");

      const vehicle = body.vehicle;
      setRegistration(vehicle.registration);
      setRegistrationResult(vehicle);
      const matchedMake = makes.find((item) => normaliseVehicleMake(item) === normaliseVehicleMake(vehicle.make)) ?? "";
      const matchedModels = matchedMake
        ? [...new Set(catalogue.filter((item) => item.make === matchedMake).map((item) => item.model))]
        : [];
      const matchedModel = matchedModels.find((item) => vehicleModelMatches(vehicle.model, item)) ?? "";
      const candidates = matchedMake && matchedModel
        ? catalogue.filter((item) => item.make === matchedMake && item.model === matchedModel && (
            vehicle.year === null || (item.yearFrom <= vehicle.year && (item.yearTo ?? new Date().getFullYear() + 1) >= vehicle.year)
          ))
        : [];

      if (!matchedMake || !matchedModel || candidates.length === 0) {
        setRegistrationError(`${vehicle.make} ${vehicle.model}${vehicle.year ? ` (${vehicle.year})` : ""} is not in the vehicle catalogue yet.`);
        return;
      }
      setMake(matchedMake);
      setModel(matchedModel);
      if (candidates.length === 1) {
        setSelectedVehicleId(candidates[0].id);
        window.history.replaceState(null, "", `/key-database?vehicle=${encodeURIComponent(candidates[0].id)}`);
      }
    } catch (lookupError) {
      setRegistrationError(lookupError instanceof Error ? lookupError.message : "We couldn't check that registration right now.");
    } finally {
      setRegistrationLoading(false);
    }
  }

  function startNewRecord(vehicle: VehicleCatalogueOption | null = null) {
    setNewVehicle(vehicle);
    setEditing("new");
  }

  function recordSaved(record: KeyRecordView) {
    setRecords((current) => {
      const without = current.filter((item) => item.id !== record.id);
      return [record, ...without];
    });
    setEditing(null);
    void loadRecords();
  }

  if (editing) {
    return (
      <RecordEditor
        adminName={adminName}
        record={editing === "new" ? null : editing}
        initialVehicle={editing === "new" ? newVehicle : null}
        catalogue={catalogue}
        savedTransponderChips={[...new Set(records.map((item) => item.transponderChip).filter(Boolean))].sort()}
        savedSystems={[...new Set(records.map((item) => item.system).filter(Boolean))].sort()}
        catalogueLoading={catalogueLoading}
        catalogueError={catalogueError}
        onCancel={() => setEditing(null)}
        onSaved={recordSaved}
      />
    );
  }

  return (
    <main className="admin-shell">
      <AdminHeader adminName={adminName} sectionTitle="Key database" />

      <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.16em] text-[#1677FF]">Internal tools</p>
            <h1 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">Vehicle key database</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
              Check programming capability, equipment, stock, suppliers, lead times and prices before accepting a job.
            </p>
          </div>
          <button
            type="button"
            onClick={() => startNewRecord()}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#1677FF] px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#0D63DA]"
          >
            Add key record
          </button>
        </div>

        <div className="mt-8 rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-200 p-4 sm:p-5">
            <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900">Find a vehicle record</h2>
                <p className="mt-1 text-sm text-slate-500">Search or select the make, model, then vehicle generation.</p>
              </div>
              <div className="flex items-center justify-between gap-4 sm:justify-end">
                <p className="text-sm text-slate-500">
                  {catalogue.length} generations listed
                </p>
                {hasVehicleFilter ? (
                  <button
                    type="button"
                    onClick={clearVehicleFilters}
                    className="text-sm font-bold text-[#1677FF] transition hover:text-[#0D63DA]"
                  >
                    Clear filters
                  </button>
                ) : null}
              </div>
            </div>
            {catalogueError ? (
              <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{catalogueError}</div>
            ) : catalogueLoading ? (
              <div className="flex min-h-24 items-center justify-center gap-3 text-sm text-slate-500">
                <Loader2 className="h-5 w-5 animate-spin text-[#1677FF]" /> Loading makes, models and generations…
              </div>
            ) : (
              <div className="space-y-4">
                <div className="rounded-xl border border-blue-100 bg-blue-50/60 p-4 sm:p-5">
                  <label htmlFor="admin-vehicle-registration" className="text-sm font-bold text-slate-900">Search by registration</label>
                  <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                    <input
                      id="admin-vehicle-registration"
                      value={registration}
                      onChange={(event) => {
                        setRegistration(event.target.value.toUpperCase().replace(/[^A-Z0-9 ]/g, "").slice(0, 9));
                        setRegistrationError("");
                        setRegistrationResult(null);
                      }}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          event.preventDefault();
                          void lookupRegistration();
                        }
                      }}
                      inputMode="text"
                      autoComplete="off"
                      spellCheck={false}
                      placeholder="e.g. AB12 CDE"
                      className="h-14 min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-5 text-center text-base font-black uppercase tracking-[0.12em] text-slate-900 outline-none transition placeholder:font-semibold placeholder:tracking-normal placeholder:text-slate-400 focus:border-[#1677FF] focus:ring-2 focus:ring-blue-100"
                    />
                    <button
                      type="button"
                      onClick={() => void lookupRegistration()}
                      disabled={registrationLoading || registration.trim().length < 2}
                      className="inline-flex h-14 items-center justify-center gap-2 rounded-xl bg-[#171C22] px-6 text-sm font-bold text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:bg-slate-300"
                    >
                      {registrationLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                      Find vehicle
                    </button>
                  </div>
                  {registrationError ? <p className="mt-2 text-sm font-semibold text-red-700" role="alert">{registrationError}</p> : null}
                  {registrationResult && !registrationError ? (
                    <p className="mt-2 text-sm font-semibold text-emerald-700" role="status">
                      Found {registrationResult.make} {registrationResult.model}{registrationResult.year ? ` · ${registrationResult.year}` : ""}
                      {!selectedVehicleId ? " — select the exact generation below." : ""}
                    </p>
                  ) : null}
                </div>

                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <SearchableSelect
                  label="1. Make"
                  value={make}
                  options={makeOptions}
                  placeholder="Search or select make"
                  variant="light"
                  onChange={(nextMake) => {
                    setRegistrationResult(null);
                    setMake(nextMake);
                    setModel("");
                    setSelectedVehicleId("");
                    window.history.replaceState(null, "", "/key-database");
                  }}
                />
                <SearchableSelect
                  label="2. Model"
                  value={model}
                  options={modelOptions}
                  placeholder={make ? "Search or select model" : "Select a make first"}
                  disabled={!make}
                  variant="light"
                  onChange={(nextModel) => {
                    setRegistrationResult(null);
                    setModel(nextModel);
                    setSelectedVehicleId("");
                    window.history.replaceState(null, "", "/key-database");
                  }}
                />
                <SearchableSelect
                  label="3. Year and generation"
                  value={selectedVehicleId}
                  options={generationOptions}
                  placeholder={model ? "Search or select year/generation" : "Select a model first"}
                  disabled={!model}
                  variant="light"
                  onChange={(vehicleId) => {
                    setSelectedVehicleId(vehicleId);
                    window.history.replaceState(null, "", `/key-database?vehicle=${encodeURIComponent(vehicleId)}`);
                  }}
                />
                <label className="block text-sm font-bold text-slate-800">4. Market
                  <select value={marketFilter} onChange={(event) => setMarketFilter(event.target.value)} className="mt-2 h-12 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-normal outline-none focus:border-[#1677FF] focus:ring-4 focus:ring-blue-100">
                    <option value="">All markets</option>
                    {vehicleMarketOptions.map((market) => <option key={market} value={market}>{market}</option>)}
                  </select>
                </label>
                </div>
              </div>
            )}
          </div>

          {selectedVehicle ? (
            <InlineGenerationKeys
              vehicle={selectedVehicle}
              records={selectedVehicleRecords}
              loading={loading}
              error={error}
              onRetry={() => void loadRecords()}
              onAdd={() => startNewRecord(selectedVehicle)}
              searchedYear={registrationResult?.year}
            />
          ) : (
            <div className="flex min-h-64 flex-col items-center justify-center border-l-4 border-l-[#1677FF] p-8 text-center">
              <h2 className="text-xl font-bold">Select a vehicle generation</h2>
              <p className="mt-2 max-w-md text-sm leading-6 text-slate-500">
                Choose the make, model and generation above. Its possible keys will appear here without leaving this page.
              </p>
            </div>
          )}
        </div>

        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          <SummaryCard label="Key records" value={String(records.length)} />
          <SummaryCard label="Vehicle generations" value={String(catalogue.length)} />
        </div>
      </section>
    </main>
  );
}

function InlineGenerationKeys({
  vehicle,
  records,
  loading,
  error,
  onRetry,
  onAdd,
  searchedYear,
}: {
  vehicle: VehicleCatalogueOption;
  records: KeyRecordView[];
  loading: boolean;
  error: string;
  onRetry: () => void;
  onAdd: () => void;
  searchedYear?: number | null;
}) {
  return (
    <div>
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 bg-slate-50/70 px-4 py-4 sm:flex-row sm:items-center sm:px-5">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#1677FF]">Selected generation</p>
          <h2 className="mt-1 text-xl font-extrabold text-slate-900">{vehicle.make} {vehicle.model}</h2>
          <p className="mt-1 text-sm font-semibold text-slate-600">{vehicleGenerationLabel(vehicle)}</p>
        </div>
        <div className="flex items-center gap-3">
          <p className="text-sm text-slate-500">{records.length} {records.length === 1 ? "possible key" : "possible keys"}</p>
          <button
            type="button"
            onClick={onAdd}
            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-[#1677FF] px-4 py-2 text-sm font-bold text-white transition hover:bg-[#0D63DA]"
          >
            Add possible key
          </button>
        </div>
      </div>

      {error ? (
        <div className="m-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
          <button type="button" onClick={onRetry} className="ml-2 font-bold underline">Try again</button>
        </div>
      ) : null}
      {loading ? (
        <div className="flex min-h-64 items-center justify-center gap-3 text-sm text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin text-[#1677FF]" /> Loading possible keys…
        </div>
      ) : null}
      {!loading && !error && records.length === 0 ? (
        <div className="flex min-h-64 flex-col items-center justify-center border-l-4 border-l-[#1677FF] p-8 text-center">
          <h2 className="text-xl font-bold">No possible keys saved yet</h2>
          <p className="mt-2 max-w-md text-sm leading-6 text-slate-500">
            Add the first verified key configuration for this generation.
          </p>
          <button
            type="button"
            onClick={onAdd}
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#1677FF] px-5 py-3 text-sm font-bold text-white hover:bg-[#0D63DA]"
          >
            Add first possible key
          </button>
        </div>
      ) : null}
      {!loading && !error && records.length > 0 ? (
        <div className="grid gap-4 p-4 sm:p-5 xl:grid-cols-2">
          {records.map((record) => (
            <KeyProfileSummaryCard
              key={record.id}
              recordId={record.id}
              profileName={record.profileName}
              vehicleLabel={`${record.make} ${record.model} ${formatVehicleYears(record.yearFrom, record.yearTo)}${record.generation ? ` (${record.generation})` : ""} · ${record.market}`}
              oemKeyPhotoUrl={record.oemKeyPhotoUrl}
              options={record.quoteOptions ?? []}
            />
          ))}
        </div>
      ) : null}
      {!loading && !error ? (
        <div className="border-t border-slate-200 bg-slate-50/70 p-4 sm:p-5">
          <a
            href={carKeyHelperUrl(vehicle, searchedYear)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[#1677FF] bg-white px-5 py-2.5 text-sm font-bold text-[#1677FF] transition hover:bg-blue-50"
          >
            Open {vehicle.make} {vehicle.model} on Car Key Helper
          </a>
          <p className="mt-2 text-xs text-slate-500">Opens the selected vehicle year with the UK/European market selected.</p>
        </div>
      ) : null}
    </div>
  );
}

function SummaryCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="border-l-4 border-l-[#1677FF] pl-4">
        <p className="text-2xl font-extrabold">{value}</p>
        <p className="text-xs font-medium text-slate-500">{label}</p>
      </div>
    </div>
  );
}

function RecordEditor({
  adminName,
  record,
  initialVehicle,
  catalogue,
  savedTransponderChips,
  savedSystems,
  catalogueLoading,
  catalogueError,
  onCancel,
  onSaved,
}: {
  adminName: string;
  record: KeyRecordView | null;
  initialVehicle: VehicleCatalogueOption | null;
  catalogue: VehicleCatalogueOption[];
  savedTransponderChips: string[];
  savedSystems: string[];
  catalogueLoading: boolean;
  catalogueError: string;
  onCancel: () => void;
  onSaved: (record: KeyRecordView) => void;
}) {
  const [form, setForm] = useState<KeyRecordPayload>(() => {
    if (record) return payloadFromRecord(record);
    if (!initialVehicle) return { ...emptyKeyRecord };
    return {
      ...emptyKeyRecord,
      make: initialVehicle.make,
      model: initialVehicle.model,
      yearFrom: initialVehicle.yearFrom,
      yearTo: initialVehicle.yearTo,
      generation: initialVehicle.generation,
    };
  });
  const [addingTransponderChip, setAddingTransponderChip] = useState(false);
  const [addingSystem, setAddingSystem] = useState(false);
  const [yearTo, setYearTo] = useState(
    record?.yearTo
      ? String(record.yearTo)
      : initialVehicle?.yearTo
        ? String(initialVehicle.yearTo)
        : "",
  );
  const [oemPrice, setOemPrice] = useState(record?.oemPricePence !== null && record?.oemPricePence !== undefined ? (record.oemPricePence / 100).toFixed(2) : "");
  const [universalPrice, setUniversalPrice] = useState(record?.universalPricePence !== null && record?.universalPricePence !== undefined ? (record.universalPricePence / 100).toFixed(2) : "");
  const [genuineOemPrice, setGenuineOemPrice] = useState(record?.genuineOemPricePence !== null && record?.genuineOemPricePence !== undefined ? (record.genuineOemPricePence / 100).toFixed(2) : "");
  const [files, setFiles] = useState<PhotoFiles>(emptyFiles);
  const [removed, setRemoved] = useState<RemovedPhotos>(emptyRemoved);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [editMode, setEditMode] = useState(!record);
  const [vehicleMake, setVehicleMake] = useState(initialVehicle?.make ?? "");
  const [vehicleModel, setVehicleModel] = useState(initialVehicle?.model ?? "");
  const [vehicleId, setVehicleId] = useState(initialVehicle?.id ?? "");
  const [stockItems, setStockItems] = useState<StockItem[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [shippingMethods, setShippingMethods] = useState<ShippingMethod[]>([]);
  const [supplierShippingLinks, setSupplierShippingLinks] = useState<SupplierShippingLink[]>([]);
  const [stockSupplierLinks, setStockSupplierLinks] = useState<StockSupplierLink[]>([]);
  const [stockVehicleCompatibilities, setStockVehicleCompatibilities] = useState<StockVehicleCompatibility[]>([]);
  const [stockMessage, setStockMessage] = useState("");
  const [universalOptions, setUniversalOptions] = useState<Array<{ stockItemId: string; compatibleIds: string[] }>>([]);
  const [stockLoaded, setStockLoaded] = useState(false);
  const [creatingOemStock, setCreatingOemStock] = useState(false);
  const [oemCreationAttemptedFor, setOemCreationAttemptedFor] = useState("");
  const [oemStockQuantity, setOemStockQuantity] = useState("0");
  const [oemSupplierIds, setOemSupplierIds] = useState<string[]>([]);
  const [oemPurchaseUrl, setOemPurchaseUrl] = useState("");
  const [oemBatterySelection, setOemBatterySelection] = useState("");
  const [aftermarketProductDraft, setAftermarketProductDraft] = useState<NewStockProductDraft | null>(null);
  const [equipmentDraft, setEquipmentDraft] = useState<EquipmentCompatibilityPayload>({ configs: [], requirements: [], pinSupplierRequirements: [] });

  const loadStock = useCallback(async () => {
    const response = await fetch("/api/admin/stock", { cache: "no-store" });
    const data = await response.json() as { items?: StockItem[]; suppliers?: Supplier[]; shippingMethods?: ShippingMethod[]; supplierShippingMethods?: SupplierShippingLink[]; stockItemSuppliers?: StockSupplierLink[]; stockItemVehicleCompatibilities?: StockVehicleCompatibility[] };
    if (response.ok) {
      setStockItems(data.items ?? []);
      setSuppliers(data.suppliers ?? []);
      setShippingMethods(data.shippingMethods ?? []);
      setSupplierShippingLinks(data.supplierShippingMethods ?? []);
      setStockSupplierLinks(data.stockItemSuppliers ?? []);
      setStockVehicleCompatibilities(data.stockItemVehicleCompatibilities ?? []);
      setStockLoaded(true);
    }
  }, []);

  const editorMakes = useMemo(() => (
    [...new Set(catalogue.map((vehicle) => vehicle.make))]
      .sort((a, b) => a.localeCompare(b, "en-GB"))
  ), [catalogue]);
  const editorModels = useMemo(() => (
    [...new Set(catalogue.filter((vehicle) => vehicle.make === vehicleMake).map((vehicle) => vehicle.model))]
      .sort((a, b) => a.localeCompare(b, "en-GB", { numeric: true }))
  ), [catalogue, vehicleMake]);
  const editorGenerations = useMemo(() => (
    catalogue
      .filter((vehicle) => vehicle.make === vehicleMake && vehicle.model === vehicleModel)
      .sort((a, b) => b.yearFrom - a.yearFrom)
  ), [catalogue, vehicleMake, vehicleModel]);
  const editorMakeOptions = useMemo(() => editorMakes.map((item) => ({ value: item, label: item })), [editorMakes]);
  const editorModelOptions = useMemo(() => editorModels.map((item) => ({ value: item, label: item })), [editorModels]);
  const editorGenerationOptions = useMemo(() => editorGenerations.map((vehicle) => ({
    value: vehicle.id,
    label: vehicleGenerationLabel(vehicle),
  })), [editorGenerations]);
  const selectedEditorVehicle = vehicleId
    ? catalogue.find((vehicle) => vehicle.id === vehicleId) ?? null
    : null;
  const currentEditorVehicle = selectedEditorVehicle ?? (record ? catalogue.find((vehicle) => recordMatchesVehicle(record, vehicle)) ?? null : null);
  const currentVehicleGenerationId = currentEditorVehicle?.id ?? "";
  const automaticOemStockName = currentEditorVehicle && form.profileName.trim()
    ? `OEM ${currentEditorVehicle.make} ${currentEditorVehicle.model} ${formatVehicleYears(currentEditorVehicle.yearFrom, currentEditorVehicle.yearTo).replace("–", "-")} ${form.profileName.trim()}`
    : "";
  const oemStockItem = stockItems.find((item) => item.id === form.genuineOemStockItemId);
  const oemFastestLeadTime = oemStockItem ? fastestDeliveryLabel(oemStockItem, suppliers, shippingMethods, supplierShippingLinks, [...stockSupplierLinks.filter((row) => row.stockItemId !== oemStockItem.id), ...oemSupplierIds.map((supplierId) => ({ stockItemId: oemStockItem.id, supplierId }))]) : null;

  useEffect(() => {
    if (record || !form.aftermarketCanSupply || !currentVehicleGenerationId || !stockItems.length) return;
    const compatibleIds = new Set(stockVehicleCompatibilities.filter((row) => row.vehicleGenerationId === currentVehicleGenerationId).map((row) => row.stockItemId));
    if (compatibleIds.has(form.aftermarketStockItemId)) return;
    const automaticMatch = stockItems.find((item) => item.category === "key_remote_aftermarket" && item.active && compatibleIds.has(item.id));
    setForm((current) => ({ ...current, aftermarketStockItemId: automaticMatch?.id ?? "" }));
  }, [currentVehicleGenerationId, form.aftermarketCanSupply, form.aftermarketStockItemId, record, stockItems, stockVehicleCompatibilities]);

  useEffect(() => {
    if (!stockLoaded || !form.genuineOemCanSupply || !automaticOemStockName || !oemBatterySelection) return;
    const selected = stockItems.find((item) => item.id === form.genuineOemStockItemId);
    if (selected?.category === "key_remote_oem" && selected.name === automaticOemStockName) return;
    const existing = stockItems.find((item) => item.category === "key_remote_oem" && item.name === automaticOemStockName);
    if (existing) { setForm((current) => ({ ...current, genuineOemStockItemId: existing.id })); return; }
    if (creatingOemStock || oemCreationAttemptedFor === automaticOemStockName) return;
    setOemCreationAttemptedFor(automaticOemStockName);
    setCreatingOemStock(true);
    void createStockItem("key_remote_oem", automaticOemStockName, 0, [], [], oemBatterySelection)
      .then((id) => setForm((current) => ({ ...current, genuineOemStockItemId: id })))
      .catch((error: unknown) => setStockMessage(error instanceof Error ? error.message : "Unable to create the OEM stock item."))
      .finally(() => setCreatingOemStock(false));
  }, [automaticOemStockName, creatingOemStock, form.genuineOemCanSupply, form.genuineOemStockItemId, oemBatterySelection, oemCreationAttemptedFor, stockItems, stockLoaded]);

  useEffect(() => {
    const item = stockItems.find((row) => row.id === form.genuineOemStockItemId);
    if (!item) return;
    setOemStockQuantity(String(item.quantityOnHand));
    setOemSupplierIds(stockSupplierLinks.filter((row) => row.stockItemId === item.id).map((row) => row.supplierId));
    setOemPurchaseUrl(item.purchaseUrl ?? "");
    const savedBattery = item.batteryRequirement === "none" || item.batteryRequirement === "included" ? item.batteryRequirement : item.batteryStockItemId ?? "";
    if (savedBattery) setOemBatterySelection(savedBattery);
  }, [form.genuineOemStockItemId, stockItems, stockSupplierLinks]);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
    const timer = window.setTimeout(() => void loadStock(), 0);
    const refreshAfterSupplierTab = () => void loadStock();
    window.addEventListener("focus", refreshAfterSupplierTab);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("focus", refreshAfterSupplierTab);
    };
  }, [loadStock]);

  useEffect(() => {
    if (!record?.id) return;
    const controller = new AbortController();
    fetch(`/api/admin/key-record-universal-options/${record.id}`, { cache: "no-store", signal: controller.signal })
      .then((response) => response.ok ? response.json() : null)
      .then((data: { options?: Array<{ stockItemId: string; compatibleIds: string[] }>; stockItemIds?: string[] } | null) => {
        if (data?.options) setUniversalOptions(data.options);
        else if (data?.stockItemIds) setUniversalOptions(data.stockItemIds.map((stockItemId) => ({ stockItemId, compatibleIds: [] })));
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [record?.id]);

  async function createStockItem(category: string, name: string, quantityOnHand: number, supplierIds: string[], compatibleVehicleIds: string[] = [], batterySelection = "", purchaseUrl = "") {
    const response = await fetch("/api/admin/stock", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "create_item", category, name, quantityOnHand, supplierIds, compatibleVehicleIds, batterySelection, purchaseUrl }) });
    const data = await response.json() as { item?: StockItem; compatibleVehicleIds?: string[]; error?: string };
    if (!response.ok || !data.item) throw new Error(data.error ?? "Unable to add stock product.");
    setStockItems((current) => [...current.filter((item) => item.id !== data.item!.id), data.item!]);
    if (data.compatibleVehicleIds?.length) setStockVehicleCompatibilities((current) => [...current.filter((row) => row.stockItemId !== data.item!.id), ...data.compatibleVehicleIds!.map((vehicleGenerationId) => ({ stockItemId: data.item!.id, vehicleGenerationId }))]);
    setStockMessage(`${data.item.name} added to stock.`);
    return data.item.id;
  }

  async function createKeyBladePair(name: string, bladeQuantity: number, lishiQuantity: number, blankSupplierIds: string[], lishiSupplierIds: string[], blankPurchaseUrl: string, lishiPurchaseUrl: string) {
    const blankId = await createStockItem("key_blank", name, bladeQuantity, blankSupplierIds, [], "", blankPurchaseUrl);
    const lishiId = await createStockItem("lishi", name, lishiQuantity, lishiSupplierIds, [], "", lishiPurchaseUrl);
    update("keyBlankStockItemId", blankId);
    update("lishiStockItemId", lishiId);
  }

  function update<K extends keyof KeyRecordPayload>(field: K, value: KeyRecordPayload[K]) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      if (!record && !selectedEditorVehicle) {
        throw new Error("Select the make, model and year/generation before saving this key record.");
      }
      if (form.universalCanSupply && !universalOptions.some((option) => option.stockItemId)) throw new Error("Select at least one universal key before saving.");
      if (form.aftermarketCanSupply && !form.aftermarketStockItemId && !aftermarketProductDraft?.name.trim()) throw new Error("Enter or select a compatible aftermarket key before saving.");
      if (form.genuineOemCanSupply) {
        if (!oemBatterySelection) throw new Error("Select the OEM remote battery, Battery included, or No battery required.");
        if (creatingOemStock || !form.genuineOemStockItemId) throw new Error("Wait for the OEM stock item to finish being created.");
        const stockResponse = await fetch("/api/admin/stock", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "configure_item", itemId: form.genuineOemStockItemId, quantityOnHand: Number(oemStockQuantity), supplierIds: oemSupplierIds, batterySelection: oemBatterySelection, purchaseUrl: oemPurchaseUrl }) });
        if (!stockResponse.ok) throw new Error(await readApiError(stockResponse));
      }
      const priceToPence = (value: string) => {
        if (!value.trim()) return null;
        const parsed = Number(value);
        if (!Number.isFinite(parsed) || parsed < 0) throw new Error("Prices must be valid positive amounts.");
        return Math.round(parsed * 100);
      };
      let aftermarketStockItemId = form.aftermarketStockItemId;
      if (form.aftermarketCanSupply && !aftermarketStockItemId && aftermarketProductDraft) {
        if (!aftermarketProductDraft.batterySelection) throw new Error("Select the aftermarket remote battery, Battery included, or No battery required.");
        aftermarketStockItemId = await createStockItem(aftermarketProductDraft.category, aftermarketProductDraft.name, aftermarketProductDraft.quantity, aftermarketProductDraft.supplierIds, aftermarketProductDraft.compatibleVehicleIds, aftermarketProductDraft.batterySelection, aftermarketProductDraft.purchaseUrl);
      }
      const payload: KeyRecordPayload = {
        ...form,
        aftermarketStockItemId,
        yearFrom: Number(form.yearFrom),
        yearTo: yearTo.trim() ? Number(yearTo) : null,
        oemPricePence: priceToPence(oemPrice),
        universalPricePence: priceToPence(universalPrice),
        genuineOemPricePence: priceToPence(genuineOemPrice),
      };
      const body = new FormData();
      body.set("payload", JSON.stringify(payload));
      if (files.carPhoto) body.set("carPhoto", files.carPhoto);
      if (files.oemKeyPhoto) body.set("oemKeyPhoto", files.oemKeyPhoto);
      if (files.universalKeyPhoto) body.set("universalKeyPhoto", files.universalKeyPhoto);
      if (files.obdLocationPhoto) body.set("obdLocationPhoto", files.obdLocationPhoto);
      if (files.immobiliserLocationPhoto) body.set("immobiliserLocationPhoto", files.immobiliserLocationPhoto);
      body.set("removeCarPhoto", String(removed.carPhoto));
      body.set("removeOemKeyPhoto", String(removed.oemKeyPhoto));
      body.set("removeUniversalKeyPhoto", String(removed.universalKeyPhoto));
      body.set("removeObdLocationPhoto", String(removed.obdLocationPhoto));
      body.set("removeImmobiliserLocationPhoto", String(removed.immobiliserLocationPhoto));

      const response = await fetch(record ? `/api/key-records/${record.id}` : "/api/key-records", {
        method: record ? "PUT" : "POST",
        body,
      });
      if (!response.ok) throw new Error(await readApiError(response));
      const result = (await response.json()) as { record: KeyRecordView };
      const optionsResponse = await fetch(`/api/admin/key-record-universal-options/${result.record.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ options: form.universalCanSupply ? universalOptions : [] }),
      });
      if (!optionsResponse.ok) throw new Error(await readApiError(optionsResponse));
      const equipmentResponse = await fetch(`/api/admin/key-record-equipment/${result.record.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(equipmentDraft),
      });
      if (!equipmentResponse.ok) throw new Error(await readApiError(equipmentResponse));
      onSaved(result.record);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Unable to save the record.");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } finally {
      setSaving(false);
    }
  }

  if (record && !editMode) {
    const universalIds = universalOptions.length ? universalOptions.map((option) => option.stockItemId).filter(Boolean) : [record.universalStockItemId].filter(Boolean);
    const universalProducts = universalIds.map((id) => stockItems.find((item) => item.id === id)).filter((item): item is StockItem => Boolean(item));
    const aftermarketProduct = stockItems.find((item) => item.id === record.aftermarketStockItemId);
    const oemProduct = stockItems.find((item) => item.id === record.genuineOemStockItemId);
    const keyBlank = stockItems.find((item) => item.id === record.keyBlankStockItemId);
    const lishi = stockItems.find((item) => item.id === record.lishiStockItemId);
    const yesNo = (value: boolean | null) => value === true ? "Yes" : value === false ? "No" : "Not checked";
    const method = (value: string | null) => value ? value.replaceAll("_", " ").replace(/^./, (letter) => letter.toUpperCase()) : "Not checked";
    return <main className="admin-shell">
      <AdminHeader adminName={adminName} sectionTitle="Key record" actions={<><button type="button" onClick={onCancel} className="hidden min-h-10 rounded-lg px-2 py-2 text-sm font-semibold text-slate-200 hover:bg-slate-800 hover:text-white sm:inline-flex">Back to database</button><button type="button" onClick={() => setEditMode(true)} className="min-h-10 rounded-lg bg-[#1677FF] px-3 text-xs font-bold text-white hover:bg-[#0D63DA] sm:px-4 sm:text-sm">Edit record</button></>} />
      <div className="mx-auto max-w-5xl space-y-5 px-4 py-8 sm:px-6">
        <div><p className="text-sm font-semibold uppercase tracking-[0.16em] text-[#1677FF]">Key record</p><h1 className="mt-2 text-3xl font-extrabold tracking-tight">{record.make} {record.model}</h1><p className="mt-2 text-slate-600">{formatVehicleYears(record.yearFrom, record.yearTo)}{record.generation ? ` · ${record.generation}` : ""}</p></div>
        <FormSection title="Vehicle and job"><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"><ReadOnlyValue label="Make" value={record.make}/><ReadOnlyValue label="Model" value={record.model}/><ReadOnlyValue label="Generation" value={record.generation || "Not recorded"}/><ReadOnlyValue label="Years" value={formatVehicleYears(record.yearFrom, record.yearTo)}/><ReadOnlyValue label="Key profile" value={record.profileName}/><ReadOnlyValue label="Add-key job time" value={record.jobMinutes ? `${record.jobMinutes} minutes` : "Not set"}/><ReadOnlyValue label="AKL job time" value={record.aklJobMinutes ? `${record.aklJobMinutes} minutes` : "Not set"}/><ReadOnlyValue label="Key blade" value={keyBlank ? `${keyBlank.name} · ${Math.max(0, keyBlank.quantityOnHand)} in stock` : "Not configured"}/><ReadOnlyValue label="Lishi" value={lishi ? `${lishi.name} · ${Math.max(0, lishi.quantityOnHand)} in stock` : "Not configured"}/><ReadOnlyValue label="Transponder clonable" value={yesNo(record.transponderClonable)}/><ReadOnlyValue label="Remote button cloning" value={yesNo(record.keyCloning)}/><ReadOnlyValue label="Power supply" value={method(record.powerSupplyRequirement)}/></div></FormSection>
        <FormSection title="Key products" description="Stock, battery requirements and the fastest current supplier lead time."><div className="grid gap-4 lg:grid-cols-3">
          <div className="space-y-3"><h3 className="font-extrabold">Universal key</h3>{record.universalCanSupply ? universalProducts.length ? universalProducts.map((item) => <ReadOnlyProductCard key={item.id} item={item} photoUrl={record.universalKeyPhotoUrl} stockItems={stockItems} suppliers={suppliers} shippingMethods={shippingMethods} shippingLinks={supplierShippingLinks} stockLinks={stockSupplierLinks}/>) : <ReadOnlyProductCard item={null} photoUrl={record.universalKeyPhotoUrl} stockItems={stockItems} suppliers={suppliers} shippingMethods={shippingMethods} shippingLinks={supplierShippingLinks} stockLinks={stockSupplierLinks}/> : <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">Not offered</p>}<ReadOnlyValue label="Customer price" value={formatPrice(record.universalPricePence)}/></div>
          <div className="space-y-3"><h3 className="font-extrabold">Aftermarket key</h3>{record.aftermarketCanSupply ? <ReadOnlyProductCard item={aftermarketProduct ?? null} photoUrl={record.oemKeyPhotoUrl} stockItems={stockItems} suppliers={suppliers} shippingMethods={shippingMethods} shippingLinks={supplierShippingLinks} stockLinks={stockSupplierLinks}/> : <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">Not offered</p>}<ReadOnlyValue label="Customer price" value={formatPrice(record.oemPricePence)}/></div>
          <div className="space-y-3"><h3 className="font-extrabold">Genuine OEM key</h3>{record.genuineOemCanSupply ? <ReadOnlyProductCard item={oemProduct ?? null} photoUrl={record.carPhotoUrl} stockItems={stockItems} suppliers={suppliers} shippingMethods={shippingMethods} shippingLinks={supplierShippingLinks} stockLinks={stockSupplierLinks}/> : <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">Not offered</p>}<ReadOnlyValue label="Customer price" value={formatPrice(record.genuineOemPricePence)}/></div>
        </div></FormSection>
        <FormSection title="Key Programming Info"><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"><ReadOnlyValue label="Transponder chip" value={record.transponderChip || "Not recorded"}/><ReadOnlyValue label="Frequency" value={record.frequency || "Not recorded"}/><ReadOnlyValue label="System" value={record.system || "Not recorded"}/><ReadOnlyValue label="Dealer key preparation required?" value={yesNo(record.dealerKeyPreparationRequired)}/><ReadOnlyValue label="Remote Function Programming" value={method(record.remoteFunctionProgramming || null)}/><ReadOnlyValue label="Number of Keys Allowed" value={record.numberOfKeysAllowed ? String(record.numberOfKeysAllowed) : "Not recorded"}/><ReadOnlyValue label="Existing Keys Erase During Programming? — Add Key" value={yesNo(record.existingKeysEraseAddKey)}/><ReadOnlyValue label="Existing Keys Erase During Programming? — AKL" value={yesNo(record.existingKeysEraseAkl)}/></div><div className="mt-4 grid gap-4 sm:grid-cols-2"><LocationReadOnly label="OBD Location" photoUrl={record.obdLocationPhotoUrl} comments={record.obdLocationComments}/><LocationReadOnly label="Immobiliser Location" photoUrl={record.immobiliserLocationPhotoUrl} comments={record.immobiliserLocationComments}/></div></FormSection>
        <FormSection title="Programming and availability"><div className="grid gap-3 sm:grid-cols-2"><ReadOnlyValue label="Add-key compatibility" value={yesNo(record.addKeyCompatible)}/><ReadOnlyValue label="Add-key fastest lead time" value={record.addKeyCapability?.leadTime || "Not available"}/><ReadOnlyValue label="All-keys-lost compatibility" value={yesNo(record.aklCompatible)}/><ReadOnlyValue label="All-keys-lost fastest lead time" value={record.aklCapability?.leadTime || "Not available"}/><ReadOnlyValue label="Add-key PIN method" value={method(record.addKeyPinMethod)}/><ReadOnlyValue label="All-keys-lost PIN method" value={method(record.aklPinMethod)}/></div></FormSection>
        <FormSection title="Operational notes"><p className="whitespace-pre-wrap text-sm leading-6 text-slate-700">{record.notes || "No notes recorded."}</p></FormSection>
      </div>
    </main>;
  }

  return (
    <main className="admin-shell">
      <AdminHeader adminName={adminName} sectionTitle={record ? "Editing key record" : "New key record"} actions={<button type="button" onClick={onCancel} className="min-h-10 rounded-lg px-2 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800 hover:text-white sm:text-sm"><span className="sm:hidden">Back</span><span className="hidden sm:inline">{initialVehicle ? "Back to possible keys" : "Back to database"}</span></button>} />

      <form onSubmit={submit} className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <div className="mb-7">
          <p className="text-sm font-semibold uppercase tracking-[0.16em] text-[#1677FF]">{record ? editMode ? "Editing key record" : "Key record" : "New key record"}</p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight">
            {record ? `${record.make} ${record.model}` : selectedEditorVehicle ? `Add a key for ${selectedEditorVehicle.make} ${selectedEditorVehicle.model}` : "Add a key record"}
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            {record
              ? "Complete what you know and leave anything unverified as “Not checked”."
              : "First select the make, model and year/generation, then complete the key details below."}
          </p>
        </div>

        {error ? <div className="mb-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-700">{error}</div> : null}

        <fieldset disabled={!editMode} className="space-y-5 disabled:[&_input]:cursor-default disabled:[&_input]:bg-slate-50 disabled:[&_select]:cursor-default disabled:[&_select]:bg-slate-50 disabled:[&_textarea]:cursor-default disabled:[&_textarea]:bg-slate-50">
          {!record ? (
            <FormSection title="Vehicle" description="Search or select the make, model, then vehicle year and generation.">
              {catalogueError ? (
                <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{catalogueError}</div>
              ) : catalogueLoading ? (
                <div className="flex min-h-24 items-center justify-center gap-3 text-sm text-slate-500">
                  <Loader2 className="h-5 w-5 animate-spin text-[#1677FF]" /> Loading makes, models and generations…
                </div>
              ) : (
                <div className="grid gap-3 lg:grid-cols-3">
                  <SearchableSelect
                    label="1. Make"
                    value={vehicleMake}
                    options={editorMakeOptions}
                    placeholder="Search or select make"
                    variant="light"
                    onChange={(nextMake) => {
                      setVehicleMake(nextMake);
                      setVehicleModel("");
                      setVehicleId("");
                      setYearTo("");
                      setForm((current) => ({ ...current, make: nextMake, model: "", generation: "", yearFrom: 0, yearTo: null }));
                    }}
                  />
                  <SearchableSelect
                    label="2. Model"
                    value={vehicleModel}
                    options={editorModelOptions}
                    placeholder={vehicleMake ? "Search or select model" : "Select a make first"}
                    disabled={!vehicleMake}
                    variant="light"
                    onChange={(nextModel) => {
                      setVehicleModel(nextModel);
                      setVehicleId("");
                      setYearTo("");
                      setForm((current) => ({ ...current, model: nextModel, generation: "", yearFrom: 0, yearTo: null }));
                    }}
                  />
                  <SearchableSelect
                    label="3. Year and generation"
                    value={vehicleId}
                    options={editorGenerationOptions}
                    placeholder={vehicleModel ? "Search or select year/generation" : "Select a model first"}
                    disabled={!vehicleModel}
                    variant="light"
                    onChange={(nextVehicleId) => {
                      const vehicle = catalogue.find((item) => item.id === nextVehicleId);
                      if (!vehicle) return;
                      setVehicleId(nextVehicleId);
                      setYearTo(vehicle.yearTo ? String(vehicle.yearTo) : "");
                      setForm((current) => ({
                        ...current,
                        make: vehicle.make,
                        model: vehicle.model,
                        generation: vehicle.generation,
                        yearFrom: vehicle.yearFrom,
                        yearTo: vehicle.yearTo,
                      }));
                    }}
                  />
                </div>
              )}
            </FormSection>
          ) : (
            <FormSection title="Vehicle">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <TextField label="Make" required value={form.make} onChange={(value) => update("make", value)} placeholder="e.g. Ford" />
                <TextField label="Model" required value={form.model} onChange={(value) => update("model", value)} placeholder="e.g. Focus" />
                <TextField label="Generation" required value={form.generation} onChange={(value) => update("generation", value)} placeholder="e.g. MK3" />
                <NumberField label="Start year" required value={String(form.yearFrom)} onChange={(value) => update("yearFrom", Number(value))} placeholder="2015" />
                <NumberField label="End year" value={yearTo} onChange={setYearTo} placeholder="Leave blank for one year" />
              </div>
            </FormSection>
          )}

          <FormSection title="Vehicle market" description="Select the regional market this key configuration applies to.">
            <label className="block max-w-sm text-sm font-bold text-slate-700">Market<select value={form.market} onChange={(event) => update("market", event.target.value)} className="mt-2 h-11 w-full rounded-xl border border-slate-300 bg-white px-3 font-normal outline-none focus:border-[#1677FF] focus:ring-4 focus:ring-blue-100">{vehicleMarketOptions.map((market) => <option key={market} value={market}>{market}</option>)}</select></label>
          </FormSection>

          <FormSection title="Key essentials">
            {stockMessage ? <p className="mb-4 rounded-xl bg-blue-50 px-4 py-3 text-sm font-semibold text-blue-800">{stockMessage}</p> : null}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <ProfileNameField value={form.profileName} onChange={(value) => update("profileName", value)} />
            </div>
            <div className="mt-5">
              <KeyBladeCodeField blankId={form.keyBlankStockItemId} lishiId={form.lishiStockItemId} items={stockItems} suppliers={suppliers} onSelect={(blankId, lishiId) => { update("keyBlankStockItemId", blankId); update("lishiStockItemId", lishiId); }} onCreate={createKeyBladePair} />
            </div>
            <div className="mt-6 space-y-5">
              <KeyTypeStockSection title="Universal key" checked={form.universalCanSupply} onToggle={(value) => update("universalCanSupply", value)}>
                <MoneyField label="Customer price" value={universalPrice} onChange={setUniversalPrice} />
                <UniversalKeyOptionsEditor recordId={record?.id} onChange={setUniversalOptions} />
              </KeyTypeStockSection>
              <KeyTypeStockSection title="Aftermarket key" checked={form.aftermarketCanSupply} onToggle={(value) => update("aftermarketCanSupply", value)}>
                <StockProductField label="Aftermarket key part number" selectPlaceholder={currentVehicleGenerationId ? "Select compatible aftermarket key" : "Select vehicle generation first"} newProductPlaceholder="Enter aftermarket part number" category="key_remote_aftermarket" value={form.aftermarketStockItemId} items={stockItems} suppliers={suppliers} catalogue={catalogue} compatibleVehicleId={currentVehicleGenerationId} compatibilityLinks={stockVehicleCompatibilities} fastestLeadTime={stockItems.find((item) => item.id === form.aftermarketStockItemId) ? fastestDeliveryLabel(stockItems.find((item) => item.id === form.aftermarketStockItemId)!, suppliers, shippingMethods, supplierShippingLinks, stockSupplierLinks) : null} onChange={(value) => update("aftermarketStockItemId", value)} onNewProductDraftChange={setAftermarketProductDraft} />
                <MoneyField label="Customer price" value={oemPrice} onChange={setOemPrice} />
              </KeyTypeStockSection>
              <KeyTypeStockSection title="Genuine OEM key" checked={form.genuineOemCanSupply} onToggle={(value) => update("genuineOemCanSupply", value)}>
                <OemStockConfiguration name={automaticOemStockName} creating={creatingOemStock} quantity={oemStockQuantity} purchaseUrl={oemPurchaseUrl} supplierIds={oemSupplierIds} suppliers={suppliers} batteries={stockItems.filter((item) => item.category === "battery" && item.active)} batterySelection={oemBatterySelection} fastestLeadTime={oemFastestLeadTime} onQuantityChange={setOemStockQuantity} onPurchaseUrlChange={setOemPurchaseUrl} onSupplierChange={setOemSupplierIds} onBatteryChange={(value) => { setOemBatterySelection(value); setOemCreationAttemptedFor(""); }}/>
                <MoneyField label="Customer price" value={genuineOemPrice} onChange={setGenuineOemPrice} />
              </KeyTypeStockSection>
            </div>
            <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <TriStateField label="Transponder clonable?" value={form.transponderClonable} onChange={(value) => update("transponderClonable", value)} />
              <TriStateField label="Remote button cloning" value={form.keyCloning} onChange={(value) => update("keyCloning", value)} />
              <PowerSupplyField value={form.powerSupplyRequirement} items={stockItems} onChange={(value) => update("powerSupplyRequirement", value)} />
            </div>
          </FormSection>
        </fieldset>

        <fieldset disabled={!editMode}>
          <FormSection title="Key Programming Info" description="Record the immobiliser and remote programming details for this vehicle generation.">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <SavedOptionField label="Transponder chip" value={form.transponderChip} options={savedTransponderChips} adding={addingTransponderChip} setAdding={setAddingTransponderChip} onChange={(value) => update("transponderChip", value)} addLabel="Add new transponder chip" placeholder="Enter transponder chip type" />
              <label className="block text-sm font-bold text-slate-700">Frequency
                <select value={form.frequency} onChange={(event) => update("frequency", event.target.value)} className="mt-2 h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-normal">
                  <option value="">Select frequency</option>
                  {keyFrequencyOptions.map((frequency) => <option key={frequency} value={frequency}>{frequency}</option>)}
                  {form.frequency && !(keyFrequencyOptions as readonly string[]).includes(form.frequency) ? <option value={form.frequency}>{form.frequency}</option> : null}
                </select>
              </label>
              <SavedOptionField label="System" value={form.system} options={savedSystems} adding={addingSystem} setAdding={setAddingSystem} onChange={(value) => update("system", value)} addLabel="Add new system" placeholder="Enter system name" />
              <YesNoSelect label="Dealer key preparation required?" value={form.dealerKeyPreparationRequired} onChange={(value) => update("dealerKeyPreparationRequired", value)} />
              <label className="block text-sm font-bold text-slate-700">Remote Function Programming
                <select value={form.remoteFunctionProgramming} onChange={(event) => update("remoteFunctionProgramming", event.target.value as KeyRecordPayload["remoteFunctionProgramming"])} className="mt-2 h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-normal"><option value="">Select method</option><option value="manual">Manual</option><option value="automatic">Automatic</option></select>
              </label>
              <label className="block text-sm font-bold text-slate-700">Number of Keys Allowed
                <select value={form.numberOfKeysAllowed ?? ""} onChange={(event) => update("numberOfKeysAllowed", event.target.value ? Number(event.target.value) : null)} className="mt-2 h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-normal"><option value="">Select number</option>{Array.from({ length: 10 }, (_, index) => index + 1).map((count) => <option key={count} value={count}>{count}</option>)}</select>
              </label>
            </div>
            <div className="mt-5 rounded-xl border border-slate-200 p-4">
              <p className="text-sm font-bold text-slate-800">Existing Keys Erase During Programming?</p>
              <div className="mt-3 grid gap-4 sm:grid-cols-2">
                <YesNoSelect label="Add Key" value={form.existingKeysEraseAddKey} onChange={(value) => update("existingKeysEraseAddKey", value)} />
                <YesNoSelect label="AKL" value={form.existingKeysEraseAkl} onChange={(value) => update("existingKeysEraseAkl", value)} />
              </div>
            </div>
            <div className="mt-5 grid gap-4 lg:grid-cols-2">
              <LocationInfoField disabled={!editMode} label="OBD Location" existingUrl={record?.obdLocationPhotoUrl ?? null} file={files.obdLocationPhoto} removed={removed.obdLocationPhoto} comments={form.obdLocationComments} onFile={(file) => { setFiles((current) => ({ ...current, obdLocationPhoto: file })); setRemoved((current) => ({ ...current, obdLocationPhoto: false })); }} onRemove={() => { setFiles((current) => ({ ...current, obdLocationPhoto: null })); setRemoved((current) => ({ ...current, obdLocationPhoto: true })); }} onCommentsChange={(value) => update("obdLocationComments", value)} />
              <LocationInfoField disabled={!editMode} label="Immobiliser Location" existingUrl={record?.immobiliserLocationPhotoUrl ?? null} file={files.immobiliserLocationPhoto} removed={removed.immobiliserLocationPhoto} comments={form.immobiliserLocationComments} onFile={(file) => { setFiles((current) => ({ ...current, immobiliserLocationPhoto: file })); setRemoved((current) => ({ ...current, immobiliserLocationPhoto: false })); }} onRemove={() => { setFiles((current) => ({ ...current, immobiliserLocationPhoto: null })); setRemoved((current) => ({ ...current, immobiliserLocationPhoto: true })); }} onCommentsChange={(value) => update("immobiliserLocationComments", value)} />
            </div>
          </FormSection>
        </fieldset>

        <fieldset disabled={!editMode}>
          <EquipmentCompatibilityEditor recordId={record?.id} jobMinutes={{ add_key: form.jobMinutes, akl: form.aklJobMinutes }} onJobMinutesChange={(service, value) => update(service === "add_key" ? "jobMinutes" : "aklJobMinutes", value)} onDraftChange={setEquipmentDraft} />
        </fieldset>

        <fieldset disabled={!editMode}>
          <FormSection title="Operational notes">
            <label className="mt-5 block text-sm font-semibold text-slate-700">Notes<textarea value={form.notes} onChange={(event) => update("notes", event.target.value)} rows={3} placeholder="Equipment, procedure, restrictions or anything else needed before booking" className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-3 py-3 text-sm font-normal outline-none transition focus:border-[#1677FF] focus:ring-4 focus:ring-blue-100"/></label>
          </FormSection>
          <FormSection title="Photos" description="The OEM key photo is shown first so customers can identify their original key. Choose, drag and drop, or paste each image.">
            <div className="grid gap-4 md:grid-cols-3">
              <PhotoField disabled={!editMode} label="OEM key photo (main)" existingUrl={record?.carPhotoUrl ?? null} file={files.carPhoto} removed={removed.carPhoto} onFile={(file) => { setFiles((value) => ({ ...value, carPhoto: file })); setRemoved((value) => ({ ...value, carPhoto: false })); }} onRemove={() => { setFiles((value) => ({ ...value, carPhoto: null })); setRemoved((value) => ({ ...value, carPhoto: true })); }} />
              <PhotoField disabled={!editMode} label="Aftermarket key photo" existingUrl={record?.oemKeyPhotoUrl ?? null} file={files.oemKeyPhoto} removed={removed.oemKeyPhoto} onFile={(file) => { setFiles((value) => ({ ...value, oemKeyPhoto: file })); setRemoved((value) => ({ ...value, oemKeyPhoto: false })); }} onRemove={() => { setFiles((value) => ({ ...value, oemKeyPhoto: null })); setRemoved((value) => ({ ...value, oemKeyPhoto: true })); }} />
              <PhotoField disabled={!editMode} label="Universal key photo" existingUrl={record?.universalKeyPhotoUrl ?? null} file={files.universalKeyPhoto} removed={removed.universalKeyPhoto} onFile={(file) => { setFiles((value) => ({ ...value, universalKeyPhoto: file })); setRemoved((value) => ({ ...value, universalKeyPhoto: false })); }} onRemove={() => { setFiles((value) => ({ ...value, universalKeyPhoto: null })); setRemoved((value) => ({ ...value, universalKeyPhoto: true })); }} />
            </div>
          </FormSection>
        </fieldset>

        {editMode ? <div className="sticky bottom-0 z-20 -mx-4 mt-6 border-t border-slate-200 bg-white/95 px-4 py-4 shadow-[0_-8px_30px_rgba(15,23,42,0.08)] backdrop-blur sm:-mx-6 sm:px-6">
          <div className="mx-auto flex max-w-5xl justify-end gap-3">
            <button type="button" onClick={onCancel} disabled={saving} className="min-h-11 rounded-xl border border-slate-300 px-5 py-3 text-sm font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50">Cancel</button>
            <button type="submit" disabled={saving} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#1677FF] px-6 py-3 text-sm font-bold text-white hover:bg-[#0D63DA] disabled:opacity-60">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
              {saving ? "Saving…" : record ? "Save changes" : "Create key record"}
            </button>
          </div>
        </div> : null}
      </form>
    </main>
  );
}

function FormSection({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-l-4 border-slate-100 border-l-[#1677FF] p-5 sm:p-6">
        <div><h2 className="text-lg font-bold">{title}</h2>{description ? <p className="mt-1 text-xs leading-5 text-slate-500 sm:text-sm">{description}</p> : null}</div>
      </div>
      <div className="p-5 sm:p-6">{children}</div>
    </section>
  );
}

function ReadOnlyValue({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-slate-50 p-3">
      <p className="text-xs font-bold uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1 break-words text-sm font-bold text-slate-900">{value}</p>
    </div>
  );
}

function ReadOnlyProductCard({
  item,
  photoUrl,
  stockItems,
  suppliers,
  shippingMethods,
  shippingLinks,
  stockLinks,
}: {
  item: StockItem | null;
  photoUrl: string | null;
  stockItems: StockItem[];
  suppliers: Supplier[];
  shippingMethods: ShippingMethod[];
  shippingLinks: SupplierShippingLink[];
  stockLinks: StockSupplierLink[];
}) {
  if (!item) {
    return <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm font-semibold text-amber-900">Stock product not configured</div>;
  }

  const battery = item.batteryRequirement === "stock_item"
    ? stockItems.find((entry) => entry.id === item.batteryStockItemId) ?? null
    : null;
  const productLead = item.quantityOnHand > 0
    ? "Available now"
    : fastestDeliveryLabel(item, suppliers, shippingMethods, shippingLinks, stockLinks) ?? "Supplier delivery not configured";
  const batteryLead = battery
    ? battery.quantityOnHand > 0
      ? "Available now"
      : fastestDeliveryLabel(battery, suppliers, shippingMethods, shippingLinks, stockLinks) ?? "Supplier delivery not configured"
    : null;

  return (
    <article className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      {photoUrl ? <div className="flex h-32 items-center justify-center bg-slate-50 p-3"><img src={photoUrl} alt={item.name} className="h-full w-full object-contain" /></div> : null}
      <div className="space-y-2 p-4">
        <p className="font-extrabold text-slate-950">{item.name}</p>
        <p className={`text-sm font-bold ${item.quantityOnHand > 0 ? "text-emerald-700" : "text-red-700"}`}>
          {Math.max(0, item.quantityOnHand)} in stock{item.quantityOnHand <= 0 ? " · Needs ordering" : ""}
        </p>
        <p className="text-xs leading-5 text-slate-600"><strong>Fastest lead time:</strong> {productLead}</p>
        {item.batteryRequirement === "none" ? (
          <p className="text-xs font-semibold text-slate-600">No battery required</p>
        ) : item.batteryRequirement === "included" ? (
          <p className="text-xs font-semibold text-emerald-700">Battery included</p>
        ) : battery ? (
          <div className="rounded-lg bg-blue-50 p-2 text-xs text-blue-950">
            <p><strong>Battery:</strong> {battery.name} · {Math.max(0, battery.quantityOnHand)} in stock</p>
            <p className="mt-1"><strong>Battery lead time:</strong> {batteryLead}</p>
          </div>
        ) : (
          <p className="text-xs font-bold text-red-700">Battery not configured</p>
        )}
      </div>
    </article>
  );
}

function TextField({
  label,
  value,
  onChange,
  placeholder,
  required = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  required?: boolean;
}) {
  return (
    <label className="block text-sm font-semibold text-slate-700">{label}{required ? <span className="text-red-500"> *</span> : null}
      <input required={required} value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} className="mt-2 h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-normal outline-none transition focus:border-[#1677FF] focus:ring-4 focus:ring-blue-100" />
    </label>
  );
}

function NumberField({ label, value, onChange, placeholder, required = false, min = 1886, max = new Date().getFullYear() + 3 }: { label: string; value: string; onChange: (value: string) => void; placeholder?: string; required?: boolean; min?: number; max?: number }) {
  return (
    <label className="block text-sm font-semibold text-slate-700">{label}{required ? <span className="text-red-500"> *</span> : null}
      <input type="number" min={min} max={max} required={required} value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} className="mt-2 h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-normal outline-none transition focus:border-[#1677FF] focus:ring-4 focus:ring-blue-100" />
    </label>
  );
}

function SavedOptionField({ label, value, options, adding, setAdding, onChange, addLabel, placeholder }: { label: string; value: string; options: string[]; adding: boolean; setAdding: (adding: boolean) => void; onChange: (value: string) => void; addLabel: string; placeholder: string }) {
  const savedOptions = [...new Set([...options, ...(value ? [value] : [])])].sort((a, b) => a.localeCompare(b, "en-GB", { numeric: true }));
  return <div>
    <label className="block text-sm font-bold text-slate-700">{label}
      <select value={adding ? "__add_new" : value} onChange={(event) => { if (event.target.value === "__add_new") { setAdding(true); onChange(""); return; } setAdding(false); onChange(event.target.value); }} className="mt-2 h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-normal">
        <option value="">Select {label.toLowerCase()}</option>
        {savedOptions.map((option) => <option key={option} value={option}>{option}</option>)}
        <option value="__add_new">{addLabel}</option>
      </select>
    </label>
    {adding ? <input value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} className="mt-2 h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-normal" /> : null}
  </div>;
}

function YesNoSelect({ label, value, onChange }: { label: string; value: boolean | null; onChange: (value: boolean | null) => void }) {
  return <label className="block text-sm font-bold text-slate-700">{label}
    <select value={value === null ? "" : String(value)} onChange={(event) => onChange(event.target.value === "" ? null : event.target.value === "true")} className="mt-2 h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-normal">
      <option value="">Select yes or no</option><option value="true">Yes</option><option value="false">No</option>
    </select>
  </label>;
}

function LocationReadOnly({ label, photoUrl, comments }: { label: string; photoUrl: string | null; comments: string }) {
  return <div className="rounded-xl border border-slate-200 p-4"><p className="text-sm font-bold text-slate-800">{label}</p>{photoUrl ? <img src={photoUrl} alt={label} className="mt-3 max-h-64 w-full rounded-lg bg-slate-50 object-contain" /> : <p className="mt-3 text-sm text-slate-500">No photo uploaded.</p>}<p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-700">{comments || "No location description recorded."}</p></div>;
}

function LocationInfoField({ label, existingUrl, file, removed, comments, disabled, onFile, onRemove, onCommentsChange }: { label: string; existingUrl: string | null; file: File | null; removed: boolean; comments: string; disabled: boolean; onFile: (file: File) => void; onRemove: () => void; onCommentsChange: (value: string) => void }) {
  return <div className="rounded-xl border border-slate-200 p-4">
    <PhotoField disabled={disabled} label={`${label} photo`} existingUrl={existingUrl} file={file} removed={removed} onFile={onFile} onRemove={onRemove} />
    <label className="mt-4 block text-sm font-semibold text-slate-700">Description of location<textarea value={comments} onChange={(event) => onCommentsChange(event.target.value)} maxLength={2000} rows={3} placeholder={`Describe the ${label.toLowerCase()} location`} className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-3 py-3 text-sm font-normal outline-none focus:border-[#1677FF] focus:ring-4 focus:ring-blue-100" /></label>
  </div>;
}

function MoneyField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="block text-sm font-semibold text-slate-700">{label}
      <div className="relative mt-2"><span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-500">£</span><input type="number" min="0" step="0.01" value={value} onChange={(event) => onChange(event.target.value)} placeholder="0.00" className="h-11 w-full rounded-xl border border-slate-300 bg-white pl-7 pr-3 text-sm font-normal outline-none transition focus:border-[#1677FF] focus:ring-4 focus:ring-blue-100" /></div>
    </label>
  );
}

const OEM_KEY_PROFILE_NAMES = [
  "OEM Flip Key",
  "OEM Smart Key",
  "OEM Smart Proximity Key",
  "OEM Remote Head Key",
  "OEM Fixed-Blade Remote Key",
  "OEM Non-Remote Transponder Key",
  "OEM Key Card",
  "OEM FOBIK Key",
  "OEM Valet Key",
  "OEM Mechanical Key",
] as const;

function ProfileNameField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const isPreset = (OEM_KEY_PROFILE_NAMES as readonly string[]).includes(value);
  const [customMode, setCustomMode] = useState(Boolean(value) && !isPreset);
  const mode = customMode ? "custom" : isPreset ? value : "";

  return (
    <label className="block text-sm font-semibold text-slate-700">
      OEM Key Record Name <span className="text-red-500">*</span>
      <select
        required
        value={mode}
        onChange={(event) => {
          const nextMode = event.target.value;
          const custom = nextMode === "custom";
          setCustomMode(custom);
          onChange(custom ? "" : nextMode);
        }}
        className="mt-2 h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-normal outline-none transition focus:border-[#1677FF] focus:ring-4 focus:ring-blue-100"
      >
        <option value="">Select the OEM key type</option>
        {OEM_KEY_PROFILE_NAMES.map((name) => <option key={name} value={name}>{name}</option>)}
        <option value="custom">Custom</option>
      </select>
      {customMode ? (
        <input
          required
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder="Enter the OEM key profile name"
          className="mt-2 h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-normal outline-none transition focus:border-[#1677FF] focus:ring-4 focus:ring-blue-100"
        />
      ) : null}
    </label>
  );
}

function TriStateField({ label, value, onChange }: { label: string; value: YesNoUnknown; onChange: (value: YesNoUnknown) => void }) {
  const choices: Array<{ label: string; value: YesNoUnknown }> = [
    { label: "Not checked", value: null },
    { label: "Yes", value: true },
    { label: "No", value: false },
  ];
  return (
    <div>
      <p className="text-sm font-semibold text-slate-700">{label}</p>
      <div className="mt-2 grid h-11 grid-cols-3 overflow-hidden rounded-xl border border-slate-300 bg-white" role="group" aria-label={label}>
        {choices.map((choice) => {
          const selected = choice.value === value;
          return (
            <button
              key={choice.label}
              type="button"
              aria-pressed={selected}
              onClick={() => onChange(choice.value)}
              className={`border-r border-slate-200 px-2 text-xs font-bold transition last:border-r-0 disabled:cursor-default ${
                selected
                  ? choice.value === true
                    ? "bg-emerald-50 text-emerald-700"
                    : choice.value === false
                      ? "bg-red-50 text-red-700"
                      : "bg-slate-100 text-slate-700"
                  : "text-slate-400 hover:bg-slate-50 hover:text-slate-700"
              }`}
            >
              {choice.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function KeyTypeStockSection({ title, checked, onToggle, children }: { title: string; checked: boolean; onToggle: (value: boolean) => void; children: React.ReactNode }) {
  return (
    <section className={`rounded-2xl border ${checked ? "border-blue-200 bg-blue-50/40" : "border-slate-200 bg-slate-50"}`}>
      <div className="border-b border-inherit p-4"><SupplyToggle label={title} checked={checked} onChange={onToggle} /></div>
      {checked ? <div className="grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-3">{children}</div> : null}
    </section>
  );
}

function KeyBladeCodeField({ blankId, lishiId, items, suppliers, onSelect, onCreate }: {
  blankId: string;
  lishiId: string;
  items: StockItem[];
  suppliers: Supplier[];
  onSelect: (blankId: string, lishiId: string) => void;
  onCreate: (name: string, bladeQuantity: number, lishiQuantity: number, blankSupplierIds: string[], lishiSupplierIds: string[], blankPurchaseUrl: string, lishiPurchaseUrl: string) => Promise<void>;
}) {
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [bladeQuantity, setBladeQuantity] = useState("0");
  const [lishiQuantity, setLishiQuantity] = useState("0");
  const [blankSupplierIds, setBlankSupplierIds] = useState<string[]>([]);
  const [lishiSupplierIds, setLishiSupplierIds] = useState<string[]>([]);
  const [blankPurchaseUrl, setBlankPurchaseUrl] = useState("");
  const [lishiPurchaseUrl, setLishiPurchaseUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [fieldError, setFieldError] = useState("");
  const blanks = items.filter((item) => item.category === "key_blank" && item.active);
  const lishis = items.filter((item) => item.category === "lishi" && item.active);
  const pairs = blanks.flatMap((blank) => {
    const lishi = lishis.find((item) => item.name.trim().toLowerCase() === blank.name.trim().toLowerCase());
    return lishi ? [{ name: blank.name, blank, lishi }] : [];
  }).sort((a, b) => a.name.localeCompare(b.name, "en-GB", { numeric: true }));
  const selectedPair = pairs.find((pair) => pair.blank.id === blankId && pair.lishi.id === lishiId);

  async function addPair() {
    setBusy(true);
    setFieldError("");
    try {
      await onCreate(name.trim(), Number(bladeQuantity), Number(lishiQuantity), blankSupplierIds, lishiSupplierIds, blankPurchaseUrl, lishiPurchaseUrl);
      setAdding(false);
      setName("");
      setBladeQuantity("0");
      setLishiQuantity("0");
      setBlankSupplierIds([]);
      setLishiSupplierIds([]);
      setBlankPurchaseUrl("");
      setLishiPurchaseUrl("");
    } catch (error) {
      setFieldError(error instanceof Error ? error.message : "Unable to add key blade code.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <label className="block text-sm font-semibold text-slate-700">Key blade code
        <select value={adding ? "__add" : selectedPair?.name ?? ""} onChange={(event) => {
          if (event.target.value === "__add") {
            setAdding(true);
            return;
          }
          setAdding(false);
          const pair = pairs.find((entry) => entry.name === event.target.value);
          onSelect(pair?.blank.id ?? "", pair?.lishi.id ?? "");
        }} className="mt-2 h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-normal outline-none focus:border-[#1677FF] focus:ring-4 focus:ring-blue-100">
          <option value="">Select key blade code</option>
          {pairs.map((pair) => <option key={pair.name} value={pair.name}>{pair.name} · {Math.max(0, pair.blank.quantityOnHand)} blades · {Math.max(0, pair.lishi.quantityOnHand)} Lishis</option>)}
          <option value="__add">+ Add new key blade code</option>
        </select>
      </label>
      {selectedPair && !adding ? <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs font-bold"><span className={selectedPair.blank.quantityOnHand > 0 ? "text-emerald-700" : "text-red-700"}>{Math.max(0, selectedPair.blank.quantityOnHand)} key blades in stock{selectedPair.blank.quantityOnHand <= 0 ? " · Needs ordering" : ""}</span><span className={selectedPair.lishi.quantityOnHand > 0 ? "text-emerald-700" : "text-red-700"}>{Math.max(0, selectedPair.lishi.quantityOnHand)} Lishis in stock{selectedPair.lishi.quantityOnHand <= 0 ? " · Needs ordering" : ""}</span></div> : null}
      {adding ? <div className="mt-3 space-y-3"><input value={name} onChange={(event) => setName(event.target.value)} placeholder="Enter key blade code, e.g. HU101" className="h-10 w-full rounded-lg border px-3 text-sm"/><div className="grid gap-3 sm:grid-cols-2"><label className="text-xs font-bold text-slate-700">Key blades currently in stock<input type="number" min="0" value={bladeQuantity} onChange={(event) => setBladeQuantity(event.target.value)} className="mt-1 h-10 w-full rounded-lg border px-3 font-normal"/></label><label className="text-xs font-bold text-slate-700">Lishis currently in stock<input type="number" min="0" value={lishiQuantity} onChange={(event) => setLishiQuantity(event.target.value)} className="mt-1 h-10 w-full rounded-lg border px-3 font-normal"/></label></div><div className="grid gap-3 sm:grid-cols-2"><label className="text-xs font-bold text-slate-700">Key blade product URL (optional)<input type="url" value={blankPurchaseUrl} onChange={(event) => setBlankPurchaseUrl(event.target.value)} placeholder="https://supplier.com/product" className="mt-1 h-10 w-full rounded-lg border px-3 font-normal"/></label><label className="text-xs font-bold text-slate-700">Lishi product URL (optional)<input type="url" value={lishiPurchaseUrl} onChange={(event) => setLishiPurchaseUrl(event.target.value)} placeholder="https://supplier.com/product" className="mt-1 h-10 w-full rounded-lg border px-3 font-normal"/></label></div><div className="grid gap-3 sm:grid-cols-2"><SupplierChecklist title="Key blank suppliers" supplierIds={blankSupplierIds} suppliers={suppliers} onChange={setBlankSupplierIds}/><SupplierChecklist title="Lishi suppliers" supplierIds={lishiSupplierIds} suppliers={suppliers} onChange={setLishiSupplierIds}/></div><p className="text-xs text-slate-500">Supplier lists refresh when you return from Stock and suppliers.</p><button type="button" disabled={busy || !name.trim()} onClick={addPair} className="rounded-lg bg-[#1677FF] px-4 py-2 text-sm font-bold text-white">{busy ? "Adding…" : "Add key blade code"}</button></div> : null}
      {fieldError ? <p className="mt-2 text-xs font-semibold text-red-700">{fieldError}</p> : null}
    </div>
  );
}

function SupplierChecklist({ title, supplierIds, suppliers, onChange }: { title: string; supplierIds: string[]; suppliers: Supplier[]; onChange: (supplierIds: string[]) => void }) {
  const activeSuppliers = suppliers.filter((supplier) => supplier.active && supplier.category === "equipment");
  return <div><div className="flex items-center justify-between gap-2"><p className="text-xs font-bold text-slate-700">{title}</p><a href="/stock-control#suppliers" target="_blank" rel="noreferrer" className="text-xs font-bold text-[#1677FF]">+ Add supplier</a></div><div className="mt-2 max-h-32 space-y-1 overflow-y-auto rounded-lg border p-2">{activeSuppliers.map((supplier) => <label key={supplier.id} className="flex items-center gap-2 text-xs"><input type="checkbox" checked={supplierIds.includes(supplier.id)} onChange={(event) => onChange(event.target.checked ? [...supplierIds, supplier.id] : supplierIds.filter((id) => id !== supplier.id))}/><span>{supplier.name}</span></label>)}{activeSuppliers.length === 0 ? <p className="text-xs text-slate-500">No suppliers added yet.</p> : null}</div></div>;
}

function OemStockConfiguration({ name, creating, quantity, purchaseUrl, supplierIds, suppliers, batteries, batterySelection, fastestLeadTime, onQuantityChange, onPurchaseUrlChange, onSupplierChange, onBatteryChange }: { name: string; creating: boolean; quantity: string; purchaseUrl: string; supplierIds: string[]; suppliers: Supplier[]; batteries: StockItem[]; batterySelection: string; fastestLeadTime: string | null; onQuantityChange: (value: string) => void; onPurchaseUrlChange: (value: string) => void; onSupplierChange: (supplierIds: string[]) => void; onBatteryChange: (value: string) => void }) {
  return <div className="rounded-xl border border-slate-200 bg-white p-4 sm:col-span-2 lg:col-span-3">
    <p className="text-sm font-bold text-slate-800">{creating ? "Creating OEM stock item…" : name || "Select the vehicle generation first"}</p>
    {!creating && name ? <label className="mt-3 block text-xs font-bold text-slate-700">Battery <span className="text-red-600">*</span><select value={batterySelection} onChange={(event) => { if(event.target.value==="__add_battery"){window.open("/stock-control?addCategory=battery","_blank","noopener,noreferrer");return;} onBatteryChange(event.target.value); }} className="mt-1 h-10 w-full rounded-lg border bg-white px-3 font-normal"><option value="">Select battery</option>{batteries.map((battery) => <option key={battery.id} value={battery.id}>{battery.name} · {battery.quantityOnHand} in stock</option>)}<option value="included">Battery included</option><option value="none">No battery required</option><option value="__add_battery">+ Add new battery</option></select></label> : null}
    {!creating && name ? <div className="mt-3 grid gap-4 sm:grid-cols-2"><label className="text-xs font-bold text-slate-700">How many are currently in stock?<input type="number" min="0" value={quantity} onChange={(event) => onQuantityChange(event.target.value)} className="mt-1 h-10 w-full rounded-lg border px-3 font-normal"/></label><label className="text-xs font-bold text-slate-700">Product listing URL (optional)<input type="url" value={purchaseUrl} onChange={(event) => onPurchaseUrlChange(event.target.value)} placeholder="https://supplier.com/product" className="mt-1 h-10 w-full rounded-lg border px-3 font-normal"/></label><SupplierChecklist title="Possible suppliers" supplierIds={supplierIds} suppliers={suppliers} onChange={onSupplierChange}/></div> : null}
    {!creating && name && Number(quantity) === 0 ? <p className="mt-2 text-xs font-semibold text-blue-800">{fastestLeadTime ? `Fastest delivery: ${fastestLeadTime}` : "No supplier delivery method configured."}</p> : null}
  </div>;
}

function StockProductField({ label, selectPlaceholder, newProductPlaceholder, category, value, items, suppliers, catalogue = [], compatibleVehicleId = "", compatibilityLinks = [], locked = false, fastestLeadTime, onChange, onNewProductDraftChange }: {
  label: string;
  selectPlaceholder: string;
  newProductPlaceholder: string;
  category: string;
  value: string;
  items: StockItem[];
  suppliers: Supplier[];
  catalogue?: VehicleCatalogueOption[];
  compatibleVehicleId?: string;
  compatibilityLinks?: StockVehicleCompatibility[];
  locked?: boolean;
  fastestLeadTime: string | null;
  onChange: (value: string) => void;
  onNewProductDraftChange: (draft: NewStockProductDraft | null) => void;
}) {
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [purchaseUrl, setPurchaseUrl] = useState("");
  const [quantity, setQuantity] = useState("0");
  const [newSupplierIds, setNewSupplierIds] = useState<string[]>([]);
  const [newCompatibleVehicleIds, setNewCompatibleVehicleIds] = useState<string[]>([]);
  const [batterySelection, setBatterySelection] = useState("");
  const [showAdditionalCompatibility, setShowAdditionalCompatibility] = useState(false);
  const compatibleItemIds = new Set(compatibilityLinks.filter((row) => row.vehicleGenerationId === compatibleVehicleId).map((row) => row.stockItemId));
  const choices = items.filter((item) => item.category === category && item.active && (category !== "key_remote_aftermarket" || compatibleItemIds.has(item.id))).sort((a, b) => a.name.localeCompare(b.name));
  const selected = items.find((item) => item.id === value);

  useEffect(() => {
    onNewProductDraftChange(adding ? { category, name, purchaseUrl, quantity: Number(quantity), supplierIds: newSupplierIds, compatibleVehicleIds: newCompatibleVehicleIds, batterySelection } : null);
  }, [adding, batterySelection, category, name, purchaseUrl, newCompatibleVehicleIds, newSupplierIds, onNewProductDraftChange, quantity]);
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <label className="block text-sm font-semibold text-slate-700">{label}
        <select disabled={locked} value={adding ? "__add" : value} onChange={(event) => { if (event.target.value === "__add") { onChange(""); setAdding(true); setNewCompatibleVehicleIds(compatibleVehicleId ? [compatibleVehicleId] : []); setShowAdditionalCompatibility(false); } else { setAdding(false); setShowAdditionalCompatibility(false); onChange(event.target.value); } }} className="mt-2 h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-normal outline-none focus:border-[#1677FF] focus:ring-4 focus:ring-blue-100 disabled:bg-slate-100 disabled:text-slate-600">
          <option value="">{selectPlaceholder}</option>
          {choices.map((item) => <option key={item.id} value={item.id}>{item.name} · {Math.max(0, item.quantityOnHand)} in stock</option>)}
          {!locked ? <option value="__add">+ Add new product</option> : null}
        </select>
      </label>
      {category === "key_remote_aftermarket" && !adding && compatibleVehicleId && !choices.length ? <p className="mt-2 text-xs font-semibold text-amber-700">No aftermarket part is saved for this generation. Add one below.</p> : null}
      {selected && !adding ? <div className="mt-3 text-xs"><p className={`font-bold ${selected.quantityOnHand > 0 ? "text-emerald-700" : "text-red-700"}`}>{Math.max(0, selected.quantityOnHand)} in stock{selected.quantityOnHand <= 0 ? " · Needs ordering" : ""}</p>{selected.quantityOnHand <= 0 ? <p className="mt-1 font-semibold text-blue-800">{fastestLeadTime ? `Fastest delivery: ${fastestLeadTime}` : "No supplier delivery method configured."}</p> : null}</div> : null}
      {adding ? <div className="mt-3 space-y-3">
        <input value={name} onChange={(event) => setName(event.target.value)} placeholder={newProductPlaceholder} className="h-10 w-full rounded-lg border px-3 text-sm"/>
        <label className="block text-xs font-bold text-slate-700">Product listing URL (optional)<input type="url" value={purchaseUrl} onChange={(event) => setPurchaseUrl(event.target.value)} placeholder="https://supplier.com/product" className="mt-1 h-10 w-full rounded-lg border px-3 text-sm font-normal"/></label>
        <label className="block text-xs font-bold text-slate-700">Current stock<input type="number" min="0" value={quantity} onChange={(event) => setQuantity(event.target.value)} placeholder="Quantity in stock" className="mt-1 h-10 w-full rounded-lg border px-3 text-sm font-normal"/></label>
        <label className="block text-xs font-bold text-slate-700">Battery <span className="text-red-600">*</span><select value={batterySelection} onChange={(event) => { if(event.target.value==="__add_battery"){window.open("/stock-control?addCategory=battery","_blank","noopener,noreferrer");return;} setBatterySelection(event.target.value); }} className="mt-1 h-10 w-full rounded-lg border bg-white px-3 font-normal"><option value="">Select battery</option>{items.filter((item) => item.category === "battery" && item.active).map((battery) => <option key={battery.id} value={battery.id}>{battery.name} · {battery.quantityOnHand} in stock</option>)}<option value="included">Battery included</option><option value="none">No battery required</option><option value="__add_battery">+ Add new battery</option></select></label>
        <div><div className="flex items-center justify-between gap-2"><p className="text-xs font-bold text-slate-700">Possible suppliers</p><a href="/stock-control#suppliers" target="_blank" rel="noreferrer" className="text-xs font-bold text-[#1677FF]">+ Add supplier</a></div><div className="mt-2 max-h-32 space-y-1 overflow-y-auto rounded-lg border p-2">{suppliers.filter((supplier) => supplier.active && supplier.category === "equipment").map((supplier) => <label key={supplier.id} className="flex items-center gap-2 text-xs"><input type="checkbox" checked={newSupplierIds.includes(supplier.id)} onChange={(event) => setNewSupplierIds((current) => event.target.checked ? [...current, supplier.id] : current.filter((id) => id !== supplier.id))}/><span>{supplier.name}</span></label>)}{!suppliers.some((supplier) => supplier.active && supplier.category === "equipment") ? <p className="text-xs text-slate-500">No equipment suppliers added yet.</p> : null}</div><p className="mt-1 text-xs text-slate-500">The list refreshes when you return from Stock and suppliers.</p></div>
        {category === "key_remote_aftermarket" ? <div><p className="mb-2 text-xs font-bold text-slate-700">Compatible cars</p><VehicleCompatibilityPicker catalogue={catalogue} value={newCompatibleVehicleIds} onChange={setNewCompatibleVehicleIds} compact showSearch={showAdditionalCompatibility} lockedIds={compatibleVehicleId?[compatibleVehicleId]:[]}/><button type="button" onClick={()=>setShowAdditionalCompatibility(current=>!current)} className="mt-2 rounded-lg border px-3 py-2 text-xs font-bold text-blue-700">{showAdditionalCompatibility?"Hide compatible car search":"Add other compatible cars"}</button></div> : null}
      </div> : null}
    </div>
  );
}

function SupplyToggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <label className={`flex min-h-16 cursor-pointer items-center justify-between gap-4 rounded-xl border px-4 py-3 transition ${checked ? "border-blue-200 bg-blue-50" : "border-slate-200 bg-slate-50"}`}>
      <span className="block text-sm font-bold text-slate-800">{label}</span>
      <input type="checkbox" role="switch" checked={checked} onChange={(event) => onChange(event.target.checked)} aria-label={label} className="h-5 w-5 accent-[#1677FF]" />
    </label>
  );
}

function PowerSupplyField({ value, items, onChange }: { value: PowerSupplyRequirement; items: StockItem[]; onChange: (value: PowerSupplyRequirement) => void }) {
  const available = items
    .filter((item) => item.category === "power_supply" && item.active)
    .reduce((total, item) => total + item.quantityOnHand, 0);
  return (
    <div>
      <label className="block text-sm font-semibold text-slate-700">Power supply required?
        <select value={value ?? "unknown"} onChange={(event) => onChange(event.target.value === "unknown" ? null : event.target.value as PowerSupplyRequirement)} className="mt-2 h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-normal outline-none transition focus:border-[#1677FF] focus:ring-4 focus:ring-blue-100">
          <option value="unknown">Not selected</option><option value="required">Required</option><option value="not_required">Not required</option><option value="optional">Optional</option>
        </select>
      </label>
      {value === "required" ? <p className={`mt-2 text-xs font-bold ${available > 0 ? "text-emerald-700" : "text-red-700"}`}>{available > 0 ? `${available} power ${available === 1 ? "supply" : "supplies"} in stock` : "Not compatible until a power supply is in stock"} · <a href="/stock-control" target="_blank" rel="noreferrer" className="underline">Manage stock</a></p> : null}
    </div>
  );
}

function PhotoField({ label, existingUrl, file, removed, disabled, onFile, onRemove }: { label: string; existingUrl: string | null; file: File | null; removed: boolean; disabled: boolean; onFile: (file: File) => void; onRemove: () => void }) {
  const [localUrl, setLocalUrl] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [fileError, setFileError] = useState("");

  function acceptFile(next: File | null | undefined) {
    if (disabled || !next) return;
    if (!["image/jpeg", "image/png", "image/webp", "image/gif"].includes(next.type)) {
      setFileError("Use a JPG, PNG, WebP or GIF image.");
      return;
    }
    if (next.size > 8 * 1024 * 1024) {
      setFileError("Photo must be 8 MB or smaller.");
      return;
    }
    setFileError("");
    onFile(next);
  }

  useEffect(() => {
    if (!file) return;
    let active = true;
    const reader = new FileReader();
    reader.addEventListener("load", () => {
      if (active && typeof reader.result === "string") setLocalUrl(reader.result);
    });
    reader.readAsDataURL(file);
    return () => {
      active = false;
      reader.abort();
    };
  }, [file]);
  const preview = file ? localUrl : (!removed ? existingUrl : null);
  return (
    <div>
      <p className="text-sm font-semibold text-slate-700">{label}</p>
      <div
        className={`relative mt-2 flex aspect-[4/3] items-center justify-center overflow-hidden rounded-xl border-2 border-dashed bg-slate-50 outline-none transition ${
          dragActive ? "border-[#1677FF] bg-blue-50 ring-4 ring-blue-100" : "border-slate-300 focus:border-[#1677FF] focus:ring-4 focus:ring-blue-100"
        } ${disabled ? "cursor-default opacity-70" : "cursor-copy"}`}
        tabIndex={disabled ? -1 : 0}
        aria-label={`${label}. Drop or paste an image here.`}
        onDragEnter={(event) => {
          event.preventDefault();
          if (!disabled) setDragActive(true);
        }}
        onDragOver={(event) => {
          event.preventDefault();
          if (!disabled) setDragActive(true);
        }}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node)) setDragActive(false);
        }}
        onDrop={(event) => {
          event.preventDefault();
          setDragActive(false);
          acceptFile(Array.from(event.dataTransfer.files).find((item) => item.type.startsWith("image/")) ?? event.dataTransfer.files[0]);
        }}
        onPaste={(event) => {
          const pastedImage = Array.from(event.clipboardData.items)
            .find((item) => item.kind === "file" && item.type.startsWith("image/"))
            ?.getAsFile();
          if (pastedImage) {
            event.preventDefault();
            acceptFile(pastedImage);
          }
        }}
      >
        {preview ? <img src={preview} alt={label} className="h-full w-full object-cover" /> : <div className="px-4 text-center text-slate-400"><Upload className="mx-auto h-6 w-6" /><p className="mt-2 text-xs font-semibold">Drop or paste photo here</p></div>}
        {preview && !disabled ? <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-black/65 px-3 py-2 text-center text-[11px] font-semibold text-white">Drop or paste to replace</div> : null}
        {preview ? <button type="button" onClick={onRemove} aria-label={`Remove ${label}`} className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-black/70 text-white hover:bg-black"><X className="h-4 w-4" /></button> : null}
      </div>
      <label className="mt-2 flex h-10 cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50">
        <Upload className="h-4 w-4" /> {preview ? "Replace photo" : "Upload photo"}
        <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="sr-only" onChange={(event) => { acceptFile(event.target.files?.[0]); event.target.value = ""; }} />
      </label>
      {fileError ? <p className="mt-2 text-xs font-medium text-red-600">{fileError}</p> : null}
    </div>
  );
}
