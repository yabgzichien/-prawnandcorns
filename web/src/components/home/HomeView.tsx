"use client";

import { AnimatePresence, LayoutGroup, MotionConfig, motion, Reorder, useDragControls } from "motion/react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { ArrowUp, ChevronDown, Ellipsis, CalendarClock, CalendarDays, Clock, ListTodo, GripVertical, RotateCcw, SlidersHorizontal, Sparkles } from "lucide-react";
import { useApp, WIDGET_META, DEFAULT_WIDGETS, type WidgetPref } from "@/lib/state";
import { STUDENT } from "@/lib/data/academics";
import { dayLong, dateShort, DEMO_NOW, timeOf } from "@/lib/time";
import { SPRING, useMediaQuery } from "@/lib/hooks";
import { packWidgets, WIDGET_SIZES, type WidgetId, type WidgetSize } from "@/lib/widget-layout";
import { SUGGESTIONS } from "@/lib/agent";
import { Sheet } from "@/components/ui/Sheet";
import { Switch } from "@/components/ui/kit";
import { ThemeControl, ThemeChoices } from "@/components/shell/ThemeControl";
import { DailyBriefing } from "./DailyBriefing";
import { WIDGETS } from "./widgets";

// Decorative campus artwork is deliberately limited to secondary widgets.
const WIDGET_ART: Partial<Record<WidgetId, string>> = {
  fees: "/brand/today-art/fees.png",
  progress: "/brand/today-art/degree-progress.png",
  clubs: "/brand/today-art/clubs-events.png",
  find: "/brand/today-art/find-a-room.png",
};

function WidgetArt({ id }: { id: WidgetId }) {
  const src = WIDGET_ART[id];
  return src ? <span className="home-widget-art" aria-hidden="true" style={{ backgroundImage: `url("${src}")` }} /> : null;
}

