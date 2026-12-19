"use client";

import { AnimatePresence, MotionConfig, motion, useIsPresent, useReducedMotion } from "motion/react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { ArrowRight, Bell, BookOpen, CalendarDays, CalendarX2, ChevronLeft, ClipboardCheck, FlaskConical, Info, MapPin, Footprints, RefreshCw, Sparkles, Users, type LucideIcon } from "lucide-react";
import { SYSTEM_ICON } from "@/components/connections/ConnectionsView";
import { Pill } from "@/components/ui/kit";
import { ASSIGNMENTS, CLASSES, COURSES, COURSE_BY_ID, DEMO_NAME, STUDENT, type Tone } from "@/lib/data/academics";
import { CLUBS, EVENTS } from "@/lib/data/life";
import { SPRING } from "@/lib/hooks";
import { readOnboarding, subscribeOnboarding, writeOnboarding, writeStudentName, writeWelcomeBriefing, type OnboardingState } from "@/lib/onboarding";
import { useApp } from "@/lib/state";
import { useCampus } from "@/lib/sync/CampusProvider";
import { DEMO_NOW, WEEK_START, dateShort, dayLong, timeOf } from "@/lib/time";
import { SYSTEM_IDS, SYSTEM_LABEL, type SystemId } from "@/lib/world/types";

const SUMMARY: Record<SystemId, string> = {
  moodle: "Courses, assignments and announcements",
  ac: "Timetable and official notices",
  finance: "Fee balance and instalment dates",
  mail: "Subject, sender and text of inbox messages",
};

const STEPS = ["welcome", "signin", "you", "subjects", "activities", "week", "connect"] as const;
type Step = (typeof STEPS)[number];

const TONE_CHIP: Record<Tone, string> = {
  blue: "bg-accent-soft text-accent", orange: "bg-orange-soft text-orange", purple: "bg-purple-soft text-purple",
  green: "bg-green-soft text-green", teal: "bg-teal-soft text-teal", red: "bg-red-soft text-red",
};

/** A playful landing for the mascots and graphics only: a small overshoot reads as arriving, not sliding. */
const POP = { type: "spring", bounce: 0.35, duration: 0.6 } as const;

const timeOfIso = (iso?: string) => (iso ? new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) : "");
const buttonLabel = (n: number) => (n === SYSTEM_IDS.length ? "Allow and connect all four" : n === 1 ? "Allow and connect 1 system" : `Allow and connect ${n} systems`);
const firstOf = (name: string) => name.split(" ")[0];
const toMin = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
const dayIndex = (d: Date) => Math.floor((d.getTime() - WEEK_START.getTime()) / 86_400_000);

/**
 * First-run welcome on Today (UX-ADR-029). It tells a first-time visitor, usually a judge, who they are in this demo,
 * then connects the four invented systems in one tap (UX-ADR-008). The only typed field is a display name: no student ID or password.
 */
export function OnboardingSheet({ enabled }: { enabled: boolean }) {
  const { hydrated, connected } = useCampus();
  // The server and the first client render say "done", so the welcome never flashes before storage is read.
  const saved = useSyncExternalStore(subscribeOnboarding, readOnboarding, (): OnboardingState => "done");
  // Stays true once the student pressed Allow, so the flow can show the result after systems become connected.
  const [engaged, setEngaged] = useState(false);

  const open = enabled && hydrated && saved === "none" && (engaged || connected.length === 0);
  const router = useRouter();
  const { closeAgent } = useApp();
  // A phone shows the chat at `/`, so finishing goes to the Today home page, unless the student asked for Compass.
  const finish = (kind: "done" | "skipped", toChat = false) => {
    writeOnboarding(kind); writeWelcomeBriefing("pending"); setEngaged(false);
    if (!toChat && window.matchMedia("(max-width: 1023px)").matches) { closeAgent(); router.replace("/today"); }
  };

  return (
    <AnimatePresence>
      {/* With reduced motion, every movement below becomes a fade; the hints in CSS are off too. */}
      {open && <MotionConfig key="welcome" reducedMotion="user"><Flow engaged={engaged} onEngage={() => setEngaged(true)} onFinish={finish} /></MotionConfig>}
    </AnimatePresence>
  );
}

