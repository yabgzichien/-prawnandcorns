"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUp, Pause, Play, RotateCcw } from "lucide-react";
import { CampusCanvas, type CanvasHandle } from "@/components/map/CampusCanvas";
import { useJourneyRecorder } from "@/components/map/useJourneyRecorder";
import { journeyFrame, parseJourney, prepareJourney, simulatedBridgeJourney, type Journey } from "@/lib/navigation/journey";
import { captureExtension, matchesCapture } from "@/lib/navigation/journey-media";
import { WALK_STOPS, type MapWalk } from "@/lib/navigation/route";
import type { PlaceKind } from "@/lib/data/campus";

const kinds = new Set<PlaceKind>(["teaching", "residence", "sports", "food", "landmark"]);
const format = (ms: number) => `${Math.floor(ms / 60_000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`;

export default function JourneyLab() {
  const [journey, setJourney] = useState<Journey>(simulatedBridgeJourney);
  const [builtin, setBuiltin] = useState(true);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [destination, setDestination] = useState("bridge-south");
  const [consent, setConsent] = useState(false);
  const [videoConsent, setVideoConsent] = useState(false);
  const [notice, setNotice] = useState("");
  const [footage, setFootage] = useState<Blob | null>(null);
  const [matched, setMatched] = useState(false);
  const [mediaError, setMediaError] = useState("");
  const [mediaDuration, setMediaDuration] = useState(0);
  const [videoUrl, setVideoUrl] = useState("");
  const [offset, setOffset] = useState(0);
  const canvas = useRef<CanvasHandle>(null);
  const video = useRef<HTMLVideoElement>(null);
  const recordingVideo = useRef<HTMLVideoElement>(null);
  const selection = useRef(0);
  const recorder = useJourneyRecorder();
  const prepared = useMemo(() => prepareJourney(journey), [journey]);
  const frame = useMemo(() => journeyFrame(prepared, time), [prepared, time]);
  const walk: MapWalk = useMemo(() => ({ route: frame.route, fix: frame.fix, remainingPath: frame.remainingPath }), [frame]);
  const busy = recorder.recording || recorder.finalizing;
  const active = playing && time < journey.duration && !busy;
  const footageVisible = !!footage && !!videoUrl && !mediaError && time / 1000 >= offset && time / 1000 - offset < (mediaDuration || (matched && journey.capture ? (journey.capture.endMs - journey.capture.startMs) / 1000 : 0)) && (!matched || time <= (journey.capture?.endMs ?? 0));

  useEffect(() => {
    const el = recordingVideo.current;
    if (el && recorder.preview) { el.srcObject = recorder.preview; void el.play().catch(() => {}); }
    return () => { if (el) el.srcObject = null; };
  }, [recorder.preview]);

  useEffect(() => {
    if (!active) return;
    let last = performance.now();
    let id = 0;
    let accumulated = 0;
    const tick = (now: number) => {
      const delta = Math.max(0, Math.min(200, now - last)) * speed;
      last = now;
      accumulated += delta;
      if (accumulated >= 80) { const step = accumulated; accumulated = 0; setTime(t => Math.min(journey.duration, t + step)); }
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [active, speed, journey.duration]);
  useEffect(() => {
    const pause = () => { if (document.hidden) setPlaying(false); };
    document.addEventListener("visibilitychange", pause);
    return () => document.removeEventListener("visibilitychange", pause);
  }, []);
  useEffect(() => {
    if (!footage) return;
    const url = URL.createObjectURL(footage);
    const id = requestAnimationFrame(() => setVideoUrl(url));
    return () => { cancelAnimationFrame(id); URL.revokeObjectURL(url); };
  }, [footage]);
  useEffect(() => {
    const el = video.current;
    if (!el || !videoUrl || !el.readyState) return;
    const seconds = time / 1000 - offset;
    const target = Math.max(0, Math.min(el.duration || 0, seconds));
    if (Number.isFinite(target) && Math.abs(el.currentTime - target) > 0.3) el.currentTime = target;
    el.playbackRate = speed;
    if (active && footageVisible) { if (el.paused) void el.play().catch(() => {}); }
    else if (!el.paused) el.pause();
  }, [time, offset, active, speed, videoUrl, footageVisible]);

  function load(next: Journey, isBuiltin = false, clip: Blob | null = null) {
    selection.current++;
    setPlaying(false); setTime(0); setJourney(next); setBuiltin(isBuiltin); setFootage(clip); setVideoUrl(""); setOffset(clip && next.capture ? next.capture.startMs / 1000 : 0); setNotice(""); setMediaError(""); setMediaDuration(0); setMatched(!!clip && !!next.capture);
  }
  async function attachFootage(file: File) {
    if (file.size > 300_000_000) { setNotice("Footage must be smaller than 300 MB."); return; }
    const id = ++selection.current;
    setFootage(file); setMatched(false); setOffset(0); setVideoUrl(""); setMediaError(""); setMediaDuration(0); setNotice("");
    const capture = journey.capture;
    if (!capture) return;
    const matches = await matchesCapture(file, capture);
    if (selection.current !== id) return;
    setMatched(matches);
    if (matches) { setOffset(capture.startMs / 1000); setNotice("Matching captured footage found. Recorded start offset applied."); }
    else setNotice("This clip does not match the recorded file. Manual alignment only.");
  }
  async function importFile(file: File) {
    if (file.size > 1_500_000) { setNotice("Journey file is too large."); return; }
    const id = ++selection.current;
    try { const parsed = parseJourney(JSON.parse(await file.text())); if (selection.current === id) load(parsed); }
    catch { if (selection.current === id) setNotice("Invalid journey file. Only the supported JSON sensor format can be imported."); }
  }
  function download(blob: Blob, filename: string) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = filename; a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function exportRecording(recorded: Journey) { download(new Blob([JSON.stringify(recorded, null, 2)], { type: "application/json" }), "compass-journey.json"); }
  const state = frame.tracking.arrived ? "Arrived at mapped outdoor stop" : frame.route?.roadPreview ? "Road preview only" : frame.cue.kind === "direction" ? frame.instruction ?? "Heading unavailable" : frame.cue.kind === "location" ? "Accurate location unavailable" : frame.cue.kind === "off-path" ? "Off the mapped route" : "Waiting for mapped route";

  return <main className="mx-auto max-w-5xl space-y-5 px-4 py-6 sm:px-6">
    <Link href="/hub?section=map" className="text-sm font-medium text-label-2">Back to campus map</Link>
    <header className="space-y-2"><p className="text-xs font-semibold uppercase tracking-wide text-label-2">Presentation and testing</p><h1 className="text-2xl font-semibold">Journey replay lab</h1><p className="text-sm text-label-2">Replay sensor inputs through the actual navigation engine. Replay never requests your current location or camera.</p></header>
    <section hidden={busy} aria-label="Journey playback" className="space-y-3 rounded-2xl border border-sep bg-surface p-3 sm:p-4">
      <div className="flex flex-wrap items-start justify-between gap-2"><div><p className="text-xs font-semibold uppercase text-label-2" data-journey-source={journey.source}>{journey.source === "recorded" ? "Recorded sensor input (file-declared)" : "Simulated sensor input"}</p><h2 className="font-semibold">{prepared.destination.label}</h2></div><button type="button" className="press btn btn-plain min-h-11" disabled={busy} onClick={() => load(simulatedBridgeJourney(), true)}>Load simulated journey</button></div>
      <div className="grid gap-3 lg:grid-cols-2">
        <div className="relative h-72 overflow-hidden rounded-2xl bg-surface-2 sm:h-80"><CampusCanvas ref={canvas} selected={null} kinds={kinds} pins={[]} walk={walk} follow onSelect={() => {}} /></div>
        <div className="relative grid min-h-64 place-items-center overflow-hidden rounded-2xl bg-[#102238] text-white">
          {footage && videoUrl && <video ref={video} src={videoUrl} muted playsInline preload="metadata" className={`absolute inset-0 h-full w-full object-contain ${footageVisible ? "" : "invisible"}`} onLoadedMetadata={() => { const el = video.current; if (el) { const duration = Number.isFinite(el.duration) ? el.duration : matched && journey.capture ? (journey.capture.endMs - journey.capture.startMs) / 1000 : 0; setMediaDuration(duration); if (duration > 0) el.currentTime = Math.max(0, Math.min(duration, time / 1000 - offset)); } }} onDurationChange={() => { const el = video.current; if (el && Number.isFinite(el.duration)) setMediaDuration(el.duration); }} onError={() => setMediaError("Video cannot be played by this browser. Sensor replay is still available.")} />}
          <div className="relative flex flex-col items-center gap-3 p-4 text-center"><p className="rounded-full bg-[#102238]/95 px-3 py-1 text-xs" data-footage-alignment={matched ? "matched" : "manual"}>{!footage ? "Sensor replay, no camera footage" : matched ? "Matched captured footage, approximate sync" : "Locally attached footage, manual alignment"}</p>
            {footage && !footageVisible && <p className="rounded-lg bg-[#102238]/95 p-2 text-xs">{mediaError || "No video frame at this replay time, or metadata is loading."}</p>}
            {frame.angle !== null && <div data-replay-arrow="true" className="grid size-24 place-items-center rounded-full bg-[#102238]/95 ring-1 ring-white/25"><ArrowUp size={56} className="text-[#90ceff]" style={{ transform: `rotate(${frame.angle}deg)` }} /></div>}
            <div className="rounded-xl bg-[#102238]/95 p-3"><p data-replay-status="true" className="font-semibold">{state}</p>{frame.progress && <p className="mt-1 text-sm">{frame.progress.instruction}, {frame.progress.nextDistance} m to next step</p>}{frame.progress && <p className="text-sm">{frame.progress.remaining} m remaining</p>}</div>
          </div>
        </div>
      </div>
      <div className="flex items-center justify-between text-sm tabular-nums"><span>{format(time)}</span><span>{format(journey.duration)}</span></div>
      <input aria-label="Journey timeline" type="range" min={0} max={journey.duration} step={100} value={time} onChange={e => { setPlaying(false); setTime(Number(e.target.value)); }} disabled={busy} className="w-full accent-accent" />
      <div className="flex flex-wrap items-center gap-2"><button type="button" className="press btn btn-primary min-h-11" disabled={busy} onClick={() => { if (active) setPlaying(false); else { if (time >= journey.duration) setTime(0); setPlaying(true); } }}>{active ? <Pause size={17} /> : <Play size={17} />}{active ? "Pause" : "Play"}</button><button type="button" className="press btn btn-plain min-h-11" disabled={busy} onClick={() => { setPlaying(false); setTime(0); }}><RotateCcw size={17} /> Reset</button><label className="flex items-center gap-2 text-sm">Speed<select aria-label="Playback speed" value={speed} onChange={e => setSpeed(Number(e.target.value))} className="min-h-11 rounded-xl border border-sep bg-surface-2 px-2"><option value={1}>1x</option><option value={2}>2x</option><option value={4}>4x</option></select></label></div>
      {builtin && <div className="flex flex-wrap gap-2">{[[0,"Start"],[7000,"Wrong direction"],[20000,"Poor GPS"],[25000,"Recovery"],[50000,"Arrival"]].map(([t,label]) => <button type="button" key={label} disabled={busy} className="press btn btn-plain min-h-11" onClick={() => { setPlaying(false); setTime(Number(t)); }}>{label}</button>)}</div>}
      <div className="grid gap-3 border-t border-sep pt-3 sm:grid-cols-2"><label className="space-y-1 text-sm"><span className="block font-medium">Import journey JSON</span><input type="file" accept="application/json,.json" disabled={busy} onChange={e => { const f = e.target.files?.[0]; if (f) void importFile(f); e.target.value = ""; }} className="w-full text-sm" /></label><label className="space-y-1 text-sm"><span className="block font-medium">Attach local campus footage (optional)</span><input type="file" accept="video/*" disabled={busy} onChange={e => { const f = e.target.files?.[0]; if (f) void attachFootage(f); e.target.value = ""; }} className="w-full text-sm" /></label></div>
      {footage && <div className="flex flex-wrap items-center gap-2 text-sm"><label>Footage starts at replay second <input aria-label="Footage start offset" type="number" min={0} max={300} step={0.1} value={offset} onChange={e => { selection.current++; setMatched(false); setOffset(Math.max(0, Math.min(300, Number(e.target.value) || 0))); }} className="w-20 rounded-lg border border-sep bg-surface-2 p-2" /></label><button type="button" className="press btn btn-plain min-h-11" onClick={() => { selection.current++; setFootage(null); setVideoUrl(""); setMatched(false); setMediaDuration(0); setNotice(""); }}>Remove footage</button><p className="text-label-2">{matched ? "File matches capture metadata. Timing is approximate, not frame-exact." : "Align the clip manually. The clip is not evidence of simultaneous recording."}</p></div>}
      {notice && <p role="alert" className="text-sm text-label-2">{notice}</p>}
    </section>
    <section aria-label="Journey recorder" className="space-y-3 rounded-2xl border border-sep bg-surface p-4"><h2 className="font-semibold">Record campus sensor inputs</h2><p className="text-sm text-label-2">Location and compass readings, with optional rear-camera footage. Up to 5 minutes. Microphone stays off. Avoid recording bystanders without permission. Stops when you leave the page. Data stays in memory until you explicitly export it. Record only with appropriate permission and do not share private location history.</p>
      <label className="block text-sm">Destination<select value={destination} onChange={e => setDestination(e.target.value)} disabled={busy} className="mt-1 block min-h-11 w-full rounded-xl border border-sep bg-surface-2 px-3">{WALK_STOPS.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}</select></label>
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={consent} disabled={busy} onChange={e => setConsent(e.target.checked)} className="mt-1" />I consent to record my campus location and compass readings for this journey.</label>
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={videoConsent} disabled={busy} onChange={e => setVideoConsent(e.target.checked)} className="mt-1" />Also record rear-camera video (no audio).</label>
      {recorder.preview && <video ref={recordingVideo} autoPlay muted playsInline aria-label="Recording camera preview" className="max-h-80 w-full rounded-xl bg-black object-contain" />}
      <div className="flex flex-wrap gap-2"><button type="button" className="press btn btn-primary min-h-11" disabled={!consent || busy} onClick={() => { load(simulatedBridgeJourney(), true); recorder.start(destination, videoConsent); }}>Start sensor recording</button>{recorder.recording && <button type="button" className="press btn btn-plain min-h-11" onClick={recorder.stop}>Stop recording</button>}</div>
      {recorder.recording && <p className="font-medium text-sm">Recording: {recorder.count} samples</p>}{recorder.finalizing && <p role="status" className="text-sm">Finalizing recording locally...</p>}{recorder.message && <p role="status" className="text-sm text-label-2">{recorder.message}</p>}
      {recorder.recorded && <div className="flex flex-wrap gap-2"><button type="button" className="press btn btn-primary min-h-11" onClick={() => load(recorder.recorded!, false, recorder.clip)}>Review recorded journey</button><button type="button" className="press btn btn-plain min-h-11" onClick={() => exportRecording(recorder.recorded!)}>Export sensor JSON</button>{recorder.clip && <button type="button" className="press btn btn-plain min-h-11" onClick={() => download(recorder.clip!, "compass-journey." + captureExtension(recorder.clip!.type))}>Export recorded video</button>}<button type="button" className="press btn btn-plain min-h-11" onClick={() => { if (journey === recorder.recorded) load(simulatedBridgeJourney(), true); recorder.discard(); }}>Discard recording</button></div>}
    </section>
  </main>;
}