export function HomeView() {
  const { widgets, openAgent, setWidgets, hydrated } = useApp();
  const inBrowser = useSyncExternalStore(() => () => {}, () => true, () => false);
  const [customise, setCustomise] = useState(false);
  const [ask, setAsk] = useState("");
  const [homeOptions, setHomeOptions] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);
  const compact = useMediaQuery("(max-width: 767px)");
  const [inlineAskVisible, setInlineAskVisible] = useState(false);
  const askFormRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    const form = askFormRef.current;
    if (!compact || !form) return;
    const observer = new IntersectionObserver(([entry]) => {
      setInlineAskVisible(entry.intersectionRatio >= 0.95);
    }, { rootMargin: "0px 0px -84px 0px", threshold: [0, 0.95, 1] });
    observer.observe(form);
    return () => observer.disconnect();
  }, [compact]);
  const settingsRef = useRef<HTMLDivElement>(null);
  const settingsButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!homeOptions) return;
    const dismiss = (e: PointerEvent) => { if (!settingsRef.current?.contains(e.target as Node)) setHomeOptions(false); };
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); setHomeOptions(false); settingsButton.current?.focus(); }
    };
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", dismiss); document.removeEventListener("keydown", escape); };
  }, [homeOptions]);
  const demoHour = Number(timeOf(DEMO_NOW).slice(0, 2));
  const greeting = demoHour < 12 ? "Good morning" : demoHour < 18 ? "Good afternoon" : "Good evening";
  const desktop = useMediaQuery("(min-width: 1024px)");
  const visible = useMemo(() => widgets.filter((w) => !w.hidden), [widgets]);
  const calendar = visible.find((w) => w.id === "calendar");
  const cards = useMemo(() => visible.filter((w) => w.id !== "calendar"), [visible]);
  const resize = (id: WidgetId, size: WidgetSize) => setWidgets(widgets.map((w) => w.id === id ? { ...w, size } : w));

  const askActions = <section aria-label="Ask about your day" className="today-ask-section">
      <motion.form
        ref={askFormRef}
        data-inline-ask-visible={compact && inlineAskVisible}
        initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={SPRING}
        onSubmit={(e) => { e.preventDefault(); if (ask.trim()) { openAgent(ask.trim()); setAsk(""); } else openAgent(); }}
        className="home-search card mb-3 p-2 pl-3"
        style={{ boxShadow: "var(--shadow-md)" }}
      >
        <div className="flex items-center gap-3">
          <Sparkles size={20} className="shrink-0 text-accent" aria-hidden />
          <input value={ask} onChange={(e) => setAsk(e.target.value)} aria-label="Ask Compass" placeholder="Ask about your day" className="min-w-0 flex-1 bg-transparent py-3 text-[1.05rem] tracking-[-0.01em] outline-none placeholder:text-label-3" />
          <button aria-label={compact && inlineAskVisible ? "Ask Compass" : "Ask"} className="press btn btn-primary home-ask-button"><Sparkles size={17} className="hidden sm:block" /> <span className="hidden sm:inline">Ask</span><ArrowUp size={18} className="sm:hidden" /></button>
        </div>
      </motion.form>
      <button type="button" className="today-quick-toggle press" onClick={() => setQuickOpen(v => !v)} aria-expanded={quickOpen}><span>Quick actions</span><ChevronDown size={15} aria-hidden="true" /></button>
      <div className="home-quick-tasks" data-open={quickOpen} role="group" aria-label="Campus quick actions">
        {([{label:"Plan a break",icon:Clock},{label:"Recover my day",icon:CalendarClock},{label:"Plan my week",icon:CalendarDays},{label:"Deadlines",icon:ListTodo}]).map(({label,icon:Icon},i)=>(
          <button type="button" key={label} onClick={()=>openAgent(SUGGESTIONS[i])} className="press inline-flex min-h-10 items-center gap-2 rounded-xl bg-surface px-3 text-[0.82rem] font-medium text-label ring-1 ring-sep"><Icon size={16} className="text-accent shrink-0"/>{label}</button>
        ))}
      </div>

    </section>;

  return (
    <div className="home-view today-focus-layout" data-customising={customise || undefined}>
      <header className="home-header pb-3 pt-1">
        <div className="home-header-copy">
          <h1 className="t-display" style={{ letterSpacing: "0.005em" }}>{greeting}, {STUDENT.first}.</h1>
          <p className="home-date"><CalendarDays size={19} /> {dayLong(DEMO_NOW)} {dateShort(DEMO_NOW)} <span className="home-date-divider" /> {STUDENT.semester}</p>
        </div>
        <div className="today-header-controls" ref={settingsRef}>
          {compact ? <>
            <button ref={settingsButton} type="button" aria-label="Today settings" aria-expanded={homeOptions} aria-controls={homeOptions ? "today-settings" : undefined} onClick={() => setHomeOptions(v => !v)} className="today-settings-trigger press grid h-11 w-11 place-items-center rounded-full text-label-2"><Ellipsis size={22} aria-hidden /></button>
            {homeOptions && <div id="today-settings" className="today-settings-panel" role="region" aria-label="Today settings">
              <button type="button" onClick={() => { setHomeOptions(false); setCustomise(true); }} aria-label="Customise" className="press today-settings-row"><SlidersHorizontal size={18} aria-hidden /><span>Customise dashboard</span></button>
              <div className="today-settings-theme"><p className="text-xs font-semibold text-label-2">Appearance</p><ThemeChoices /></div>
            </div>}
          </> : <div className="today-header-actions"><ThemeControl /><button onClick={() => setCustomise(true)} aria-expanded={customise} className="press btn btn-plain home-customise"><SlidersHorizontal size={17} /> Customise</button></div>}
        </div>
      </header>

      {!compact && askActions}
      <DailyBriefing />
      {compact && askActions}

      <div className="home-grid flex flex-col gap-4" style={{ opacity: hydrated ? 1 : 0.999 }}>
        {calendar && (
          <section aria-label={WIDGET_META.calendar.title} data-widget="calendar" className="home-widget card p-5">
            {WIDGETS.calendar("standard")}
          </section>
        )}
        {cards.length > 0 && <h2 className="px-1 text-base font-semibold text-label-2">Your widgets</h2>}
        <DashboardGrid cards={cards} desktop={desktop} editing={customise && desktop} resize={resize} />
      </div>

      {visible.length === 0 && (
        <div className="card grid place-items-center px-6 py-14 text-center">
          <p className="t-headline">Your dashboard is empty</p>
          <p className="t-sub mt-1">Switch cards on with Customise, or ask Compass to build it for you.</p>
        </div>
      )}

      {inBrowser && createPortal(<MotionConfig reducedMotion="user">
        <CustomiseSheet open={customise} onClose={() => { setCustomise(false); if (compact) requestAnimationFrame(() => settingsButton.current?.focus({preventScroll:true})); }} widgets={widgets} setWidgets={setWidgets} resize={desktop ? resize : undefined} onAsk={(p) => { setCustomise(false); openAgent(p); }} />
      </MotionConfig>, document.body)}
    </div>
  );
}