function Flow({ engaged, onEngage, onFinish }: { engaged: boolean; onEngage: () => void; onFinish: (kind: "done" | "skipped", toChat?: boolean) => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [step, setStep] = useState<Step>("welcome");
  const [back, setBack] = useState(false);
  const [name, setName] = useState("");
  const reduce = useReducedMotion();

  // A native modal dialog: the browser traps focus, makes the page behind inert and hands Escape to onCancel.
  useLayoutEffect(() => {
    const d = dialogRef.current;
    if (d && !d.open) d.showModal();
  }, []);

  // Leave the modal state at once, so whatever opens next (the assistant) can take focus while this fades out.
  const end = (kind: "done" | "skipped") => { dialogRef.current?.close(); onFinish(kind); };
  const go = (next: Step) => { setBack(STEPS.indexOf(next) < STEPS.indexOf(step)); setStep(next); };
  const index = STEPS.indexOf(step);
  const offset = reduce ? 0 : back ? -40 : 40;

  return (
    <motion.dialog
      ref={dialogRef}
      aria-label="Welcome to XMUM Compass"
      onCancel={(e) => { e.preventDefault(); end(engaged ? "done" : "skipped"); }}
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}
      className="onb fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none overflow-hidden bg-bg p-0 text-label grid grid-cols-1 lg:place-items-center"
    >
      <div className="relative mx-auto flex h-dvh w-full max-w-[460px] flex-col lg:h-[min(800px,calc(100dvh_-_48px))]">
        <header className="flex h-14 shrink-0 items-center gap-2 px-4">
          {index > 0 && !engaged ? (
            <button type="button" onClick={() => go(STEPS[index - 1])} aria-label="Back" className="press grid h-10 w-10 place-items-center rounded-full text-label-2 hover:bg-surface-2"><ChevronLeft size={22} aria-hidden /></button>
          ) : <span className="h-10 w-10" />}
          <div className="flex flex-1 justify-center gap-1.5" role="img" aria-label={`Step ${index + 1} of ${STEPS.length}`}>
            {STEPS.map((s, i) => <span key={s} className={`h-1.5 rounded-full transition-all duration-300 ${i === index ? "w-5 bg-accent" : i < index ? "w-1.5 bg-accent/60" : "w-1.5 bg-sep"}`} />)}
          </div>
          <span className="h-10 w-10" />
        </header>

        <AnimatePresence mode="popLayout" initial={false} custom={offset}>
          <motion.div
            key={step}
            custom={offset}
            variants={{ enter: (o: number) => ({ opacity: 0, x: o }), center: { opacity: 1, x: 0 }, leave: (o: number) => ({ opacity: 0, x: -o }) }}
            initial="enter" animate="center" exit="leave"
            transition={reduce ? { duration: 0.15 } : SPRING}
            className="flex min-h-0 flex-1 flex-col"
          >
            <Leaving>
            {step === "welcome" && <Welcome onNext={() => go("signin")} onSkip={() => end("skipped")} />}
            {step === "signin" && <SignIn name={name} setName={setName} onNext={(typed) => { writeStudentName(typed); go("you"); }} />}
            {step === "you" && <You onNext={() => go("subjects")} />}
            {step === "subjects" && <Subjects onNext={() => go("activities")} />}
            {step === "activities" && <Activities onNext={() => go("week")} />}
            {step === "week" && <Week onNext={() => go("connect")} />}
            {step === "connect" && <Connect onEngage={onEngage} onFinish={end} />}
            </Leaving>
          </motion.div>
        </AnimatePresence>
      </div>
    </motion.dialog>
  );
}

/** A step on its way out is inert and hidden from assistive tech, so it cannot be pressed twice or read twice. */
function Leaving({ children }: { children: ReactNode }) {
  const present = useIsPresent();
  return <div inert={!present} aria-hidden={!present || undefined} className="flex min-h-0 flex-1 flex-col">{children}</div>;
}

/** Scrolling content above, a pinned footer below, so the primary button sits in the same place on every step. */
function Frame({ children, footer }: { children: ReactNode; footer: ReactNode }) {
  const bodyRef = useRef<HTMLDivElement>(null);
  // Each step replaces the last, so move focus to its heading for screen readers, unless a field on this step already took it.
  useEffect(() => {
    const root = bodyRef.current;
    if (root && !root.contains(document.activeElement)) root.querySelector<HTMLElement>("h2")?.focus({ preventScroll: true });
  }, []);
  return (
    <>
      <div ref={bodyRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pb-4 pt-2">{children}</div>
      <div className="shrink-0 px-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3">{footer}</div>
    </>
  );
}

const Heading = ({ eyebrow, children, sub }: { eyebrow: string; children: ReactNode; sub?: ReactNode }) => (
  <>
    <p className="t-eyebrow">{eyebrow}</p>
    <h2 tabIndex={-1} className="t-title mt-2 outline-none">{children}</h2>
    {sub && <p className="t-sub mt-2.5">{sub}</p>}
  </>
);

/** Rows arrive one after another, so the eye follows the story top to bottom. */
function Rise({ i, children, className = "" }: { i: number; children: ReactNode; className?: string }) {
  const reduce = useReducedMotion();
  return (
    <motion.div initial={{ opacity: 0, y: reduce ? 0 : 10 }} animate={{ opacity: 1, y: 0 }} transition={{ ...SPRING, delay: reduce ? 0 : 0.12 + i * 0.07 }} className={className}>
      {children}
    </motion.div>
  );
}

/** The campus guide: a mascot that hops in, then says one short line. */
function Narrator({ src = "/brand/corn-graduate.png", delay = 0.25, children }: { src?: string; delay?: number; children: ReactNode }) {
  const reduce = useReducedMotion();
  return (
    <div className="flex items-center gap-2 sm:gap-3">
      <motion.span
        initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.5, y: 12, rotate: -8 }}
        animate={{ opacity: 1, scale: 1, y: 0, rotate: 0 }}
        transition={reduce ? { duration: 0.2 } : { ...POP, delay }}
        className="shrink-0"
      >
        <Image src={src} alt="" width={128} height={128} className="onb-float size-[clamp(5.75rem,26vw,8rem)] object-contain drop-shadow-md" />
      </motion.span>
      <motion.p
        initial={{ opacity: 0, x: reduce ? 0 : -8 }} animate={{ opacity: 1, x: 0 }} transition={{ ...SPRING, delay: reduce ? 0 : delay + 0.18 }}
        className="onb-say min-w-0 flex-1 rounded-2xl rounded-tl-md px-3.5 py-2.5 text-[0.95rem] leading-snug ring-1 ring-sep"
      >
        {children}
      </motion.p>
    </div>
  );
}

