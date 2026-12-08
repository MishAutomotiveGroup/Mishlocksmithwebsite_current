import type { ReactNode } from "react";

type QuoteTheme = "light" | "dark";
export type VehicleEntryMode = "registration" | "manual";

export function InstantQuoteCard({
  theme = "light", service, heading = "Get an instant quote", headingId, description, children, testId,
}: {
  theme?: QuoteTheme;
  service: string;
  heading?: string;
  headingId: string;
  description: string;
  children: ReactNode;
  testId?: string;
}) {
  const dark = theme === "dark";
  return (
    <div
      className={`mx-auto max-w-3xl rounded-2xl border p-5 shadow-lg sm:p-8 ${dark ? "border-slate-700 bg-slate-900 text-white" : "bg-white text-[#171C22]"}`}
      data-testid={testId}
    >
      <p className={`text-xs font-bold uppercase tracking-[0.14em] ${dark ? "text-blue-400" : "text-[#1677FF]"}`}>{service}</p>
      <h2 id={headingId} className="mt-1 text-2xl font-extrabold">{heading}</h2>
      <p className={`mt-2 text-sm ${dark ? "text-slate-300" : "text-slate-600"}`}>{description}</p>
      {children}
    </div>
  );
}

const entryModes = [
  { value: "registration", label: "Use registration" },
  { value: "manual", label: "Select manually" },
] as const;

export function VehicleEntryToggle({
  mode, onChange, disabled = false, theme = "light",
}: {
  mode: VehicleEntryMode;
  onChange: (mode: VehicleEntryMode) => void;
  disabled?: boolean;
  theme?: QuoteTheme;
}) {
  const dark = theme === "dark";
  const active = dark ? "bg-slate-700 text-white shadow" : "bg-white shadow";
  const inactive = dark ? "text-slate-300 hover:text-white" : "text-slate-500";
  return (
    <div className={`grid grid-cols-2 rounded-xl p-1 ${dark ? "bg-slate-950" : "bg-slate-100"}`}>
      {entryModes.map(({ value, label }) => (
        <button
          key={value}
          type="button"
          disabled={disabled}
          aria-pressed={mode === value}
          onClick={() => onChange(value)}
          className={`rounded-lg px-3 py-2.5 text-sm font-bold ${mode === value ? active : inactive}`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
