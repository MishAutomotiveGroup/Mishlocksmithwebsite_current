"use client";

import { useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, Clock3, X } from "lucide-react";

export type SharedAvailabilitySlot = { startsAt: string; label: string; travelMinutes?: number; pricePence?: number; anchorType?: "operating_base" | "previous_appointment" | "live_location"; available?: boolean; unavailableReason?: string };

const londonDateParts = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/London",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const dayName = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", weekday: "short" });
const dayNumber = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", day: "numeric" });
const monthName = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", month: "short" });
const hourLabel = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "2-digit", minute: "2-digit" });

function dateKey(value: string) {
  const parts = londonDateParts.formatToParts(new Date(value));
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

function hourKey(value: string) {
  const parts = hourLabel.formatToParts(new Date(value));
  return parts.find((part) => part.type === "hour")?.value ?? "";
}

function groupHours(slots: SharedAvailabilitySlot[]) {
  const map = new Map<string, SharedAvailabilitySlot[]>();
  for (const slot of slots) {
    const key = hourKey(slot.startsAt);
    map.set(key, [...(map.get(key) ?? []), slot]);
  }
  return [...map.entries()];
}

export default function AvailabilitySlotPicker({ slots, value, onChange }: { slots: SharedAvailabilitySlot[]; value: string; onChange: (value: string) => void }) {
  const dayCarousel = useRef<HTMLDivElement>(null);
  const groups = useMemo(() => {
    const map = new Map<string, SharedAvailabilitySlot[]>();
    for (const slot of slots) {
      const key = dateKey(slot.startsAt);
      map.set(key, [...(map.get(key) ?? []), slot]);
    }
    return [...map.entries()];
  }, [slots]);
  const availableSlots = useMemo(() => slots.filter((slot) => slot.available !== false), [slots]);
  const selectedSlotDate = value ? dateKey(value) : "";
  const [selectedDate, setSelectedDate] = useState("");
  const [expandedHour, setExpandedHour] = useState<string | null | undefined>(undefined);

  if (!groups.length) return <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm font-semibold text-amber-800">No feasible appointments were found in the next 28 days.</p>;

  const firstAvailableDate = groups.find(([, daySlots]) => daySlots.some((slot) => slot.available !== false))?.[0] ?? groups[0][0];
  const activeDate = selectedSlotDate || (groups.some(([key]) => key === selectedDate) ? selectedDate : firstAvailableDate);
  const visible = groups.find(([key]) => key === activeDate)?.[1] ?? groups[0][1];
  const hourGroups = groupHours(visible);
  const firstAvailableHour = hourGroups.find(([, hourSlots]) => hourSlots.some((slot) => slot.available !== false))?.[0] ?? hourGroups[0][0];
  const activeHour = expandedHour === undefined
    ? firstAvailableHour
    : expandedHour && hourGroups.some(([key]) => key === expandedHour)
      ? expandedHour
      : "";
  const earliest = availableSlots[0];

  function chooseDate(key: string, daySlots: SharedAvailabilitySlot[]) {
    setSelectedDate(key);
    setExpandedHour(groupHours(daySlots).find(([, hourSlots]) => hourSlots.some((slot) => slot.available !== false))?.[0] ?? groupHours(daySlots)[0]?.[0] ?? "");
    onChange("");
  }

  function scrollDays(direction: number) {
    dayCarousel.current?.scrollBy({ left: direction * 260, behavior: "smooth" });
  }

  return <section className="space-y-4">
    {earliest ? <div className="rounded-xl border border-blue-200 bg-blue-50 p-4"><p className="text-xs font-bold uppercase tracking-wide text-blue-700">Earliest available</p><p className="mt-1 text-lg font-extrabold text-slate-950">{earliest.label}</p></div> : <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm font-semibold text-amber-800">No appointments are currently available in the next 28 days.</p>}

    <div>
      <div className="mb-2 flex items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-extrabold text-slate-900">Choose a day<span aria-hidden="true" className="text-red-600"> *</span></h3>
        </div>
        <div className="flex gap-1">
          <button type="button" onClick={() => scrollDays(-1)} aria-label="Show earlier dates" className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-300 bg-white text-slate-700 hover:border-[#1677FF] hover:text-[#1677FF]"><ChevronLeft className="h-4 w-4" /></button>
          <button type="button" onClick={() => scrollDays(1)} aria-label="Show later dates" className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-300 bg-white text-slate-700 hover:border-[#1677FF] hover:text-[#1677FF]"><ChevronRight className="h-4 w-4" /></button>
        </div>
      </div>
      <div ref={dayCarousel} role="radiogroup" aria-label="Available appointment days" className="flex snap-x gap-2 overflow-x-auto pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {groups.map(([key, daySlots]) => {
          const selected = key === activeDate;
          const dayAvailable = daySlots.some((slot) => slot.available !== false);
          const date = new Date(daySlots[0].startsAt);
          return <button key={key} type="button" role="radio" aria-checked={selected} onClick={() => chooseDate(key, daySlots)} className={`relative min-w-[82px] snap-start rounded-xl border px-3 py-3 text-center transition ${selected ? "border-[#1677FF] bg-[#1677FF] text-white shadow-sm" : dayAvailable ? "border-slate-300 bg-white text-slate-800 hover:border-[#1677FF] hover:bg-blue-50" : "border-slate-200 bg-slate-100 text-slate-400"}`}>
            <span className={`block text-xs font-bold uppercase ${selected ? "text-white/80" : "text-slate-500"}`}>{dayName.format(date)}</span>
            <span className="mt-0.5 block text-xl font-extrabold leading-none">{dayNumber.format(date)}</span>
            <span className={`mt-1 block text-xs font-semibold ${selected ? "text-white/80" : "text-slate-500"}`}>{monthName.format(date)}</span>
            {!dayAvailable ? <X aria-label="No available times" className="absolute right-1.5 top-1.5 h-3.5 w-3.5" /> : null}
          </button>;
        })}
      </div>
    </div>

    <div>
      <p className="text-xs text-slate-500">Tap an hour to select exact appointment time<span aria-hidden="true" className="text-red-600"> *</span></p>
      <div className="mt-3 space-y-2">
        {hourGroups.map(([hour, hourSlots]) => {
          const open = hour === activeHour;
          const availableCount = hourSlots.filter((slot) => slot.available !== false).length;
          const panelId = `appointment-hour-${activeDate}-${hour}`;
          return <div key={hour} className={`overflow-hidden rounded-xl border transition ${open ? "border-[#1677FF] bg-blue-50/50" : "border-slate-300 bg-white"}`}>
            <button type="button" aria-expanded={open} aria-controls={panelId} onClick={() => { if (open) { setExpandedHour(null); return; } setExpandedHour(hour); if (!hourSlots.some((slot) => slot.startsAt === value)) onChange(""); }} className="flex min-h-12 w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-blue-50">
              <span className="flex items-center gap-2 font-extrabold text-slate-900"><Clock3 className="h-4 w-4 text-[#1677FF]" /> {hour}:00</span>
              <span className="flex items-center gap-2 text-xs font-semibold text-slate-500">{availableCount ? `${availableCount} ${availableCount === 1 ? "time" : "times"}` : "Unavailable"}<ChevronDown className={`h-4 w-4 transition-transform ${open ? "rotate-180 text-[#1677FF]" : ""}`} /></span>
            </button>
            {open ? <div id={panelId} className="border-t border-blue-200 px-3 pb-3 pt-2">
              <div role="radiogroup" aria-label={`Available appointment times from ${hour}:00`} className="grid grid-cols-4 gap-1.5 sm:gap-2">
                {hourSlots.map((slot) => {
                  const selected = value === slot.startsAt;
                  const available = slot.available !== false;
                  const time = hourLabel.format(new Date(slot.startsAt));
                  return <button key={slot.startsAt} type="button" role="radio" aria-checked={selected} aria-disabled={!available} disabled={!available} title={available ? `Select ${time}` : "This time is no longer available"} onClick={() => onChange(slot.startsAt)} className={`flex min-h-11 items-center justify-center gap-1 rounded-xl border px-1 py-2 text-xs font-extrabold transition sm:px-2 sm:text-sm ${selected ? "border-[#1677FF] bg-[#1677FF] text-white" : available ? "border-slate-300 bg-white text-slate-900 hover:border-[#1677FF] hover:bg-blue-50" : "cursor-not-allowed border-slate-200 bg-slate-200 text-slate-500"}`}>{available ? time : <><span className="line-through decoration-2">{time}</span><X className="h-3.5 w-3.5 shrink-0" /></>}</button>;
                })}
              </div>
            </div> : null}
          </div>;
        })}
      </div>
    </div>
  </section>;
}