/** The one action on a step. Once the step has settled it glows twice to show where to go next. */
const Primary = ({ children, onClick, disabled }: { children: ReactNode; onClick: () => void; disabled?: boolean }) => (
  <button type="button" onClick={onClick} disabled={disabled} className="onb-nudge press btn btn-primary w-full disabled:opacity-40">{children}</button>
);
const Quiet = ({ children, onClick }: { children: ReactNode; onClick: () => void }) => (
  <button type="button" onClick={onClick} className="press btn mt-1.5 w-full bg-transparent text-label-2 hover:text-label">{children}</button>
);

/** What Compass looks after, flying out of the campus door into place around it. */
const ORBIT: { icon: LucideIcon; x: number; y: number; tone: string }[] = [
  { icon: CalendarDays, x: -110, y: -64, tone: "text-accent" },
  { icon: BookOpen, x: -74, y: -128, tone: "text-purple" },
  { icon: Bell, x: 0, y: -152, tone: "text-orange" },
  { icon: Users, x: 74, y: -128, tone: "text-teal" },
  { icon: MapPin, x: 110, y: -64, tone: "text-red" },
];

function WelcomeScene() {
  const reduce = useReducedMotion();
  // The building rises only once its picture has arrived, so a slow first load never plays to an empty stage.
  const [loaded, setLoaded] = useState(false);
  return (
    <div className="relative mx-auto h-[clamp(218px,30dvh,250px)] w-full max-w-[360px]" aria-hidden>
      <motion.div initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 1.2, ease: [0.22, 1, 0.36, 1] }} className="onb-glow absolute left-1/2 top-[38%] h-[260px] w-[260px] -translate-x-1/2 -translate-y-1/2 rounded-full" />
      <motion.div
        initial={reduce ? { opacity: 0 } : { opacity: 0, y: 40, scale: 0.92 }} animate={loaded ? { opacity: 1, y: 0, scale: 1 } : undefined}
        transition={reduce ? { duration: 0.3 } : { ...SPRING, duration: 0.8 }}
        className="absolute inset-x-0 bottom-0"
      >
        <Image src="/brand/campus-building.png" alt="" width={300} height={150} priority onLoad={() => setLoaded(true)} onError={() => setLoaded(true)} className="mx-auto h-auto w-[300px] drop-shadow-xl" />
      </motion.div>
      {ORBIT.map(({ icon: Icon, x, y, tone }, i) => (
        <motion.span
          key={i}
          initial={reduce ? { opacity: 0, x, y } : { opacity: 0, x: 0, y: 0, scale: 0.3 }}
          animate={{ opacity: 1, x, y, scale: 1 }}
          transition={reduce ? { duration: 0.3, delay: 0.2 } : { ...POP, delay: 0.55 + i * 0.09 }}
          style={{ animationDelay: (-0.6 * i) + "s" }} className="onb-float onb-bubble absolute bottom-[70px] left-1/2 -ml-[22px] grid h-11 w-11 place-items-center rounded-full"
        >
          <Icon size={20} className={tone} />
        </motion.span>
      ))}
      <motion.span
        initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.4, rotate: -12 }} animate={{ opacity: 1, scale: 1, rotate: 0 }}
        transition={reduce ? { duration: 0.3 } : { ...POP, delay: 1.1 }}
        className="absolute -right-1 bottom-0"
      >
        <Image src="/brand/corn-prawn-logo.png" alt="" width={108} height={108} className="size-[108px] object-contain drop-shadow-lg" />
      </motion.span>
    </div>
  );
}

function Welcome({ onNext, onSkip }: { onNext: () => void; onSkip: () => void }) {
  return (
    <Frame footer={<><Primary onClick={onNext}>Connect to XMUM <ArrowRight size={17} aria-hidden /></Primary><Quiet onClick={onSkip}>Skip for now</Quiet></>}>
      <div className="@container flex min-h-full flex-col justify-center pb-2 text-center">
        <WelcomeScene />
        <Rise i={4}><p className="t-eyebrow mt-3">Fictional demo</p></Rise>
        <Rise i={5}><h2 tabIndex={-1} className="onb-brand onb-float t-display mt-2 outline-none">XMUM Compass</h2></Rise>
        <Rise i={6}><p className="t-sub mx-auto mt-3 max-w-[22rem] !text-[1.05rem]">Your classes, deadlines, clubs and campus in one calm place, with an assistant that notices changes and plans around them.</p></Rise>
        <Rise i={7}><p className="t-caption !text-[0.72rem] mx-auto mt-5 max-w-[20rem]">Every person, course and system here is made up. Nothing connects to a real XMUM account.</p></Rise>
      </div>
    </Frame>
  );
}

