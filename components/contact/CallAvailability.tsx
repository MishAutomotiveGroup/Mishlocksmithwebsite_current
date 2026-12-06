"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import type { PublicCallAvailability } from "@/lib/call-availability";

const unavailable: PublicCallAvailability = { available: false, reason: null, closesAt: null };
const closed: PublicCallAvailability = { available: false, reason: "outside_hours", closesAt: null };
const CallAvailabilityContext = createContext(unavailable);

function checkClosingTime(status: PublicCallAvailability) {
  return status.closesAt && Date.parse(status.closesAt) <= Date.now() ? closed : status;
}

export function CallAvailabilityProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState(unavailable);
  const requestRevision = useRef(0);

  const refresh = useCallback(async () => {
    const revision = ++requestRevision.current;
    try {
      const response = await fetch("/api/call-availability", { cache: "no-store" });
      if (!response.ok) throw new Error("Call availability request failed");
      const body = await response.json() as PublicCallAvailability;
      if (revision === requestRevision.current) setStatus(checkClosingTime(body));
    } catch {
      if (revision === requestRevision.current) setStatus(unavailable);
    }
  }, []);

  useEffect(() => {
    const initial = window.setTimeout(() => void refresh(), 0);
    const interval = window.setInterval(() => void refresh(), 60_000);
    const onFocus = () => {
      setStatus(checkClosingTime);
      void refresh();
    };
    const onVisibility = () => { if (document.visibilityState === "visible") onFocus(); };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      requestRevision.current += 1;
      window.clearTimeout(initial);
      window.clearInterval(interval);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [refresh]);

  useEffect(() => {
    if (!status.available || !status.closesAt) return;
    const cutoff = Date.parse(status.closesAt);
    if (!Number.isFinite(cutoff)) return;
    const timer = window.setTimeout(() => {
      setStatus((current) => current.closesAt === status.closesAt ? closed : current);
    }, Math.max(0, cutoff - Date.now()));
    return () => window.clearTimeout(timer);
  }, [status.available, status.closesAt]);

  return <CallAvailabilityContext.Provider value={status}>{children}</CallAvailabilityContext.Provider>;
}

export function useCallAvailability() {
  return useCallAvailabilityStatus().available;
}

export function useCallAvailabilityStatus() {
  return useContext(CallAvailabilityContext);
}

export function CallLink(props: React.ComponentPropsWithoutRef<"a">) {
  return useCallAvailability() ? <a {...props} /> : null;
}
