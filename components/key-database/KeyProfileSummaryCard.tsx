import { KeyRound } from "lucide-react";
import { formatPrice, type KeyProfileOptionView } from "@/lib/key-records";

export default function KeyProfileSummaryCard({
  recordId,
  profileName,
  vehicleLabel,
  oemKeyPhotoUrl,
  options,
}: {
  recordId: string;
  profileName: string;
  vehicleLabel: string;
  oemKeyPhotoUrl: string | null;
  options: KeyProfileOptionView[];
}) {
  const canDo = options.some((option) => option.available);
  return (
    <article className={`overflow-hidden rounded-2xl border-2 bg-white shadow-sm ${canDo ? "border-emerald-400" : "border-red-400"}`}>
      <div className={`px-4 py-2 text-sm font-extrabold text-white ${canDo ? "bg-emerald-600" : "bg-red-600"}`}>
        {canDo ? "Compatible — we can do this key" : "Not compatible — we cannot do this key"}
      </div>
      <div className="grid sm:grid-cols-[12rem_minmax(0,1fr)]">
        <div className="flex min-h-48 items-center justify-center bg-slate-100 p-3">
          {oemKeyPhotoUrl ? (
            <img src={oemKeyPhotoUrl} alt={`OEM key profile ${profileName}`} className="h-48 w-full object-contain" />
          ) : (
            <div className="flex flex-col items-center gap-2 text-slate-400"><KeyRound className="h-10 w-10" /><span className="text-xs font-semibold">No OEM key photo</span></div>
          )}
        </div>
        <div className="min-w-0 p-4 sm:p-5">
          <h3 className="text-lg font-extrabold text-slate-900">{profileName || "Unnamed OEM key profile"}</h3>
          <p className="mt-1 text-sm font-semibold text-slate-500">{vehicleLabel}</p>
          <div className="mt-4 overflow-hidden rounded-xl border border-slate-200">
            {options.map((option) => (
              <div key={option.keyType} className="grid grid-cols-[7.25rem_minmax(0,1fr)] border-b border-slate-200 last:border-b-0 sm:grid-cols-[8.5rem_minmax(0,1fr)]">
                <div className="bg-slate-50 p-3">
                  <p className="text-xs font-bold uppercase tracking-wide text-slate-500">{option.label}</p>
                  <p className="mt-1 font-extrabold text-slate-900">{option.pricePence === null ? "Price not set" : formatPrice(option.pricePence)}</p>
                </div>
                <div className={`p-3 text-sm font-bold ${option.available ? "text-emerald-700" : "text-red-700"}`}>
                  <p className="text-[11px] uppercase tracking-wide text-slate-500">Lead time</p>
                  <p className="mt-1">{option.leadTime}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="border-t border-slate-200 p-4">
        <a href={`/key-database?record=${encodeURIComponent(recordId)}`} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#171C22] px-5 py-2.5 text-sm font-extrabold text-white hover:bg-black">
          Open key record
        </a>
      </div>
    </article>
  );
}