/** The demo student card. On sign-in it fills in as you type; on the next step it is issued and catches the light. */
function StudentCard({ name, issued = false }: { name: string; issued?: boolean }) {
  const rows: [string, string][] = [["Programme", "BSc Computer Science"], ["Year", STUDENT.year], ["Now", STUDENT.semester], ["Student ID", STUDENT.id]];
  return (
    <div className={`onb-card relative overflow-hidden rounded-[26px] text-white ${issued ? "px-5 pt-3 pb-10" : "px-5 py-3"}`} data-issued={issued || undefined} data-blank={!name || undefined}>
      <div className="relative flex items-center justify-between">
        <span className="text-[0.7rem] font-semibold uppercase tracking-[0.12em] text-white/75">XMUM student card (demo)</span>
      </div>
      <div className="relative mt-3 flex items-center gap-3">
        <p className="onb-card-name min-w-0 flex-1 pb-1 font-bold leading-tight tracking-[-0.02em] [overflow-wrap:anywhere] text-[1.6rem]">{name || "Your name"}</p>
        <Image src="/brand/campus-building.png" alt="" width={180} height={90} className="onb-card-building max-h-16 w-[41%] max-w-[180px] shrink-0 object-contain" />
      </div>
      <dl className="relative mt-2 grid grid-cols-2 gap-x-4 gap-y-1">
        {rows.map(([k, v], i) => (
          <Rise key={k} i={issued ? i + 2 : 0}>
            <dt className="text-[0.66rem] font-semibold uppercase tracking-[0.08em] text-white/70">{k}</dt>
            <dd className="text-[0.95rem] font-semibold">{v}</dd>
          </Rise>
        ))}
      </dl>
      {issued && (
        <motion.span
          initial={{ opacity: 0, scale: 1.8, rotate: -24 }} animate={{ opacity: 1, scale: 1, rotate: -12 }} transition={{ ...POP, delay: 0.9 }}
          className="absolute bottom-3.5 right-4 rounded-lg border-2 border-white/80 px-2 py-0.5 text-[0.72rem] font-bold uppercase tracking-[0.14em] text-white/90"
        >
          Issued
        </motion.span>
      )}
    </div>
  );
}

function SignIn({ name, setName, onNext }: { name: string; setName: (v: string) => void; onNext: (typed: string) => void }) {
  const [showInfo, setShowInfo] = useState(false);
  const typed = name.trim();
  return (
    <Frame footer={<><Primary onClick={() => onNext(typed)} disabled={!typed}>Continue</Primary><Quiet onClick={() => { setName(""); onNext(""); }}>Use the demo name, {DEMO_NAME}</Quiet></>}>
      <Heading eyebrow="Demo sign-in">What should we call you?</Heading>
      <div className="mt-1"><Narrator>Hi, I am your campus guide. Tell me your name and I will print your student card.</Narrator></div>
      <form className="mt-1" onSubmit={(e) => { e.preventDefault(); if (typed) onNext(typed); }}>
        <div className="flex items-center gap-1"><label htmlFor="onb-name" className="t-caption font-semibold text-label">Your name</label>
          <button type="button" aria-label="About your demo name" aria-expanded={showInfo} aria-controls="onb-name-info" onClick={() => setShowInfo(!showInfo)} className="grid size-7 place-items-center rounded-full text-label-2"><Info size={15} /></button>
        </div>
        <input
          id="onb-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} autoComplete="name" autoFocus enterKeyHint="next"
          placeholder={DEMO_NAME}
          data-empty={!typed || undefined}
          className="onb-field mt-1 block h-11 w-full rounded-2xl bg-surface px-4 text-[1.15rem] tracking-[-0.01em] outline-none ring-1 ring-sep transition-shadow placeholder:text-label-3 focus:ring-2 focus:ring-accent"
        />
        <p hidden={!showInfo} id="onb-name-info" className="t-caption mt-2">Use a fictional name for this demo. Your name is stored in this browser and used in demo requests. Your first name helps the AI address you. Reset demo clears the local name.</p>
      </form>
      <Rise i={3} className="mt-5"><StudentCard name={typed} /></Rise>
    </Frame>
  );
}

function You({ onNext }: { onNext: () => void }) {
  const name = STUDENT.name;
  return (
    <Frame footer={<Primary onClick={onNext}>Show me my subjects</Primary>}>
      <Heading eyebrow="Your demo identity" sub="For this demo, you are a first-year Computer Science student at XMUM.">Welcome, {name}.</Heading>
      <motion.div
        initial={{ opacity: 0, y: 24, rotateX: 18, scale: 0.96 }} animate={{ opacity: 1, y: 0, rotateX: 0, scale: 1 }}
        transition={{ ...SPRING, duration: 0.7, delay: 0.1 }} style={{ transformPerspective: 900 }}
        className="mt-6"
      >
        <StudentCard name={name} issued />
      </motion.div>
      <div className="mt-6"><Narrator delay={1.2}>That is you now. Week 10 of your first semester, and it is a busy one.</Narrator></div>
    </Frame>
  );
}

