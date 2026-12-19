import { flushSync } from "react-dom";
import { SECTIONS, type HubSection } from "@/components/hub/sections";
import { LIVE_SCREEN_ACTIONS } from "@/lib/live-protocol";

// Only app-authored, explicitly tagged view controls inside the active tool.
// Never interpret a model argument as a selector, URL, button caption or form input.
export function controlVoiceScreen(
  action: unknown,
  current: HubSection | undefined,
  root: HTMLElement | null,
  open: (section: HubSection) => void,
  chat: () => void,
) {
  const page = current && root?.querySelector<HTMLElement>(`[data-tool-page="${current}"]`);
  const buttons = page ? Array.from(page.querySelectorAll<HTMLButtonElement>("button[data-live-control]"))
    .filter(button => !button.disabled && !button.closest('[inert],[hidden],[aria-hidden="true"]') && button.getClientRects().length > 0) : [];
  const controls = buttons.map(button => button.dataset.liveControl!);
  const screen = current ?? "chat";
  if (action === "inspect") {
    const selected = buttons.filter(b => b.getAttribute("aria-selected") === "true").map(b => b.dataset.liveControl);
    const route = page?.querySelector<HTMLElement>("[data-live-destination]")?.dataset.liveDestination;
    return { ok: true, screen, controls, selected, route, pages: SECTIONS.map(s => s.id) };
  }
  if (typeof action !== "string" || !LIVE_SCREEN_ACTIONS.includes(action)) return { ok: false, error: "That is not a supported view." };
  if (action === "chat") {
    flushSync(chat);
    return { ok: true, screen: "chat", feedback: "Showing chat." };
  }
  const section = SECTIONS.find(s => s.id === action);
  if (section) {
    // A single Live turn may open a page and then operate a tab on it.
    if (section.id !== current) flushSync(() => open(section.id));
    return { ok: true, screen: section.id, feedback: "Showing " + section.title + "." };
  }
  const button = buttons.find(b => b.dataset.liveControl === action);
  const currentSteps = () => page ? Array.from(page.querySelectorAll("[data-live-steps] li"), li => li.textContent) : [];
  if (action === "walking_steps" && controls.includes("hide_steps")) {
    const replay = page?.querySelector<HTMLButtonElement>("button[data-replay-walk]");
    if (replay && !page?.querySelector('[data-live-steps] [aria-current="step"]')) replay.click();
    return { ok: true, screen, feedback: "Walking steps are visible.", steps: currentSteps() };
  }
  if (action === "hide_steps" && controls.includes("walking_steps")) return { ok: true, screen, feedback: "Walking steps are hidden." };
  if (!button) return { ok: false, screen, controls, error: "That control is unavailable on this screen." };
  if (button.getAttribute("aria-selected") !== "true") flushSync(() => button.click());
  if (button.getAttribute("aria-selected") === "false") return { ok: false, screen, error: "This view is unavailable here." };
  if (action === "map_2d") {
    const overview = buttons.find(b => b.dataset.liveControl === "overview");
    if (overview) {
      overview.click();
      return { ok: true, screen, feedback: "Showing the full route in 2D." };
    }
  }
  if (action === "map_3d" && !page?.querySelector('[data-map-layer="3d"][aria-hidden="false"]')) {
    return { ok: true, screen, feedback: "The 3D map is loading." };
  }
  if (action === "walking_steps") {
    const steps = currentSteps();
    if (!steps.length) return { ok: false, screen, error: "Walking steps are unavailable." };
    return { ok: true, screen, feedback: "Showing walking steps.", steps };
  }
  return { ok: true, screen, feedback: "Selected " + action.replaceAll("_", " ") + "." };
}
