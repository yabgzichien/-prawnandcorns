'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { Scan } from 'lucide-react';
import { campusArAsset, campusArLaunch, type CampusArMode, type CampusArLaunch } from '@/lib/campus-ar';

const noSubscribe = () => () => {};
function browserSupportsAr() {
  let quickLook = false;
  try { quickLook = document.createElement('a').relList.supports('ar'); } catch { /* unsupported browser */ }
  return !!campusArLaunch(navigator.userAgent,navigator.maxTouchPoints,quickLook,location.origin,false);
}

export function CampusArEntry({mode}: {mode: CampusArMode}) {
  const [launch, setLaunch] = useState<{value:CampusArLaunch; mode:CampusArMode} | null>(null);
  const [detailed, setDetailed] = useState(false);
  const supported = useSyncExternalStore(noSubscribe,browserSupportsAr,()=>false);
  useEffect(() => {
    const link = document.createElement('a');
    let quickLook = false;
    try { quickLook = link.relList.supports('ar'); } catch { /* unsupported browser */ }
    const controller = new AbortController();
    // Detailed exports are local development assets until real-device QA passes.
    const wantsDetail = process.env.NODE_ENV === 'development' && new URLSearchParams(location.search).get('ar') === 'detail';
    async function resolveLaunch() {
      for (const detail of wantsDetail ? [true, false] : [false]) {
        const candidate = campusArLaunch(navigator.userAgent, navigator.maxTouchPoints, quickLook, location.origin, detail, mode);
        if (!candidate) return;
        const asset = campusArAsset(mode,detail,candidate.kind === 'ios' ? 'usdz' : 'glb');
        try {
          const response = await fetch(asset, { method: 'HEAD', signal: controller.signal });
          const type = response.headers.get('content-type') ?? '';
          if (controller.signal.aborted) return;
          if (response.ok && /^(model\/|application\/octet-stream)/i.test(type)) {
            setDetailed(detail); setLaunch({value:candidate,mode}); return;
          }
        } catch { if (controller.signal.aborted) return; }
      }
    }
    void resolveLaunch();
    return () => controller.abort();
  }, [mode]);
  if (!supported) return null;
  if (!launch || launch.mode !== mode) return <span role="status" aria-label="Preparing AR scene" className="glass grid h-11 w-11 shrink-0 place-items-center rounded-full opacity-50"><Scan size={21} aria-hidden="true"/></span>;
  // Quick Look requires an anchor with one image child. The accessible name is provided by aria-label.
  return <a href={launch.value.href} rel={launch.value.kind === 'ios' ? 'ar' : undefined} aria-label={`View campus in AR (${detailed ? `detailed ${mode} model` : 'simplified daytime model'})`} title={`View campus in AR (${detailed ? `detailed ${mode} model` : 'simplified daytime model'})`} className="press glass flex h-11 w-11 shrink-0 items-center justify-center rounded-full">
    {/* eslint-disable-next-line @next/next/no-img-element */}
    {launch.value.kind === 'ios' ? <img src="/ar/campus-ar-icon.svg" alt="" width={21} height={21} /> : <Scan size={21} aria-hidden="true" />}
  </a>;
}