function Subjects({ onNext }: { onNext: () => void }) {
  const credits = COURSES.reduce((n, c) => n + c.credits, 0);
  const hours = CLASSES.filter((c) => c.status !== "makeup").reduce((n, c) => n + (toMin(c.end) - toMin(c.start)) / 60, 0);
  return (
    <Frame footer={<Primary onClick={onNext}>What I do outside class</Primary>}>
      <Heading eyebrow="Your subjects" sub={`${COURSES.length} subjects, ${credits} credit hours. That is ${hours} hours of class every week, and your timetable, deadlines and notices all come from them.`}>What you are studying</Heading>
      <ul className="mt-5 space-y-2">
        {COURSES.map((c, i) => (
          <Rise key={c.id} i={i}>
            <li className="flex items-center gap-3 rounded-2xl bg-surface p-3 ring-1 ring-sep">
              <span className={`shrink-0 rounded-lg px-2 py-1 text-[0.72rem] font-bold tracking-[0.02em] ${TONE_CHIP[c.tone]}`}>{c.code}</span>
              <span className="onb-serif min-w-0 flex-1 font-semibold leading-tight tracking-[-0.01em]">{c.title}</span>
              <span className="t-caption shrink-0 tabular-nums">{c.credits} h a week</span>
            </li>
          </Rise>
        ))}
      </ul>
      <div className="mt-6"><Narrator delay={0.9}>{hours} hours of class a week, plus labs and quizzes. Now for the fun part.</Narrator></div>
    </Frame>
  );
}

/** The lakeside loop the Running Club uses: a shore path around the lake, with every tree and the flag kept off it.
 * The route draws itself once, then the flag pops in; nothing keeps moving after that. */
const ROUTE = "M52 152 A120 30 0 1 1 292 152 A120 30 0 1 1 52 152";
const TREES = [[30, 116, 9], [112, 114, 6], [220, 112, 7], [316, 122, 9], [22, 184, 11], [318, 182, 10]];

function RunScene() {
  const reduce = useReducedMotion();
  return (
    <svg viewBox="0 0 340 200" preserveAspectRatio="xMidYMax slice" className="block h-[clamp(6rem,17dvh,8.5rem)] w-full" role="img" aria-label="Illustration: a sunrise run around the campus lake">
      <defs>
        <linearGradient id="onb-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffb98d" /><stop offset=".55" stopColor="#ffe2bf" /><stop offset="1" stopColor="#fff4e4" /></linearGradient>
        <linearGradient id="onb-lake" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#9fd3ef" /><stop offset="1" stopColor="#6fb4dc" /></linearGradient>
      </defs>
      <rect width="340" height="200" fill="url(#onb-sky)" />
      <motion.circle cx="252" r="24" fill="#ffd15c" initial={{ cy: reduce ? 84 : 140, opacity: 0.6 }} animate={{ cy: 84, opacity: 1 }} transition={{ duration: reduce ? 0 : 1.6, ease: [0.22, 1, 0.36, 1] }} />
      <circle cx="252" cy="84" r="40" fill="#ffd15c" opacity=".18" />
      <path d="M0 118 C 50 96, 96 100, 140 112 S 230 92, 340 110 V 200 H 0 Z" fill="#f1a983" opacity=".45" />
      <path d="M0 124 C 60 110, 120 114, 170 118 S 280 108, 340 120 V 200 H 0 Z" fill="#a9d8a0" />
      <ellipse cx="172" cy="152" rx="102" ry="20" fill="url(#onb-lake)" />
      <path d="M110 150 h 36 M 192 156 h 46 M 156 146 h 20" stroke="#fff" strokeWidth="2" strokeLinecap="round" opacity=".6" />
      {TREES.map(([x, y, r], i) => (
        <g key={i}><rect x={x - 1.5} y={y} width="3" height={r * 0.9} fill="#8a5a3c" /><circle cx={x} cy={y - r * 0.2} r={r} fill={i % 2 ? "#6fbf73" : "#58a85f"} /></g>
      ))}
      <path d={ROUTE} fill="none" stroke="#fff" strokeWidth="9" strokeLinecap="round" opacity=".85" />
      <motion.path d={ROUTE} fill="none" stroke="#ff7a45" strokeWidth="4" strokeLinecap="round" strokeDasharray="0 1" initial={{ pathLength: reduce ? 1 : 0 }} animate={{ pathLength: 1 }} transition={{ duration: reduce ? 0 : 1.6, delay: reduce ? 0 : 0.3, ease: "easeInOut" }} />
      {/* The start flag stands just outside the loop so it never sits on the path. */}
      <motion.g initial={{ scale: reduce ? 1 : 0 }} animate={{ scale: 1 }} transition={{ ...POP, delay: reduce ? 0 : 1.7 }} style={{ originX: "40px", originY: "158px" }}>
        <line x1="40" y1="158" x2="40" y2="132" stroke="#213f68" strokeWidth="2.5" strokeLinecap="round" />
        <path d="M40 133 L 24 139 L 40 145 Z" fill="#ff7a45" />
      </motion.g>
    </svg>
  );
}

