"use client";

import { AnimatePresence, motion } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { BookOpen, ChevronLeft, ChevronRight, GraduationCap, Home, Mail, MoreHorizontal, Plug, RotateCcw, Sparkles, Undo2 } from "lucide-react";
import { useApp } from "@/lib/state";
import { SPRING, useMediaQuery } from "@/lib/hooks";
import { DemoBadge } from "@/components/ui/kit";
import { AgentPanel } from "@/components/agent/AgentPanel";
import { UpdatesBanner } from "./UpdatesBanner";
import { NotificationBell, NotificationSheet } from "./NotificationCenter";
import { useNotifications } from "./useNotifications";
import { AskaTicketSheet } from "@/components/helpdesk/AskaTicketSheet";
import { EventApplicationSheet } from "@/components/events/EventApplicationSheet";
import { OnboardingSheet } from "@/components/onboarding/OnboardingSheet";
import { FloatingIconBackground } from "@/components/shell/FloatingIconBackground";

const NAV = [
  { href: "/", label: "Today", icon: Home },
  { href: "/hub", label: "Student hub", icon: GraduationCap },
  { href: "/mail", label: "Mail assistant", icon: Mail },
  { href: "/connections", label: "Connections", icon: Plug },
] as const;

const TABS = ["/", "/hub", "/mail"];

const active = (path: string, href: string) => (href === "/" ? path === "/" : path.startsWith(href));

