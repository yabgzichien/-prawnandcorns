"use client";

import { AnimatePresence, motion } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { Bell, BookOpen, ChevronRight, Home, Mail, MessageCircle, MoreHorizontal, Plug, RotateCcw, Settings, Sparkles, Undo2 } from "lucide-react";
import { useApp } from "@/lib/state";
import { SPRING, useMediaQuery } from "@/lib/hooks";
import { Sheet } from "@/components/ui/Sheet";
import { AgentPanel } from "@/components/agent/AgentPanel";

import { UpdatesBanner } from "./UpdatesBanner";
import { AskaTicketSheet } from "@/components/helpdesk/AskaTicketSheet";
import { EventApplicationSheet } from "@/components/events/EventApplicationSheet";
import { OnboardingSheet } from "@/components/onboarding/OnboardingSheet";
import { FloatingIconBackground } from "@/components/shell/FloatingIconBackground";

import { NotificationBell, NotificationSheet } from "./NotificationCenter";
import { useNotifications } from "./useNotifications";
import { useWorkspaceTask } from "@/components/workspace/useWorkspaceTask";
import { useMailTask } from "@/components/mail/MailTaskWorkspace";

const NAV = [
  { href: "/", label: "Today", icon: Home },
  { href: "/mail", label: "Mail assistant", icon: Mail },
  { href: "/connections", label: "Connections", icon: Plug },
] as const;

const MORE_ROW = "press flex min-h-[52px] w-full items-center gap-3 rounded-xl px-2 text-left text-base font-semibold hover:bg-accent-soft active:bg-accent-soft";
const MORE_LINKS = [
  { href: "/connections", label: "Connections", icon: Plug },
  { href: "/more", label: "Settings", icon: Settings },
] as const;

const MOBILE_TABS = [
  { href: "/", label: "Compass", icon: MessageCircle },
  { href: "/today", label: "Today", icon: Home },
  { href: "/mail", label: "Mail assistant", icon: Mail },
] as const;

const active = (path: string, href: string) => (href === "/" ? path === "/" : path.startsWith(href));
// The wide "Today" link is also what /today shows, which a narrowed window can leave behind.
const activeWide = (path: string, href: string) => active(path, href) || (href === "/" && path === "/today");