function Activities({ onNext }: { onNext: () => void }) {
  const club = CLUBS.find((c) => c.id === STUDENT.committee.clubId)!;
  const event = EVENTS.find((e) => e.clubId === club.id);
  const facts = [`Meets ${club.meets.replace(/^(\w+) /, "$1 at ")}`, club.room, `${club.members} members`].filter(Boolean) as string[];
  return (
    <Frame footer={<Primary onClick={onNext}>Show me this week</Primary>}>
      <Heading eyebrow="Extracurricular activities" sub={<>You are the <strong className="text-label">{STUDENT.committee.role}</strong> on the <strong className="text-label">{club.name}</strong> committee.</>}>Outside class</Heading>
      <motion.div
        initial={{ opacity: 0, y: 16, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ ...SPRING, delay: 0.1 }}
        className="relative mt-5 overflow-hidden rounded-[24px] shadow-[var(--shadow-md)] ring-1 ring-black/5"
      >
        <RunScene />
        <span className="onb-bubble absolute left-3 top-3 rounded-full px-3 py-1.5 text-[0.78rem] font-semibold text-label">{club.name}</span>
      </motion.div>
      <Rise i={3}>
        <ul className="mt-3 flex flex-wrap gap-2" aria-label="About the club">
          {facts.map((f) => <li key={f} className="rounded-full bg-surface px-3 py-1.5 text-[0.8rem] font-medium ring-1 ring-sep">{f}</li>)}
        </ul>
      </Rise>
      {event && (
        <Rise i={4}>
          <div className="onb-serif mt-4 rounded-2xl bg-orange-soft/50 p-4 ring-1 ring-orange/25">
            <p className="t-eyebrow !text-orange">Your event this Saturday</p>
            <p className="mt-1 text-[1.05rem] font-bold tracking-[-0.01em]">{event.title}</p>
            <p className="mt-1 text-[0.92rem] leading-snug">{event.when.split(",")[0]}, {event.start} to {event.end}, starting at {event.where}. As the event planner, you plan the route, the water station and the sign-ups.</p>
          </div>
        </Rise>
      )}
      <div className="mt-5"><Narrator src="/brand/club-tent.png" delay={1.3}>Your first big event as the event planner. Let us make sure it fits around your week.</Narrator></div>
    </Frame>
  );
}

type WeekItem = { icon: LucideIcon; tone: string; dot: string; days: number[]; text: string };

