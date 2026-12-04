import { useEffect, useState } from "react";
import { gpsToCampus, walkingCourse, type Fix } from "@/lib/navigation/route";

export type LocationReading =
  | { kind: "finding" | "paused" | "denied" | "unavailable" | "timeout" | "unsupported" }
  | { kind: "fix"; fix: Fix; receivedAt: number };

export function useWalkingLocation(enabled: boolean, attempt: number, onFix: (fix: Fix, now: number) => void) {
  const [reading, setReading] = useState<{ attempt: number; value: LocationReading }>();
  useEffect(() => {
    if (!enabled) return;
    const publish = (value: LocationReading) => setReading({ attempt, value });
    if (!window.isSecureContext || !navigator.geolocation) {
      publish({ kind: "unsupported" });
      return;
    }

    const geo = navigator.geolocation;
    let watch: number | undefined;
    let generation = 0;
    let denied = false;
    let lastTimestamp = -Infinity;
    let previousFix: Fix | null = null;

    function stop() {
      generation++;
      if (watch !== undefined) geo.clearWatch(watch);
      watch = undefined;
    }

    function resume() {
      if (document.hidden || watch !== undefined || denied) return;
      const active = ++generation;
      lastTimestamp = -Infinity;
      previousFix = null;
      publish({ kind: "finding" });
      watch = geo.watchPosition(
        ({ coords, timestamp }) => {
          if (active !== generation || document.hidden || timestamp <= lastTimestamp) return;
          lastTimestamp = timestamp;
          const fix: Fix = {
            kind: "device", point: gpsToCampus(coords.latitude, coords.longitude), accuracy: coords.accuracy, at: timestamp,
          };
          fix.course = walkingCourse(fix, previousFix, coords.heading, coords.speed);
          if (!previousFix || fix.at - previousFix.at >= 5_000) previousFix = fix;
          const receivedAt = Date.now();
          publish({ kind: "fix", fix, receivedAt });
          onFix(fix, receivedAt);
        },
        (error) => {
          if (active !== generation || document.hidden) return;
          if (error.code === 1) {
            denied = true;
            stop();
          }
          publish({ kind: error.code === 1 ? "denied" : error.code === 3 ? "timeout" : "unavailable" });
        },
        { enableHighAccuracy: true, maximumAge: 0, timeout: 12_000 },
      );
    }

    function pause() {
      stop();
      if (!denied) publish({ kind: "paused" });
    }

    function syncVisibility() {
      if (document.hidden) pause();
      else resume();
    }

    document.addEventListener("visibilitychange", syncVisibility);
    window.addEventListener("pagehide", pause);
    window.addEventListener("pageshow", resume);
    syncVisibility();
    return () => {
      stop();
      document.removeEventListener("visibilitychange", syncVisibility);
      window.removeEventListener("pagehide", pause);
      window.removeEventListener("pageshow", resume);
    };
  }, [enabled, attempt, onFix]);

  return enabled && reading?.attempt === attempt ? reading.value : null;
}
