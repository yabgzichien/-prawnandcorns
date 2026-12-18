'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { Scan } from 'lucide-react';
import { campusArAsset, campusArLaunch, type CampusArMode, type CampusArLaunch } from '@/lib/campus-ar';
import { useApp } from '@/lib/state';

const noSubscribe = () => () => {};
// Google Scene Viewer rejects GLB files over 15 MB on Android.
const ANDROID_SCENE_VIEWER_MAX_BYTES = 15 * 1024 * 1024;

function browserSupportsAr() {
  let quickLook = false;
  try { quickLook = document.createElement('a').relList.supports('ar'); } catch { /* unsupported browser */ }
  return !!campusArLaunch(navigator.userAgent, navigator.maxTouchPoints, quickLook, location.origin, false);
}

function buildArOverlay(): HTMLDivElement {
  const overlay = document.createElement('div');
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-label', 'XMUM Campus AR');
  overlay.style.cssText = 'position:fixed;inset:0;z-index:9999;display:flex;flex-direction:column;justify-content:space-between;padding:max(1rem,env(safe-area-inset-top)) 1rem max(1.25rem,env(safe-area-inset-bottom));pointer-events:none;font-family:system-ui,-apple-system,sans-serif;color:#fff;';
  overlay.innerHTML = [
    '<div style="display:flex;justify-content:center;">',
    '<p data-ar-status role="status" style="margin:0;max-width:22rem;border-radius:9999px;background:rgba(7,20,33,0.82);padding:0.55rem 1rem;text-align:center;font-size:0.85rem;font-weight:600;backdrop-filter:blur(8px);">Starting AR camera...</p>',
    '</div>',
    '<div style="display:flex;justify-content:center;gap:0.75rem;pointer-events:auto;">',
    '<button type="button" data-ar-reset style="min-height:44px;border:1px solid rgba(255,255,255,0.28);border-radius:9999px;background:rgba(7,20,33,0.86);color:#fff;padding:0.6rem 1.15rem;font-size:0.875rem;font-weight:600;">Center model</button>',
    '<button type="button" data-ar-exit style="min-height:44px;border:0;border-radius:9999px;background:#ffffff;color:#071421;padding:0.6rem 1.25rem;font-size:0.875rem;font-weight:700;">Exit AR</button>',
    '</div>',
  ].join('');
  document.body.appendChild(overlay);
  return overlay;
}

export function CampusArEntry({ mode }: { mode: CampusArMode }) {
  const { showToast } = useApp();
  const [launch, setLaunch] = useState<{ value: CampusArLaunch; mode: CampusArMode; asset: string } | null>(null);
  const [detailed, setDetailed] = useState(false);
  const [webXrSupported, setWebXrSupported] = useState(false);
  const [launchingXr, setLaunchingXr] = useState(false);
  const supported = useSyncExternalStore(noSubscribe, browserSupportsAr, () => false);

  useEffect(() => {
    let cancelled = false;
    if (!/Android/i.test(navigator.userAgent) || !window.isSecureContext || !navigator.xr?.isSessionSupported) return;
    navigator.xr.isSessionSupported('immersive-ar')
      .then((ok) => { if (!cancelled) setWebXrSupported(ok); })
      .catch(() => { if (!cancelled) setWebXrSupported(false); });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    const link = document.createElement('a');
    let quickLook = false;
    try { quickLook = link.relList.supports('ar'); } catch { /* unsupported browser */ }
    const controller = new AbortController();
    const arParam = new URLSearchParams(location.search).get('ar');
    const isAndroid = /Android/i.test(navigator.userAgent);
    // Android Scene Viewer aborts on 28-29 MB detailed GLBs; default to the 460 KB model on Android unless ?ar=detail.
    const wantsDetail = isAndroid ? arParam === 'detail' : arParam !== 'lite';
    async function resolveLaunch() {
      for (const detail of wantsDetail ? [true, false] : [false]) {
        const candidate = campusArLaunch(navigator.userAgent, navigator.maxTouchPoints, quickLook, location.origin, detail, mode);
        if (!candidate) return;
        const asset = campusArAsset(mode, detail, candidate.kind === 'ios' ? 'usdz' : 'glb');
        try {
          const response = await fetch(asset, { method: 'HEAD', signal: controller.signal });
          const type = response.headers.get('content-type') ?? '';
          const size = Number(response.headers.get('content-length') ?? 0);
          if (controller.signal.aborted) return;
          if (candidate.kind === 'android' && detail && size > ANDROID_SCENE_VIEWER_MAX_BYTES) continue;
          if (response.ok && /^(model\/|application\/octet-stream)/i.test(type)) {
            setDetailed(detail);
            setLaunch({ value: candidate, mode, asset });
            return;
          }
        } catch {
          if (controller.signal.aborted) return;
        }
      }
    }
    void resolveLaunch();
    return () => controller.abort();
  }, [mode]);

  if (!supported) return null;
  if (!launch || launch.mode !== mode) {
    return (
      <span role="status" aria-label="Preparing AR scene" className="glass grid h-11 w-11 shrink-0 place-items-center rounded-full opacity-50">
        <Scan size={21} aria-hidden="true" />
      </span>
    );
  }

  if (launch.value.kind === 'android' && webXrSupported) {
    const startAndroidAr = async () => {
      if (launchingXr || !navigator.xr) return;
      setLaunchingXr(true);
      const overlay = buildArOverlay();
      try {
        // Request the XR session before lazy-importing Three.js so Chrome keeps user activation.
        const session = await navigator.xr.requestSession('immersive-ar', {
          optionalFeatures: ['hit-test', 'local-floor', 'dom-overlay'],
          domOverlay: { root: overlay },
        } as XRSessionInit);
        const { mountWebXrCampusAr } = await import('./WebXrCampusAr');
        await mountWebXrCampusAr(session, overlay, launch.asset);
      } catch (error) {
        overlay.remove();
        if (error instanceof DOMException && (error.name === 'NotAllowedError' || error.name === 'SecurityError')) {
          showToast('Camera permission is required for AR view.');
        } else {
          // Fall back to Google Scene Viewer using the lightweight 460 KB campus GLB.
          window.location.href = launch.value.href;
        }
      } finally {
        setLaunchingXr(false);
      }
    };

    return (
      <button
        type="button"
        disabled={launchingXr}
        onClick={() => void startAndroidAr()}
        aria-label="View campus in AR"
        title="View campus in AR"
        className="press glass flex h-11 w-11 shrink-0 items-center justify-center rounded-full disabled:opacity-50"
      >
        <Scan size={21} aria-hidden="true" />
      </button>
    );
  }

  // Quick Look requires an anchor with one image child. The accessible name is provided by aria-label.
  return (
    <a
      href={launch.value.href}
      rel={launch.value.kind === 'ios' ? 'ar' : undefined}
      aria-label={`View campus in AR (${detailed ? `detailed ${mode} model` : 'simplified daytime model'})`}
      title={`View campus in AR (${detailed ? `detailed ${mode} model` : 'simplified daytime model'})`}
      className="press glass flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {launch.value.kind === 'ios' ? <img src="/ar/campus-ar-icon.svg" alt="" width={21} height={21} /> : <Scan size={21} aria-hidden="true" />}
    </a>
  );
}
