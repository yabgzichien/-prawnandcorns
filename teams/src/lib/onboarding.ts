/**
 * Remembers whether the first-run connection sheet has been finished or skipped. Saved in this browser only.
 * If storage is blocked, the answer is kept for the current page session so the sheet does not keep returning.
 */
export const ONBOARDING_KEY = "compass:onboarding:v1";
export const ONBOARDING_EVENT = "compass:onboarding";
export const WELCOME_BRIEFING_KEY = "compass:welcome-briefing:v1";
/** The name the visitor typed on the demo sign-in step. A display name only, never a credential. */
export const STUDENT_NAME_KEY = "compass:student-name:v1";

export type OnboardingState = "none" | "done" | "skipped";
type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

let remembered: OnboardingState | null = null;
let rememberedName: string | null = null;
let rememberedBriefing: "none" | "pending" | "delivered" = "none";

function store(): StorageLike | null {
  try { return typeof localStorage === "undefined" ? null : localStorage; } catch { return null; }
}

function announce() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(ONBOARDING_EVENT));
}

export function readOnboarding(storage: StorageLike | null = store()): OnboardingState {
  try {
    const value = storage?.getItem(ONBOARDING_KEY);
    if (value === "done" || value === "skipped") return value;
  } catch { /* fall through to the session answer */ }
  return remembered ?? "none";
}

/** Returns false when the answer could only be kept for this page session. */
export function writeOnboarding(value: "done" | "skipped", storage: StorageLike | null = store()): boolean {
  let saved = false;
  try {
    if (storage) { storage.setItem(ONBOARDING_KEY, value); saved = true; }
  } catch { saved = false; }
  remembered = saved ? null : value;
  announce();
  return saved;
}

/** Only a completed first-run flow requests a briefing, not a legacy "done" flag. */
export function readWelcomeBriefing(storage: StorageLike | null = store()): "none" | "pending" | "delivered" {
  try {
    const value = storage?.getItem(WELCOME_BRIEFING_KEY);
    if (value === "pending" || value === "delivered") return value;
  } catch {}
  return rememberedBriefing;
}

export function writeWelcomeBriefing(value: "pending" | "delivered", storage: StorageLike | null = store()): void {
  rememberedBriefing = value;
  try { storage?.setItem(WELCOME_BRIEFING_KEY, value); } catch {}
  announce();
}

/** Called by Reset demo so the next run starts with the welcome flow again and asks for a name. */
export function clearOnboarding(storage: StorageLike | null = store()): void {
  remembered = null;
  rememberedName = null;
  rememberedBriefing = "none";
  try { storage?.removeItem(ONBOARDING_KEY); storage?.removeItem(STUDENT_NAME_KEY); storage?.removeItem(WELCOME_BRIEFING_KEY); } catch { /* nothing to clear */ }
  announce();
}

/** Trims a typed name for display: no control characters, single spaces, at most 40 characters. Empty means none. */
export function cleanStudentName(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw.replace(/[\p{C}<>{}\[\]\\]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 40).trim();
}

/** The saved display name, or null when the visitor has not typed one. */
export function readStudentName(storage: StorageLike | null = store()): string | null {
  try {
    const value = cleanStudentName(storage?.getItem(STUDENT_NAME_KEY));
    if (value) return value;
  } catch { /* fall through to the session answer */ }
  return rememberedName;
}

/** Saves the typed name; an empty name goes back to the demo name. Returns false when it could only be kept for this page session. */
export function writeStudentName(raw: string, storage: StorageLike | null = store()): boolean {
  const value = cleanStudentName(raw);
  let saved = false;
  try {
    if (storage) { if (value) storage.setItem(STUDENT_NAME_KEY, value); else storage.removeItem(STUDENT_NAME_KEY); saved = true; }
  } catch { saved = false; }
  rememberedName = saved || !value ? null : value;
  announce();
  return saved;
}

export function subscribeOnboarding(fn: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (e: StorageEvent) => { if (e.key === null || e.key === ONBOARDING_KEY || e.key === STUDENT_NAME_KEY || e.key === WELCOME_BRIEFING_KEY) fn(); };
  window.addEventListener(ONBOARDING_EVENT, fn);
  window.addEventListener("storage", onStorage);
  return () => { window.removeEventListener(ONBOARDING_EVENT, fn); window.removeEventListener("storage", onStorage); };
}
