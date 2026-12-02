"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";

const CallAvailabilityContext = createContext(false);

export function CallAvailabilityProvider({ children }: { children: React.ReactNode }) {
  const [available, setAvailable] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const response = await fetch("/api/call-availability", { cache: "no-store" });
      if (!response.ok) throw new Error("Call availability request failed");
      const body = await response.json() as { available?: boolean };
      setAvailable(body.available === true);
    } catch {
      setAvailable(false);
    }
  }, []);

  useEffect(() => {
    const initial = window.setTimeout(() => void refresh(), 0);
    const interval = window.setInterval(() => void refresh(), 60_000);
    const onFocus = () => void refresh();
    const onVisibility = () => { if (document.visibilityState === "visible") void refresh(); };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(interval);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [refresh]);

  return <CallAvailabilityContext.Provider value={available}>{children}</CallAvailabilityContext.Provider>;
}

export function useCallAvailability() {
  return useContext(CallAvailabilityContext);
}
