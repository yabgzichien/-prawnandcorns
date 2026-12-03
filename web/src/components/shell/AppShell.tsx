"use client";

import { AnimatePresence, motion } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState, type ReactNode } from "react";
import { BookOpen, Home, Mail, MoreHorizontal, Plug, RotateCcw, Sparkles, Undo2 } from "lucide-react";
import { useApp } from "@/lib/state";
import { SPRING } from "@/lib/hooks";
import { Sheet } from "@/components/ui/Sheet";
import { DemoBadge } from "@/components/ui/kit";
import { AgentPanel } from "@/components/agent/AgentPanel";
import { TodayDivider } from "./TodayDivider";
import { UpdatesBanner } from "./UpdatesBanner";
import { AskaTicketSheet } from "@/components/helpdesk/AskaTicketSheet";
import { EventApplicationSheet } from "@/components/events/EventApplicationSheet";
import { OnboardingSheet } from "@/components/onboarding/OnboardingSheet";
import { FloatingIconBackground } from "@/components/shell/FloatingIconBackground";

import { NotificationBell, NotificationSheet } from "./NotificationCenter";
import { useNotifications } from "./useNotifications";
import { useWorkspaceTask } from "@/components/workspace/useWorkspaceTask";

const NAV = [
  { href: "/", label: "Today", icon: Home },
  { href: "/mail", label: "Mail assistant", icon: Mail },
  { href: "/connections", label: "Connections", icon: Plug },
] as const;

const TABS = ["/", "/mail"];

const active = (path: string, href: string) => (href === "/" ? path === "/" : path.startsWith(href));

