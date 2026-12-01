export type CampusArMode = "day" | "sunset" | "night";

export function campusArAsset(mode: CampusArMode, detailed: boolean, extension: "glb" | "usdz") {
  return `/ar/compass-campus${detailed ? `-detail-${mode}` : ""}.${extension}`;
}

export type CampusArLaunch = { kind: 'ios' | 'android'; href: string };

export function campusArLaunch(agent: string, touches: number, quickLook: boolean, origin: string, detailed = false, mode: CampusArMode = "day"): CampusArLaunch | null {
  if (/Android/i.test(agent)) {
    const site = new URL(origin);
    if (site.protocol !== 'https:') return null;
    const params = new URLSearchParams({ file: new URL(campusArAsset(mode,detailed,"glb"), site).href, mode: 'ar_preferred', title: 'XMUM Compass' });
    const fallback = encodeURIComponent(new URL('/hub?section=map&view=3d', site).href);
    return { kind: 'android', href: `intent://arvr.google.com/scene-viewer/1.0?${params}#Intent;scheme=https;package=com.google.android.googlequicksearchbox;action=android.intent.action.VIEW;S.browser_fallback_url=${fallback};end;` };
  }
  if (quickLook && (/iPad|iPhone|iPod/i.test(agent) || (/Macintosh/i.test(agent) && touches > 1))) {
    return { kind: 'ios', href: campusArAsset(mode,detailed,"usdz") };
  }
  return null;
}
