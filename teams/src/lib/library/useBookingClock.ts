"use client";

import { useEffect, useState } from "react";

/** Refresh time-sensitive slots and labels at minute boundaries and on returning to the tab. */
export function useBookingClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function refresh() {
      clearTimeout(timer);
      setNow(new Date());
      timer = setTimeout(refresh, 60000 - Date.now() % 60000);
    }
    refresh();
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  return now;
}
