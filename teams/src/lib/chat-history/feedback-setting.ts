const KEY = "xmum-compass:automatic-reaction-followups";
const EVENT = "compass:reaction-setting";
let fallback = true;

export function readAutomaticReactionFollowUps(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const value = window.localStorage.getItem(KEY);
    return value === null ? fallback : value !== "off";
  } catch { return fallback; }
}
export function subscribeAutomaticReactionFollowUps(listener: () => void): () => void {
  window.addEventListener("storage", listener);
  window.addEventListener(EVENT, listener);
  return () => {
    window.removeEventListener("storage", listener);
    window.removeEventListener(EVENT, listener);
  };
}
export function setAutomaticReactionFollowUps(enabled: boolean): void {
  fallback = enabled;
  try { window.localStorage.setItem(KEY, enabled ? "on" : "off"); } catch {}
  window.dispatchEvent(new Event(EVENT));
}
export const serverAutomaticReactionFollowUps = () => true;