function DashboardGrid({ cards, desktop, editing, resize }: { cards: WidgetPref[]; desktop: boolean; editing: boolean; resize: (id: WidgetId, size: WidgetSize) => void }) {
  const grid = useRef<HTMLDivElement>(null);
  const focused = useRef<HTMLElement | null>(null);
  const reduce = useMediaQuery("(prefers-reduced-motion: reduce)");
  const [measurements, setMeasurements] = useState({ width: 0, gap: 16, heights: {} as Partial<Record<WidgetId, number>> });

  useLayoutEffect(() => {
    const root = grid.current;
    if (!root || !desktop) return;
    let previous = "";
    const measure = () => {
      const heights: Partial<Record<WidgetId, number>> = {};
      for (const element of root.querySelectorAll<HTMLElement>(":scope > [data-widget]")) {
        heights[element.dataset.widget as WidgetId] = Math.ceil(element.getBoundingClientRect().height);
      }
      const next = { width: root.clientWidth, gap: parseFloat(getComputedStyle(root).columnGap), heights };
      const signature = JSON.stringify([next.width, next.gap, Object.entries(heights).sort()]);
      if (signature === previous) return;
      previous = signature;
      const active = document.activeElement;
      if (active instanceof HTMLElement && root.contains(active)) focused.current = active;
      setMeasurements(next);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    for (const card of root.children) observer.observe(card);
    return () => observer.disconnect();
  }, [cards, desktop]);

  useLayoutEffect(() => {
    if (document.activeElement === document.body && focused.current?.isConnected) {
      focused.current.focus({ preventScroll: true });
    }
    focused.current = null;
  });

  const packed = desktop && measurements.width >= 640 + measurements.gap;
  const positions = packed
    ? packWidgets(cards, measurements.heights, measurements.gap).map(({ card, column, span, top, height }) => ({
        card,
        style: { gridColumn: `${column + 1} / span ${span}`, gridRow: `${top + 1} / span ${height}` },
      }))
    : cards.map((card) => ({ card, style: undefined }));

  return (
    <LayoutGroup>
      <div ref={grid} className="home-card-grid grid items-start gap-4" data-packed={packed || undefined} hidden={cards.length === 0}>
        <AnimatePresence mode="popLayout" initial={false}>
          {positions.map(({ card, style }) => {
            const size = desktop ? card.size ?? "standard" : "standard";
            return (
              <motion.section
                key={card.id}
                layout={reduce ? false : "position"}
                initial={reduce ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={reduce ? { duration: 0 } : SPRING}
                aria-label={WIDGET_META[card.id].title}
                data-widget={card.id}
                data-size={size}
                className="home-widget card p-5"
                style={style}
              >
                <WidgetArt id={card.id} />
                {WIDGETS[card.id](size)}
                {editing && (
                  <div className="mt-3 flex">
                    <SizeSelect card={card} onResize={(id, value) => {
                      if (document.activeElement instanceof HTMLElement) focused.current = document.activeElement;
                      resize(id, value);
                    }} />
                  </div>
                )}
              </motion.section>
            );
          })}
        </AnimatePresence>
      </div>
    </LayoutGroup>
  );
}

function SizeSelect({ card, onResize }: { card: WidgetPref; onResize: (id: WidgetId, size: WidgetSize) => void }) {
  return (
    <select className="home-card-size" aria-label={`Resize ${WIDGET_META[card.id].title}`} value={card.size ?? "standard"}
      onKeyDown={(e) => {
        // Native select Home/End behavior differs across desktop browsers.
        if (e.key !== "Home" && e.key !== "End") return;
        e.preventDefault();
        onResize(card.id, e.key === "Home" ? WIDGET_SIZES[0] : WIDGET_SIZES[WIDGET_SIZES.length - 1]);
      }}
      onChange={(e) => onResize(card.id, e.currentTarget.value as WidgetSize)}>
      {WIDGET_SIZES.map((size) => <option key={size} value={size}>{size[0].toUpperCase() + size.slice(1)}</option>)}
    </select>
  );
}

function CustomiseSheet({ open, onClose, widgets, setWidgets, resize, onAsk }: { open: boolean; onClose: () => void; widgets: WidgetPref[]; setWidgets: (w: WidgetPref[]) => void; resize?: (id: WidgetId, size: WidgetSize) => void; onAsk: (p: string) => void }) {
  const [prompt, setPrompt] = useState("");
  const done = useRef<HTMLButtonElement>(null);
  const desktop = !!resize;
  useEffect(() => {
    if (open && desktop) done.current?.focus({ preventScroll: true });
  }, [open, desktop]);
  return (
    <Sheet open={open} onClose={onClose} label="Customise dashboard">
      <div className="flex items-center justify-between px-5 pb-2 pt-3 lg:pt-5">
        <h2 className="t-headline">Customise Today</h2>
        <button ref={done} onClick={onClose} className="press btn btn-sm btn-primary">Done</button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-6">
        <p className="t-caption mb-3">Drag to reorder. Switch cards on or off.{resize && " Choose a size."}</p>

        <form onSubmit={(e) => { e.preventDefault(); if (prompt.trim()) onAsk(prompt.trim()); }} className="mb-5 flex items-center gap-2 rounded-full bg-surface py-1 pl-4 pr-1 ring-1 ring-sep focus-within:ring-2 focus-within:ring-accent">
          <Sparkles size={17} className="text-accent" />
          <input value={prompt} onChange={(e) => setPrompt(e.target.value)} aria-label="Describe your dashboard" placeholder="Show fees first, hide clubs" className="min-w-0 flex-1 bg-transparent py-2.5 outline-none placeholder:text-label-3" />
          <button className="press btn btn-sm btn-primary">Apply</button>
        </form>

        <Reorder.Group axis="y" values={widgets} onReorder={setWidgets} className="customise-widget-list space-y-2" role="list">
          {widgets.map((w) => <Row key={w.id} w={w} resize={resize} onMove={(direction) => { const i = widgets.findIndex(x => x.id === w.id); const j = i + direction; if (i < 1 || j < 1 || j >= widgets.length) return; const next = [...widgets]; [next[i], next[j]] = [next[j], next[i]]; setWidgets(next); }} onToggle={(hidden) => setWidgets(widgets.map((x) => (x.id === w.id ? { ...x, hidden } : x)))} />)}
        </Reorder.Group>

        <button onClick={() => setWidgets(DEFAULT_WIDGETS)} className="press btn btn-plain mt-4 w-full"><RotateCcw size={16} /> Reset to default</button>
      </div>
    </Sheet>
  );
}

function Row({ w, onToggle, resize, onMove }: { w: WidgetPref; onToggle: (hidden: boolean) => void; resize?: (id: WidgetId, size: WidgetSize) => void; onMove: (direction: -1 | 1) => void }) {
  const controls = useDragControls();
  const reduce = useMediaQuery("(prefers-reduced-motion: reduce)");
  return (
    <Reorder.Item value={w} drag={w.id !== "calendar"} dragListener={false} dragControls={controls} className="customise-widget-row relative flex min-h-[56px] items-center gap-2 rounded-xl border border-sep bg-surface px-2.5" whileDrag={{ scale: reduce ? 1 : 1.015, boxShadow: "var(--shadow-md)", zIndex: 5 }} transition={reduce ? { duration: 0 } : SPRING}>
      {w.id === "calendar" ? <CalendarDays size={18} className="mx-[7px] text-label-3" /> : <button type="button" onPointerDown={(e) => controls.start(e)} onKeyDown={(e) => { if (e.key === "ArrowUp" || e.key === "ArrowDown") { e.preventDefault(); onMove(e.key === "ArrowUp" ? -1 : 1); } }} aria-label={`Reorder ${WIDGET_META[w.id].title}`} title="Drag or use Up and Down arrow keys" className="grid h-10 w-8 shrink-0 cursor-grab touch-none place-items-center rounded-lg text-label-2 focus-visible:outline-2 focus-visible:outline-accent active:cursor-grabbing"><GripVertical size={18} aria-hidden /></button>}
      <span className="min-w-0 flex-1 text-sm font-medium [overflow-wrap:anywhere]" style={{ opacity: w.hidden ? 0.45 : 1 }}>{WIDGET_META[w.id].title}</span>
      {w.id !== "calendar" && !w.hidden && resize && <SizeSelect card={w} onResize={resize} />}
      <Switch checked={!w.hidden} onChange={(v) => onToggle(!v)} label={`Show ${WIDGET_META[w.id].title}`} />
    </Reorder.Item>
  );
}