export function AppShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const mobile = useMediaQuery("(max-width: 1023px)");
  const mobileChat = mobile && path === "/";
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    const update = () => {
      const scrollTop = Math.max(window.scrollY, document.querySelector(".today-dashboard")?.scrollTop ?? 0);
      if (scrollTop > 72) setCompact(true);
      else if (scrollTop < 12) setCompact(false);
    };
    update();
    window.addEventListener("scroll", update, { passive: true, capture: true });
    return () => window.removeEventListener("scroll", update, true);
  }, []);
  const shellRef = useRef<HTMLDivElement>(null);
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

  // Zooming or resizing across the phone width keeps what was on screen: chat stays chat, Today stays Today.
  const router = useRouter();
  const agentOpenRef = useRef(agentOpen);
  useEffect(() => { agentOpenRef.current = agentOpen; }, [agentOpen]);
  useEffect(() => {
    const query = window.matchMedia("(max-width: 1023px)");
    const keepScreen = (event: MediaQueryListEvent) => {
      if (window.location.pathname !== "/") return;
      if (!event.matches) openAgent();
      else if (!agentOpenRef.current) router.replace("/today");
    };
    query.addEventListener("change", keepScreen);
    return () => query.removeEventListener("change", keepScreen);
  }, [openAgent, router]);

  // iOS Safari can shrink the visual viewport without changing 100dvh when
  // the software keyboard opens. Keep the composer reachable in that case.
  useEffect(() => {
    const shell = shellRef.current;
    if (!mobileChat || !shell) return;
    const viewport = window.visualViewport;
    const update = () => {
      const active = document.activeElement;
      const editing = active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement || (active instanceof HTMLElement && active.isContentEditable);
      const keyboard = !!viewport && viewport.scale === 1 && editing && window.innerHeight - viewport.height > 120;
      shell.toggleAttribute("data-mobile-keyboard", keyboard);
      if (keyboard) {
        shell.style.setProperty("--agent-viewport-height", Math.round(viewport.height) + "px");
        shell.style.setProperty("--agent-viewport-top", Math.round(viewport.offsetTop) + "px");
      } else {
        shell.style.removeProperty("--agent-viewport-height");
        shell.style.removeProperty("--agent-viewport-top");
      }
    };
    viewport?.addEventListener("resize", update);
    viewport?.addEventListener("scroll", update);
    window.addEventListener("resize", update);
    document.addEventListener("focusin", update);
    document.addEventListener("focusout", update);
    update();
    return () => {
      viewport?.removeEventListener("resize", update);
      viewport?.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      document.removeEventListener("focusin", update);
      document.removeEventListener("focusout", update);
      shell.removeAttribute("data-mobile-keyboard");
      shell.style.removeProperty("--agent-viewport-height");
      shell.style.removeProperty("--agent-viewport-top");
    };
  }, [mobileChat]);

  // The presenter console is its own window: no student navigation, no assistant, no banner.
  if (path === "/teams") return <>{children}<EventApplicationSheet draft={eventDraft} onClose={closeEventApplication} /></>;
  if (path.startsWith("/demo")) return <main id="main">{children}</main>;

  return (
    <div ref={shellRef} className="app-shell relative isolate min-h-dvh" data-mobile-agent-home={path === "/" ? "true" : undefined}>
      <FloatingIconBackground />
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[90] focus:rounded-full focus:bg-accent focus:px-4 focus:py-2 focus:text-accent-fg">Skip to content</a>

      <header data-compact={compact} style={{ background: "#faf7ed", color: "#24251f", border: "1px solid #a5a59b", borderRadius: 28, boxShadow: "none", fontFamily: "var(--font-sans)" }} className="compass-topbar relative z-[1] [&:has(details[open])]:z-30 mx-3 mt-3 hidden flex-wrap items-center gap-2 rounded-[28px] px-3 lg:flex">
        <Link href="/" aria-label="XMUM Compass home" className="press flex items-center gap-3 rounded-2xl px-3 py-3">
          <Image
            src="/brand/corn-prawn-logo.png"
            alt="XMUM Compass corn and prawn mascots"
            width={48}
            height={48}
            priority
            className="h-11 w-11 shrink-0 object-contain"
          />
          <span className="topbar-label leading-tight">
            <span className="block text-[1.05rem] font-bold tracking-[-0.02em]">XMUM Compass</span>
          </span>
        </Link>
        <nav aria-label="Primary" className="flex flex-1 flex-wrap gap-1">
          {NAV.map(({ href, label, icon: Icon }) => {
            const on = activeWide(path, href);
            return (
              <Link key={href} href={href} aria-label={label} aria-current={on ? "page" : undefined} className="press relative flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-[0.9rem] font-medium tracking-[-0.006em]" style={{ color: on ? "var(--accent)" : "var(--label)" }}>
                {on && <motion.span layoutId="nav-pill" transition={{ type: "spring", bounce: 0, duration: 0.4 }} className="absolute inset-0 rounded-xl bg-accent-soft" />}
                <Icon size={19} strokeWidth={on ? 2.4 : 1.9} className="relative shrink-0" />
                <span className="topbar-label relative whitespace-nowrap">{label}</span>
              </Link>
            );
          })}
        </nav>
        <Link className="press btn btn-sm btn-plain" href="/more" aria-label="Settings" title="Settings" style={{ background: "transparent", border: 0, boxShadow: "none", color: "#000" }}><Settings size={19} aria-hidden="true" /></Link>
        <NotificationBell variant="sidebar" iconOnly unread={notif.unread} onOpen={() => setNotifOpen(true)} />
        <button onClick={resetDemo} aria-label="Reset demo" title="Reset demo" className="press flex min-h-[44px] items-center justify-center gap-2 rounded-xl text-[0.8rem] font-semibold text-label-2"><RotateCcw size={19} /><span className="topbar-label">Reset demo</span></button>
      </header>

      <nav className="compass-bottom-nav flex min-w-0 items-center lg:hidden" aria-label="Primary">
        {MOBILE_TABS.map(({ href, label, icon: Icon }) => {
          const on = active(path, href);
          return (
            <Link key={href} href={href} onClick={() => { closeAgent(); setMoreAt(null); }} aria-label={label} aria-current={on ? "page" : undefined} className="press flex min-h-[52px] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl font-semibold">
              <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
              <span className="max-w-full truncate text-center leading-tight" data-tab-label>{label === "Mail assistant" ? "Mail" : label}</span>
            </Link>
          );
        })}
        <button onClick={() => setMore(true)} className="press flex min-h-[52px] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl font-semibold" aria-expanded={more} aria-haspopup="dialog" aria-current={!MOBILE_TABS.some(n => active(path, n.href)) ? "page" : undefined}>
          <MoreHorizontal size={20} strokeWidth={1.75} aria-hidden="true" />
          <span className="max-w-full truncate text-center leading-tight">More</span>
        </button>
      </nav>

      <Suspense fallback={null}><AskButton mobileChat={mobileChat} /></Suspense>

      <Sheet open={more} onClose={() => setMore(false)} label="More" fitContent>
        <div className="overflow-y-auto overscroll-contain px-4 pt-2 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          <h2 className="t-headline px-2 pb-2">More</h2>
          <button type="button" className={MORE_ROW} onClick={() => { setMore(false); setNotifOpen(true); }}
            aria-label={notif.unread ? `Notifications, ${notif.unread} unread` : "Notifications"}>
            <Bell size={20} strokeWidth={1.75} aria-hidden className="shrink-0 text-accent" />
            <span className="flex-1">Notifications</span>
            {notif.unread > 0 && (
              <span aria-hidden className="grid h-5 min-w-5 place-items-center rounded-full bg-red px-1 text-xs font-bold text-white">{notif.unread > 9 ? "9+" : notif.unread}</span>
            )}
            <ChevronRight size={16} strokeWidth={1.75} className="text-label-2" aria-hidden />
          </button>
          {MORE_LINKS.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} onClick={() => setMore(false)} aria-current={active(path, href) ? "page" : undefined} className={MORE_ROW}>
              <Icon size={20} strokeWidth={1.75} aria-hidden className="shrink-0 text-accent" />
              <span className="flex-1">{label}</span>
              <ChevronRight size={16} strokeWidth={1.75} className="text-label-2" aria-hidden />
            </Link>
          ))}
          <div className="mx-2 my-1 border-t border-[var(--sep)]" />
          <button type="button" onClick={() => { resetDemo(); setMore(false); }} className={`${MORE_ROW} text-label-2`}>
            <RotateCcw size={20} strokeWidth={1.75} aria-hidden /> Reset demo
          </button>
          <p className="t-caption px-2 pt-1">Demo: campus data is fictional. No real university systems are connected.</p>
        </div>
      </Sheet>

      <NotificationSheet open={notifOpen} onClose={() => { setNotifOpen(false); notif.markAllRead(); }} state={notif} />
      <UpdatesBanner suppress={mobileChat} followUps={notif.items.filter(n => (n.assignmentChangeId || (n.watchAssignmentId && n.action)) && notif.isUnread(n.key))} onFollowUpSeen={notif.markRead} />
      <main id="main" className={`app-main relative z-10 mx-auto w-full px-4 py-6 sm:px-6 lg:px-8 ${mobileChat ? "today-workspace" : ""}`}>
        <AgentPanel inline={mobileChat} followUps={notif.items.filter(n => (n.assignmentChangeId || n.watchAssignmentId) && notif.isUnread(n.key))} />
        {!mobileChat && children}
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

// The way back to a closed assistant on every screen size. Hidden where the chat is already on the page.
function AskButton({ mobileChat }: { mobileChat: boolean }) {
  const path = usePathname();
  const params = useSearchParams();
  const task = useMailTask(path === "/mail" ? params.get("task") : null);
  const { openAgent, agentOpen } = useApp();
  const workspace = useWorkspaceTask(path === "/workspace" ? params.get("task") : null);
  if (task || workspace) return null;
  return <AnimatePresence>
    {!mobileChat && !agentOpen && (
      <motion.button initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.6, opacity: 0 }} transition={SPRING} onClick={() => openAgent()} aria-label="Ask Compass" className="compass-ask-fab press fixed right-4 z-30 flex h-14 items-center gap-2 rounded-full bg-accent pl-4 pr-5 text-accent-fg shadow-lg lg:bottom-6 lg:right-6" style={{ boxShadow: "var(--shadow-md)" }}>
        <Sparkles size={20} strokeWidth={2.4} /> <span className="font-semibold">Ask<span className="max-lg:hidden"> Compass</span></span>
      </motion.button>
    )}
  </AnimatePresence>;
}

export { BookOpen };
