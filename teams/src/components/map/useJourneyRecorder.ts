import { useCallback, useEffect, useRef, useState } from "react";
import { cameraPose } from "@/lib/navigation/camera-guidance";
import { JOURNEY_MAX_EVENTS, JOURNEY_MAX_MS, JOURNEY_MAX_VIDEO_BYTES, parseJourney, supportedCaptureMime, type Journey, type JourneyEvent } from "@/lib/navigation/journey";
import { describeCapture } from "@/lib/navigation/journey-media";
import { fixIssue, gpsToCampus, resolveWalkStop, walkingCourse, type Fix } from "@/lib/navigation/route";

type Runtime = { stop: () => void };
type Orientation = DeviceOrientationEvent & { webkitCompassHeading?: number; webkitCompassAccuracy?: number };

/** Explicit, bounded, in-memory capture. No network requests or background recording. */
export function useJourneyRecorder() {
  const runtime = useRef<Runtime | null>(null);
  const [recording, setRecording] = useState(false);
  const [count, setCount] = useState(0);
  const [message, setMessage] = useState("");
  const [recorded, setRecorded] = useState<Journey | null>(null);
  const [clip, setClip] = useState<Blob | null>(null);
  const [preview, setPreview] = useState<MediaStream | null>(null);
  const [finalizing, setFinalizing] = useState(false);
  const stop = useCallback(() => runtime.current?.stop(), []);
  useEffect(() => {
    const hide = () => { if (document.hidden) stop(); };
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", stop);
    return () => { document.removeEventListener("visibilitychange", hide); window.removeEventListener("pagehide", stop); stop(); };
  }, [stop]);

  function start(destination: string, withVideo = false) {
    if (runtime.current || !resolveWalkStop(destination)) return;
    if (!window.isSecureContext || !navigator.geolocation) { setMessage("Recording requires trusted HTTPS and location support."); return; }
    const origin = performance.now();
    const elapsed = () => Math.min(JOURNEY_MAX_MS, Math.max(0, Math.round(performance.now() - origin)));
    const events: JourneyEvent[] = [];
    let watch: number | undefined;
    let stopped = false;
    let lastPoseAt = -Infinity;
    let previous: Fix | null = null;
    let previousTimestamp = -Infinity;
    let lastCountAt = -Infinity;
    let media: MediaRecorder | null = null;
    let camera: MediaStream | null = null;
    let videoStart: number | null = null;
    let videoEnd = 0;
    let mediaStopped = false;
    let videoFailed = false;
    let bytes = 0;
    const chunks: Blob[] = [];
    let videoDone: (() => void) | undefined;
    const releaseCamera = () => { camera?.getTracks().forEach(track => track.stop()); camera = null; setPreview(null); };
    const append = (event: JourneyEvent) => {
      if (stopped || document.hidden) return;
      if (events.length >= JOURNEY_MAX_EVENTS) { finish(); return; }
      events.push(event);
      if (event.t - lastCountAt >= 500) { setCount(events.length); lastCountAt = event.t; }
    };
    function orientation(event: DeviceOrientationEvent) {
      const sample = event as Orientation;
      if (!event.absolute && event.type !== "deviceorientationabsolute" && typeof sample.webkitCompassHeading !== "number") return;
      const t = elapsed();
      if (t - lastPoseAt < 100) return;
      lastPoseAt = t;
      append({ t, type: "pose", pose: cameraPose({ alpha: event.alpha, beta: event.beta, gamma: event.gamma,
        absolute: event.absolute || event.type === "deviceorientationabsolute", webkitCompassHeading: sample.webkitCompassHeading, webkitCompassAccuracy: sample.webkitCompassAccuracy }) });
    }
    function finish() {
      if (stopped) return;
      stopped = true;
      const duration = elapsed();
      if (watch !== undefined) navigator.geolocation.clearWatch(watch);
      window.clearTimeout(timer);
      window.removeEventListener("deviceorientation", orientation);
      window.removeEventListener("deviceorientationabsolute", orientation);
      setRecording(false); setCount(events.length); setFinalizing(true);
      // MediaRecorder emits its final dataavailable asynchronously after stop.
      const done = new Promise<void>(resolve => {
        videoDone = resolve;
        if (!media || mediaStopped) { resolve(); return; }
        if (media.state === "inactive") return;
        try { media.stop(); } catch { videoFailed = true; resolve(); }
      });
      videoEnd = duration;
      releaseCamera();
      void (async () => {
        let timeout: number | undefined;
        try {
          await Promise.race([done, new Promise<void>(resolve => { timeout = window.setTimeout(() => { videoFailed = true; resolve(); }, 3500); })]);
          if (!events.some(e => e.type === "fix")) { setMessage("Recording stopped without a campus location sample. No recording retained."); return; }
          let capture;
          let captured: Blob | null = null;
          const mime = media?.mimeType || chunks[0]?.type || "";
          if (!videoFailed && videoStart !== null && videoEnd > videoStart && bytes > 0 && supportedCaptureMime(mime)) {
            try { captured = new Blob(chunks, { type: mime }); capture = await describeCapture(captured, videoStart, videoEnd); }
            catch { captured = null; }
          }
          setRecorded(parseJourney({ version: 1, source: "recorded", destination, duration, events, capture }));
          setClip(captured);
          setMessage(captured ? "Sensor and camera recording ready. Review before exporting both files." : withVideo ? "Sensor recording ready. Camera footage was unavailable or incomplete." : "Recording finished. Review it locally before exporting.");
        } catch { setMessage("The recording could not be validated. Nothing was retained."); }
        finally { if (timeout !== undefined) window.clearTimeout(timeout); chunks.length = 0; runtime.current = null; setFinalizing(false); }
      })();
    }
    runtime.current = { stop: finish };
    setRecorded(null); setClip(null); setRecording(true); setCount(0); setMessage("Recording campus sensor data. Keep your attention on your surroundings.");
    const timer = window.setTimeout(finish, JOURNEY_MAX_MS);
    // Request motion within the original button gesture; location may still record if motion is denied.
    const motion = window.DeviceOrientationEvent as (typeof DeviceOrientationEvent & { requestPermission?: (absolute?: boolean) => Promise<PermissionState> }) | undefined;
    // Motion and camera answer in any order, so one notice must not hide the other.
    let motionNote: "" | "not allowed" | "unavailable" = "";
    let cameraOff = false;
    const notice = () => {
      if (stopped) return;
      if (cameraOff && motionNote) setMessage(`Rear camera unavailable and motion ${motionNote}. Recording location only.`);
      else if (cameraOff) setMessage("Rear camera unavailable. Recording sensors only.");
      else if (motionNote) setMessage(`Motion ${motionNote}. Recording location only.`);
    };
    function listen() {
      if (stopped) return;
      window.addEventListener("deviceorientation", orientation);
      window.addEventListener("deviceorientationabsolute", orientation);
    }
    if (motion?.requestPermission) {
      try { void motion.requestPermission(true).then(value => { if (value === "granted") listen(); else { motionNote = "not allowed"; notice(); } }, () => { motionNote = "unavailable"; notice(); }); }
      catch { motionNote = "unavailable"; notice(); }
    } else if (motion) listen();
    if (withVideo) {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
        setMessage("Video recording is unsupported. Recording sensors only.");
      } else {
        void navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { exact: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 24, max: 30 } } }).then(stream => {
          if (stopped || document.hidden) { stream.getTracks().forEach(track => track.stop()); return; }
          camera = stream;
          const video = stream.getVideoTracks();
          if (!video.length || video.some(track => track.getSettings().facingMode === "user")) throw new Error("Rear camera unavailable");
          const mimeType = ["video/mp4", "video/webm;codecs=vp8", "video/webm"].find(type => MediaRecorder.isTypeSupported(type));
          media = new MediaRecorder(stream, { ...(mimeType ? { mimeType } : {}), videoBitsPerSecond: 1_500_000 });
          if (!supportedCaptureMime(media.mimeType || mimeType || "")) throw new Error("Unsupported recording format");
          media.onstart = () => { if (!stopped) { videoStart = elapsed(); setPreview(stream); setMessage("Recording sensors and rear camera. Microphone off."); } };
          media.ondataavailable = event => {
            if (videoFailed || mediaStopped || !event.data.size) return;
            if (bytes + event.data.size > JOURNEY_MAX_VIDEO_BYTES) { videoFailed = true; chunks.length = 0; finish(); return; }
            chunks.push(event.data); bytes += event.data.size;
          };
          media.onstop = () => { mediaStopped = true; if (!stopped) { videoFailed = true; finish(); } videoDone?.(); };
          media.onerror = () => { videoFailed = true; finish(); };
          video.forEach(track => track.addEventListener("ended", () => { if (!stopped) { videoFailed = true; finish(); } }, { once: true }));
          media.start(1000);
        }).catch(() => { if (stopped) return; releaseCamera(); videoFailed = true; cameraOff = true; notice(); });
      }
    }
    try {
      watch = navigator.geolocation.watchPosition(({ coords, timestamp }) => {
        if (stopped || timestamp <= previousTimestamp) return;
        previousTimestamp = timestamp;
        const wall = Date.now();
        const fix: Fix = { kind: "device", point: gpsToCampus(coords.latitude, coords.longitude), accuracy: coords.accuracy, at: timestamp };
        // Do not retain coordinates outside the campus or old/non-finite readings.
        if (fixIssue({ ...fix, accuracy: 1 }, wall) || !Number.isFinite(fix.accuracy) || fix.accuracy <= 0 || fix.accuracy > 100_000) {
          append({ t: elapsed(), type: "location-unavailable" }); previous = null; return;
        }
        const course = walkingCourse(fix, previous, coords.heading, coords.speed);
        if (!previous || timestamp - previous.at >= 5000) previous = fix;
        append({ t: elapsed(), type: "fix", point: fix.point, accuracy: fix.accuracy, age: Math.max(0, wall - timestamp), course });
      }, error => {
        append({ t: elapsed(), type: "location-unavailable" }); previous = null;
        if (error.code === 1) finish();
        else if (!stopped) setMessage("Location unavailable. Waiting for another campus fix.");
      }, { enableHighAccuracy: true, maximumAge: 0, timeout: 12_000 });
      if (stopped && watch !== undefined) navigator.geolocation.clearWatch(watch);
    } catch { finish(); }
  }
  return { recording, finalizing, count, message, recorded, clip, preview, start, stop, discard: () => { setRecorded(null); setClip(null); setMessage("Recording discarded."); } };
}