export function AppShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const { openAgent, agentOpen, closeAgent, toast, resetDemo, askaDraft, closeAskaTicket, eventDraft, closeEventApplication } = useApp();
  const notif = useNotifications();
  const [notifOpen, setNotifOpen] = useState(false);
  const closeNotif = () => { setNotifOpen(false); notif.markAllRead(); };
  const [sidebarPreference, setSidebarPreference] = useState<boolean | null>(null);
  const compactWide = useMediaQuery("(max-width: 1279px)");
  const sidebarCollapsed = sidebarPreference ?? compactWide;
  const fullBleed = false;

  const toggleSidebar = () => {
    setSidebarPreference(!sidebarCollapsed);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (agentOpen) closeAgent(); else openAgent();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [agentOpen, openAgent, closeAgent]);

  // The presenter console is its own window: no student navigation, no assistant, no banner.
  if (path.startsWith("/demo")) return <main id="main">{children}</main>;

  return (
    <div className={`app-shell relative isolate min-h-dvh${sidebarCollapsed ? " is-sidebar-collapsed" : ""}`}>
      {path === "/" ? (
        <div className="fixed inset-0 z-0 pointer-events-none bg-bg" aria-hidden="true" />
      ) : <FloatingIconBackground />}
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[90] focus:rounded-full focus:bg-accent focus:px-4 focus:py-2 focus:text-accent-fg">Skip to content</a>

      {/* Sidebar (desktop): a heavier material separates structure from content */}
      <aside className="app-sidebar glass-thick fixed inset-y-3 left-3 z-30 hidden w-[248px] flex-col rounded-[28px] p-3 lg:flex" aria-label="Primary">
        <button type="button" onClick={toggleSidebar} aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"} aria-expanded={!sidebarCollapsed} className="sidebar-toggle absolute grid h-11 w-11 place-items-center rounded-full border border-sep bg-surface text-accent shadow-md" title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}>
          {sidebarCollapsed ? <ChevronRight size={19} /> : <ChevronLeft size={19} />}
        </button>
        <Link href="/" aria-label="XMUM Compass home" className="sidebar-brand press mb-3 flex items-center gap-3 rounded-2xl px-3 py-3">
          <Image
            src="/brand/corn-prawn-logo.png"
            alt="XMUM Compass corn and prawn mascots"
            width={48}
            height={48}
            priority
            className="h-11 w-11 shrink-0 object-contain"
          />
          <span className="leading-tight">
            <span className="block text-[1.05rem] font-bold tracking-[-0.02em]">XMUM Compass</span>
            <span className="t-caption">Student super-app</span>
          </span>
        </Link>
        <nav className="sidebar-nav flex flex-1 flex-col gap-1">
          {[...NAV, { href: "/more", label: "More", icon: MoreHorizontal }].map(({ href, label, icon: Icon }) => {
            const on = active(path, href);
            return (
              <Link key={href} href={href} aria-label={label} title={sidebarCollapsed ? label : undefined} aria-current={on ? "page" : undefined} className="press relative flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-[0.9rem] font-medium tracking-[-0.006em]" style={{ color: on ? "var(--accent)" : "var(--label)" }}>
                {on && <motion.span layoutId="nav-pill" transition={{ type: "spring", bounce: 0, duration: 0.4 }} className="absolute inset-0 rounded-xl bg-accent-soft" />}
                <Icon size={19} strokeWidth={on ? 2.4 : 1.9} className="relative shrink-0" />
                <span className="relative whitespace-nowrap">{label}</span>
              </Link>
            );
          })}
        </nav>
        <NotificationBell variant="sidebar" unread={notif.unread} onOpen={() => setNotifOpen(true)} />
        <button onClick={() => openAgent()} aria-label="Ask Compass" title={sidebarCollapsed ? "Ask Compass" : undefined} className="sidebar-ask press mt-2 flex min-h-[44px] items-center gap-3 rounded-xl bg-accent px-3 text-accent-fg">
          <Sparkles size={19} strokeWidth={2.2} className="shrink-0" />
          <span className="flex-1 whitespace-nowrap text-left text-[0.9rem] font-medium">Ask Compass</span>
          <kbd className="rounded-md bg-white/20 px-1.5 py-0.5 font-mono text-[0.7rem]">⌘K</kbd>
        </button>
        <button onClick={resetDemo} className="sidebar-reset press mt-2 flex min-h-[36px] items-center justify-center gap-2 rounded-xl text-[0.8rem] font-semibold text-label-2"><RotateCcw size={14} /> Reset demo</button>
        <div className="sidebar-footer mt-1 flex items-center justify-between px-1">
          <DemoBadge />
        </div>
      </aside>

      <main id="main" className={fullBleed ? "relative z-10" : `app-main relative z-10 mx-auto w-full px-4 pb-32 pt-6 sm:px-6 lg:px-8 lg:pb-16 lg:pt-10${path === "/" ? " home-main" : ""}`}>
        {children}
      </main>

      {/* Real page destinations only; the assistant is a separate action. */}
      <nav className="mobile-primary-nav compass-bottom-nav" aria-label="Primary">
        <div className="compass-bottom-nav-inner" data-active-tab={path === "/" ? 0 : path.startsWith("/hub") ? 1 : path.startsWith("/mail") ? 2 : 3}>
          <span className="compass-bottom-nav-indicator" aria-hidden="true" />
          {[...NAV.filter(n => TABS.includes(n.href)), { href: "/more", label: "More", icon: MoreHorizontal }].map(({ href, label, icon: Icon }) => {
            const on = href === "/more" ? path === "/more" || path === "/connections" : active(path, href);
            return <Link key={href} href={href} aria-label={label} aria-current={on ? "page" : undefined} className={`compass-bottom-nav-item ${on ? "is-active" : ""}`}>
              <span className="compass-bottom-nav-icon" aria-hidden="true"><Icon size={24} strokeWidth={1.8} /></span>
              <span className="compass-bottom-nav-label">{label === "Student hub" ? "Hub" : label === "Mail assistant" ? "Mail" : label}</span>
            </Link>;
          })}
        </div>
      </nav>
      {!agentOpen && <button type="button" onClick={() => openAgent()} aria-label="Ask Compass" className="compass-ask-fab press lg:hidden"><Sparkles size={24} strokeWidth={1.9} aria-hidden /></button>}

      <NotificationBell variant="floating" unread={notif.unread} onOpen={() => setNotifOpen(true)} />
      <NotificationSheet open={notifOpen} onClose={closeNotif} state={notif} />
      <UpdatesBanner />
      <AgentPanel />
      <OnboardingSheet enabled={path === "/"} />
      <AskaTicketSheet draft={askaDraft} onClose={closeAskaTicket} />
      <EventApplicationSheet draft={eventDraft} onClose={closeEventApplication} />

      <AnimatePresence>
        {toast && (
          <motion.div key={toast.id} role="status" initial={{ y: 30, opacity: 0, scale: 0.96 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: 20, opacity: 0 }} transition={SPRING} className="glass-thick fixed bottom-[96px] left-1/2 z-[60] flex -translate-x-1/2 items-center gap-3 rounded-full py-2 pl-5 pr-2 text-[0.9rem] font-medium lg:bottom-6">
            {toast.text}
            {toast.undo && <button onClick={toast.undo} className="press btn btn-sm btn-tint"><Undo2 size={14} /> Undo</button>}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export { BookOpen };