export function AppShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const notif = useNotifications(!path.startsWith("/demo"));
  const [notifOpen, setNotifOpen] = useState(false);
  const { openAgent, agentOpen, closeAgent, toast, resetDemo, askaDraft, closeAskaTicket, eventDraft, closeEventApplication } = useApp();
  const [moreAt, setMoreAt] = useState<string | null>(null);
  const more = moreAt === path; // the sheet belongs to the page it was opened on, so navigating closes it
  const setMore = (v: boolean) => setMoreAt(v ? path : null);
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
    <div className="app-shell relative isolate min-h-dvh">
      {path === "/" ? (
        <div className="fixed inset-0 z-0 pointer-events-none bg-bg" aria-hidden="true" />
      ) : <FloatingIconBackground />}
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[90] focus:rounded-full focus:bg-accent focus:px-4 focus:py-2 focus:text-accent-fg">Skip to content</a>

      <header className="glass-thick relative z-[1] [&:has(details[open])]:z-30 mx-3 mt-3 hidden flex-wrap items-center gap-2 rounded-[28px] px-3 lg:flex">
        <Link href="/" aria-label="XMUM Compass home" className="press flex items-center gap-3 rounded-2xl px-3 py-3">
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
        <nav aria-label="Primary" className="flex flex-1 flex-wrap gap-1">
          {NAV.map(({ href, label, icon: Icon }) => {
            const on = active(path, href);
            return (
              <Link key={href} href={href} aria-label={label} aria-current={on ? "page" : undefined} className="press relative flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-[0.9rem] font-medium tracking-[-0.006em]" style={{ color: on ? "var(--accent)" : "var(--label)" }}>
                {on && <motion.span layoutId="nav-pill" transition={{ type: "spring", bounce: 0, duration: 0.4 }} className="absolute inset-0 rounded-xl bg-accent-soft" />}
                <Icon size={19} strokeWidth={on ? 2.4 : 1.9} className="relative shrink-0" />
                <span className="relative whitespace-nowrap">{label}</span>
              </Link>
            );
          })}
        </nav>
        <Link className="press btn btn-sm btn-plain" href="/more">Settings</Link>
        <NotificationBell variant="sidebar" unread={notif.unread} onOpen={() => setNotifOpen(true)} />
        <button onClick={resetDemo} className="press flex min-h-[36px] items-center justify-center gap-2 rounded-xl text-[0.8rem] font-semibold text-label-2"><RotateCcw size={14} /> Reset demo</button>
        <div className="mt-1 flex items-center justify-between px-1">
          <DemoBadge />
        </div>
      </header>

      {/* Tab bar (phone): translucent layer, content scrolls under it */}
      <nav className="glass relative mx-3 mt-3 z-[1] [&:has(details[open])]:z-30 flex min-w-0 items-center justify-between rounded-[26px] px-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] pt-1 lg:hidden" style={{ width: "calc(100vw - 1.5rem)" }} aria-label="Primary">
        {NAV.filter((n) => TABS.includes(n.href)).map(({ href, label, icon: Icon }) => {
          const on = active(path, href);
          return (
            <Link key={href} href={href} aria-label={label} aria-current={on ? "page" : undefined} className="press flex min-h-[52px] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl text-[0.68rem] font-semibold" style={{ color: on ? "var(--accent)" : "var(--label-2)" }}>
              <Icon size={22} strokeWidth={on ? 2.4 : 1.9} />
              <span className="max-w-full break-all text-center leading-tight">{label.replace("Campus map", "Map")}</span>
            </Link>
          );
        })}
        <button onClick={() => setMore(true)} className="press flex min-h-[52px] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl text-[0.68rem] font-semibold" style={{ color: !TABS.includes(path) && path !== "/" ? "var(--accent)" : "var(--label-2)" }}>
          <MoreHorizontal size={22} />
          More
        </button>
        <DemoBadge className="mr-1 shrink-0" />
      </nav>

      <Suspense fallback={null}><MobileAskButton /></Suspense>

      <Sheet open={more} onClose={() => setMore(false)} label="More">
        <div className="overflow-y-auto px-4 pb-8 pt-2">
          <h2 className="t-headline px-2 pb-3">More</h2>
          <div className="grid grid-cols-2 gap-2">
            {NAV.filter((n) => !TABS.includes(n.href)).map(({ href, label, icon: Icon }) => (
              <Link key={href} href={href} aria-current={active(path, href) ? "page" : undefined} className="press flex min-h-[64px] items-center gap-3 rounded-2xl bg-surface p-4 font-semibold">
                <Icon size={20} className="text-accent" /> {label}
              </Link>
            ))}
          </div>
          <button onClick={() => { resetDemo(); setMoreAt(null); }} className="press mt-3 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-surface font-semibold text-label-2"><RotateCcw size={16} /> Reset demo</button>
          <Link className="press btn btn-sm btn-plain" href="/more" onClick={() => setMoreAt(null)}>Settings</Link>
          <NotificationBell variant="sidebar" unread={notif.unread} onOpen={() => { setMoreAt(null); setNotifOpen(true); }} />
        </div>
      </Sheet>

      <NotificationSheet open={notifOpen} onClose={() => { setNotifOpen(false); notif.markAllRead(); }} state={notif} />
      <UpdatesBanner followUps={notif.items.filter(n => n.assignmentChangeId && notif.isUnread(n.key))} onFollowUpSeen={notif.markRead} />
      <main id="main" className={`app-main relative z-10 mx-auto w-full px-4 py-6 sm:px-6 lg:px-8 ${path === "/" ? "home-main today-workspace" : ""}`}>
        <AgentPanel inline={path === "/"} followUps={notif.items.filter(n => n.assignmentChangeId && notif.isUnread(n.key))} />
        {path === "/" && <TodayDivider />}
        {path === "/" ? <div className="today-dashboard">{children}</div> : children}
      </main>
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

function MobileAskButton() {
  const path = usePathname();
  const params = useSearchParams();
  const { openAgent, agentOpen } = useApp();
  const workspace = useWorkspaceTask(path === "/workspace" ? params.get("task") : null);
  if (workspace) return null;
  return <AnimatePresence>
    {path !== "/" && !agentOpen && (
      <motion.button initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.6, opacity: 0 }} transition={SPRING} onClick={() => openAgent()} aria-label="Ask Compass" className="press fixed bottom-4 right-4 z-30 flex h-14 items-center gap-2 rounded-full bg-accent pl-4 pr-5 text-accent-fg shadow-lg lg:hidden" style={{ boxShadow: "var(--shadow-md)" }}>
        <Sparkles size={20} strokeWidth={2.4} /> <span className="font-semibold">Ask</span>
      </motion.button>
    )}
  </AnimatePresence>;
}

export { BookOpen };