/** Monday to Sunday of the demo week, with a dot on each day something lands. */
function WeekStrip({ items }: { items: WeekItem[] }) {
  const reduce = useReducedMotion();
  const today = dayIndex(DEMO_NOW);
  return (
    <div className="mt-5 grid grid-cols-7 gap-1 rounded-2xl bg-surface p-2 ring-1 ring-sep" role="img" aria-label="This week at a glance: Monday has a cancelled class and a lab due, Tuesday a quiz, Thursday a make-up class and Saturday your club run.">
      {Array.from({ length: 7 }, (_, d) => {
        const date = new Date(WEEK_START.getTime() + d * 86_400_000);
        const dots = items.filter((it) => it.days.includes(d));
        return (
          <div key={d} className={`flex flex-col items-center rounded-xl py-2 ${d === today ? "bg-accent text-accent-fg" : ""}`}>
            <span className={`text-[0.66rem] font-semibold uppercase tracking-[0.06em] ${d === today ? "text-accent-fg/85" : "text-label-2"}`}>{dayLong(date).slice(0, 3)}</span>
            <span className="mt-0.5 text-[1.05rem] font-bold tabular-nums">{dateShort(date).split(" ")[0]}</span>
            <span className="mt-1 flex h-2 gap-0.5">
              {dots.map((it, i) => (
                <motion.span key={i} initial={{ scale: 0 }} animate={{ scale: 1 }} transition={reduce ? { duration: 0.2 } : { ...POP, delay: 0.3 + items.indexOf(it) * 0.12 }} className={`h-1.5 w-1.5 rounded-full ${d === today ? "bg-accent-fg" : it.dot}`} />
              ))}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function Week({ onNext }: { onNext: () => void }) {
  const cancelled = CLASSES.find((c) => c.status === "cancelled");
  const makeup = CLASSES.find((c) => c.status === "makeup" && c.courseId === cancelled?.courseId);
  const [lab, quiz] = ["a1", "a2"].map((id) => ASSIGNMENTS.find((a) => a.id === id)!);
  const run = EVENTS.find((e) => e.clubId === STUDENT.committee.clubId);
  const items: WeekItem[] = [
    ...(cancelled ? [{ icon: CalendarX2, tone: "text-red", dot: "bg-red", days: makeup ? [cancelled.day, makeup.day] : [cancelled.day], text: `${COURSE_BY_ID[cancelled.courseId].code} tutorial at ${cancelled.start} today is cancelled.${makeup ? ` The make-up is on ${["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"][makeup.day]} at ${makeup.start}.` : ""}` }] : []),
    { icon: FlaskConical, tone: "text-orange", dot: "bg-orange", days: [dayIndex(new Date(lab.due))], text: `${lab.title} is due tonight at ${timeOf(new Date(lab.due))}.` },
    { icon: ClipboardCheck, tone: "text-purple", dot: "bg-purple", days: [dayIndex(new Date(quiz.due))], text: `${quiz.title} closes on ${dayLong(new Date(quiz.due))} at ${timeOf(new Date(quiz.due))}.` },
    ...(run ? [{ icon: Footprints, tone: "text-teal", dot: "bg-teal", days: [dayIndex(new Date(`${run.date}T${run.start}:00+08:00`))], text: `${run.title} on ${run.when.split(",")[0]} from ${run.start} at ${run.where}. You are leading it.` }] : []),
  ];
  return (
    <Frame footer={<Primary onClick={onNext}>Continue</Primary>}>
      <Heading eyebrow={`${dayLong(DEMO_NOW)} ${dateShort(DEMO_NOW)}, Week 10`}>This is your week</Heading>
      <WeekStrip items={items} />
      <ul className="mt-3 space-y-2">
        {items.map(({ icon: Icon, tone, text }, i) => (
          <Rise key={text} i={i + 1}>
            <li className="flex gap-3 rounded-2xl bg-surface p-3.5 ring-1 ring-sep">
              <Icon size={20} className={`mt-0.5 shrink-0 ${tone}`} aria-hidden />
              <span className="text-[0.95rem] leading-snug">{text}</span>
            </li>
          </Rise>
        ))}
      </ul>
      <div className="mt-5"><Narrator src="/brand/due-corn.png" delay={0.9}>Busy, right? Let Compass read your campus systems and it will plan around all of this for you.</Narrator></div>
    </Frame>
  );
}

/** A short burst behind the mascot when the systems connect. It plays once. */
function Burst() {
  return (
    <svg viewBox="-60 -60 120 120" className="onb-ray absolute inset-0 h-full w-full text-[#f0a93b]" aria-hidden>
      {Array.from({ length: 12 }, (_, i) => (
        <line key={i} x1="0" y1="-34" x2="0" y2={i % 2 ? "-44" : "-52"} stroke="currentColor" strokeWidth="4" strokeLinecap="round" transform={`rotate(${i * 30})`} opacity={i % 2 ? 0.55 : 0.9} />
      ))}
    </svg>
  );
}

function Connect({ onEngage, onFinish }: { onEngage: () => void; onFinish: (kind: "done" | "skipped", toChat?: boolean) => void }) {
  const { connections, syncing, failed, snapshot, connectMany, syncNow } = useCampus();
  const { openAgent } = useApp();
  const reduce = useReducedMotion();
  const name = STUDENT.name;
  const [picked, setPicked] = useState<SystemId[]>(() => [...SYSTEM_IDS]);
  const [result, setResult] = useState(false);
  const [showInfo, setShowInfo] = useState(false);
  const [error, setError] = useState("");
  const headingRef = useRef<HTMLHeadingElement>(null);

  // The button that was pressed disappears, so move focus to the new heading instead of losing it.
  useEffect(() => { if (result) headingRef.current?.focus({ preventScroll: true }); }, [result]);

  const toggle = (system: SystemId) => setPicked((now) => SYSTEM_IDS.filter((id) => (id === system ? !now.includes(id) : now.includes(id))));
  const allow = () => {
    if (picked.length === 0) return;
    if (!connectMany(picked)) { setError("Could not save the connections. Check that site storage is enabled, then try again."); return; }
    setError("");
    setResult(true);
    onEngage();
  };

  const connectedNow = SYSTEM_IDS.filter((s) => connections[s]);
  const problems = failed.filter((f) => connections[f.system]);
  const allRead = connectedNow.length > 0 && connectedNow.every((s) => snapshot?.fetchedAt[s]);

  const footer = !result ? (
    <>
      <Primary onClick={allow} disabled={picked.length === 0}>{picked.length === 0 ? "Choose a system to connect" : buttonLabel(picked.length)}</Primary>
      <Quiet onClick={() => onFinish("skipped")}>Skip for now</Quiet>
    </>
  ) : (
    <>
      <Primary onClick={() => { onFinish("done", true); openAgent(); }}><Sparkles size={17} aria-hidden /> Meet Compass</Primary>
      <Quiet onClick={() => onFinish("done")}>Done</Quiet>
    </>
  );

  return (
    <Frame footer={footer}>
      {!result ? (
        <>
          <div className="flex items-center justify-between gap-2">
            <p className="t-eyebrow">Read-only access</p>
            <button type="button" aria-label="About read-only access" aria-expanded={showInfo} aria-controls="onb-access-info" onClick={() => setShowInfo(!showInfo)} className="grid size-8 shrink-0 place-items-center rounded-full text-label-2 focus-visible:outline-2 focus-visible:outline-accent">
              <Info size={18} aria-hidden />
            </button>
          </div>
          <p hidden={!showInfo} id="onb-access-info" className="mt-2 rounded-2xl bg-surface-3 p-2.5 text-[0.85rem] leading-snug text-label-2">
            Read only. Compass cannot change anything in these systems, and no real XMUM system is contacted. What it reads stays in this browser, and you can disconnect at any time.
          </p>
          <h2 ref={headingRef} tabIndex={-1} className="t-title mt-2 outline-none">Connect your campus systems</h2>
          <p className="t-sub mt-2.5">Signed in as {name} (demo student). These four systems are invented, so there is no password to enter.</p>

          <div className="mt-3 flex items-center justify-between gap-2">
            <h3 className="t-eyebrow">Compass would like to read</h3>
            <button type="button" onClick={() => setPicked(picked.length === SYSTEM_IDS.length ? [] : [...SYSTEM_IDS])} className="press text-xs font-semibold text-accent underline-offset-2 hover:underline">
              {picked.length === SYSTEM_IDS.length ? "Clear all" : "Select all"}
            </button>
          </div>
          <ul className="mt-2 space-y-1.5">
            {SYSTEM_IDS.map((system, i) => {
              const Icon = SYSTEM_ICON[system];
              return (
                <Rise key={system} i={i}>
                  <li>
                    <label className="press flex min-h-12 cursor-pointer items-center gap-3 rounded-2xl bg-surface px-3 py-1.5 ring-1 ring-sep transition-colors has-[:checked]:bg-accent-soft/35 has-[:checked]:ring-accent/55 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent">
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent" aria-hidden><Icon size={20} /></span>
                      <span className="min-w-0 flex-1">
                        <span className="onb-serif block font-semibold tracking-[-0.01em]">{SYSTEM_LABEL[system]}</span>
                        <span className="t-caption block">{SUMMARY[system]}</span>
                      </span>
                      <input type="checkbox" checked={picked.includes(system)} onChange={() => toggle(system)} className="h-5 w-5 shrink-0 accent-[var(--accent)]" />
                    </label>
                  </li>
                </Rise>
              );
            })}
          </ul>

          {error && <p role="alert" className="mt-3 text-[0.85rem] font-semibold text-red">{error}</p>}
        </>
      ) : (
        <div role="status" aria-live="polite">
          <div className="relative mx-auto size-[clamp(5.5rem,15dvh,7.5rem)]" aria-hidden>
            {allRead && !problems.length && !reduce && <Burst />}
            <motion.span initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.4, y: 16 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={reduce ? { duration: 0.2 } : POP} className="absolute inset-3">
              <Image src="/brand/corn-graduate.png" alt="" width={124} height={124} className="onb-float h-full w-full object-contain drop-shadow-lg" />
            </motion.span>
          </div>
          <p className="t-eyebrow mt-1 text-center">All set, {firstOf(name)}</p>
          <h2 ref={headingRef} tabIndex={-1} className="t-title mt-2 text-center outline-none">
            {problems.length ? "Connected, with a problem" : allRead ? "You are connected" : "Reading your systems"}
          </h2>
          <p className="t-sub mt-2.5 text-center">
            {problems.length ? "Compass could not read every system. You can try again or carry on."
              : allRead ? `Compass read invented data from ${connectedNow.length === 1 ? "1 system" : `${connectedNow.length} systems`}. Nothing in them was changed. Your first briefing is ready when you are.`
                : "This takes about a second."}
          </p>
          <ul className="mt-3 space-y-1.5">
            {SYSTEM_IDS.map((system, i) => {
              const Icon = SYSTEM_ICON[system];
              const on = Boolean(connections[system]);
              const problem = problems.find((f) => f.system === system);
              const last = snapshot?.fetchedAt[system];
              const rowTone = on && problem ? "bg-orange-soft/20 ring-orange/45" : on && last ? "bg-green-soft/15 ring-green/35" : "bg-surface ring-sep";
              return (
                <Rise key={system} i={i}>
                  <li className={`flex min-h-12 items-center gap-3 rounded-2xl px-3 py-1.5 ring-1 transition-colors ${rowTone}`}>
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent" aria-hidden><Icon size={20} /></span>
                    <span className="min-w-0 flex-1">
                      <span className="onb-serif flex flex-wrap items-center gap-2 font-semibold tracking-[-0.01em]">
                        {SYSTEM_LABEL[system]}
                        {on ? (problem ? <Pill tone="orange">Unavailable</Pill> : last ? <Pill tone="green">Connected</Pill> : <Pill tone="blue">Reading</Pill>) : <Pill tone="blue">Not connected</Pill>}
                      </span>
                      <span className="t-caption block">
                        {!on ? "You can connect it later in Connections." : problem ? problem.error.message : last ? `Read at ${timeOfIso(last)}.` : syncing ? "Reading now." : "Connected. Not read yet."}
                      </span>
                    </span>
                    {problem && <button onClick={() => void syncNow()} disabled={syncing} className="press btn btn-sm btn-tint shrink-0"><RefreshCw size={14} /> Try again</button>}
                  </li>
                </Rise>
              );
            })}
          </ul>
        </div>
      )}
    </Frame>
  );
}
