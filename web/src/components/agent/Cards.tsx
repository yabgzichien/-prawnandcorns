"use client";

import { hasWalkingStop } from "@/lib/reply-places";
import { ROOM_BY_CODE } from "@/lib/data/campus";
import { canViewInside } from "@/lib/data/interiors";
import { CampusTour } from "../map/CampusTour";
import { ClassDirections } from "../map/ClassDirections";
import { UpcomingEventsCard } from "./UpcomingEventsCard";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { createWorkspaceTask, validDestination, type WorkspaceInput } from "@/lib/workspace-task";
import { createMailTask } from "@/lib/mail-task";
import { useState } from "react";
import { ArrowRight, Check, CheckCircle2, ChevronRight, Copy, ExternalLink, MapPin, Navigation, Pencil, Undo2 } from "lucide-react";
import { resolveWalkStop } from "@/lib/navigation/route";
import type { AgentCard } from "@/lib/agent";
import type { CardResolutionState } from "@/lib/chat-history/types";
import { COURSE_BY_ID } from "@/lib/data/academics";
import { dueLabel, atDay, dayShort, dateShort, timeOf } from "@/lib/time";
import { emailQuestions, reviewMessage } from "@/lib/communication";
import { mailtoHref } from "@/lib/email";
import { SEND_NOTE, SendEmailButton, useSentMail } from "@/components/mail/SendEmail";
import { Pill } from "@/components/ui/kit";
import { useApp } from "@/lib/state";
import { asMalaysiaIso, validateStudySessions, type StudySession } from "@/lib/planning";
import { DEMO_NOW } from "@/lib/time";
import { useCampus } from "@/lib/sync/CampusProvider";
import { classBlocksFrom, tasksFrom } from "@/lib/planning-demo";
import { IntelligenceCard } from "./IntelligenceCard";
import { SimulationCard } from "./SimulationCard";
import { UpdatesCard } from "./UpdatesCard";
import type { SimulationParams } from "@/lib/simulation";
import { AskaCard } from "./AskaCard";
import { LeaveCard } from "./LeaveCard";
import { DayOffCard } from "./DayOffCard";
import { EventCard, EventStatusCard } from "./EventCard";
import { RoomsCard } from "./RoomsCard";
import { BookingsCard } from "./BookingsCard";
import { MyClubsCard } from "./MyClubsCard";
import { DocumentsCard } from "./DocumentsCard";
import { SourcesCard } from "./SourcesCard";
import { EventFitCard } from "./EventFitCard";
import { PlanEntryCard } from "./PlanEntryCard";
import { GoalPlanCard } from "./GoalPlanCard";
import { AdviceCard } from "./AdviceCard";
import { PreferenceCard } from "./PreferenceCard";
import { ToolCard } from "./ToolCard";
import { examName } from "@/lib/calendar/semester";
import { GraduationCap } from "lucide-react";
import { GE_BY_CODE } from "@/lib/electives/catalogue";
import { meetingLabel } from "@/lib/electives/parse";
import { parsedOf } from "@/lib/electives/plan";

const statusTone = { overdue: "red", todo: "orange", progress: "blue", submitted: "green" } as const;

export type CardLifecycleProps = {
  conversationId?: string;
  historical?: boolean;
  calendarActionId?: string;
  cardState?: CardResolutionState;
  onCardStateChange?: (state: CardResolutionState | null) => void;
  scheduleChanged?: boolean;
  onRecheck?: () => void;
};

export function AgentCardView({
  card,
  onNavigate,
  onUndoLayout,
  onSimulationChange,
  lifecycle,
}: {
  card: AgentCard;
  onNavigate: () => void;
  onUndoLayout?: () => void;
  onSimulationChange?: (params: SimulationParams) => void;
  lifecycle?: CardLifecycleProps;
}) {
  switch (card.kind) {
    case "smart-gap":
    case "day-recovery":
      return (
        <IntelligenceCard
          card={card}
          onNavigate={onNavigate}
          historical={lifecycle?.historical}
          cardState={lifecycle?.cardState}
          onCardStateChange={lifecycle?.onCardStateChange}
          scheduleChanged={lifecycle?.scheduleChanged}
          onRecheck={lifecycle?.onRecheck}
        />
      );
    case "what-if":
      return (
        <SimulationCard
          result={card.result}
          onParamsChange={onSimulationChange}
          historical={lifecycle?.historical}
          cardState={lifecycle?.cardState}
          onCardStateChange={lifecycle?.onCardStateChange}
        />
      );
    case "study-plan":
      return (
        <StudyPlanCard
          card={card}
          historical={lifecycle?.historical}
          cardState={lifecycle?.cardState}
          onCardStateChange={lifecycle?.onCardStateChange}
        />
      );
    case "goal-plan":
      return <GoalPlanCard card={card} cardState={lifecycle?.cardState} onCardStateChange={lifecycle?.onCardStateChange} />;
    case "advice":
      return <AdviceCard card={card} />;
    case "preference":
      return <PreferenceCard card={card} cardState={lifecycle?.cardState} onCardStateChange={lifecycle?.onCardStateChange} />;
    case "updates":
      return (
        <UpdatesCard
          card={card}
          historical={lifecycle?.historical}
          cardState={lifecycle?.cardState}
          onCardStateChange={lifecycle?.onCardStateChange}
        />
      );
    case "aska":
      return <AskaCard draft={card.draft} conversationId={lifecycle?.conversationId} onNavigate={onNavigate} />;
    case "leave":
      return <LeaveCard card={card} />;
    case "day-off":
      return <DayOffCard card={card} historical={lifecycle?.historical} cardState={lifecycle?.cardState} onCardStateChange={lifecycle?.onCardStateChange} />;
    case "event":
      return <EventCard card={card} />;
    case "event-status":
      return <EventStatusCard card={card} onNavigate={onNavigate} />;
    case "rooms":
      return <RoomsCard card={card} onNavigate={onNavigate} historical={lifecycle?.historical} conversationId={lifecycle?.conversationId} />;
    case "bookings":
      return <BookingsCard result={card.result} onNavigate={onNavigate} historical={lifecycle?.historical} conversationId={lifecycle?.conversationId} />;
    case "my-clubs":
      return <MyClubsCard result={card.result} onNavigate={onNavigate} historical={lifecycle?.historical} />;
    case "documents":
      return <DocumentsCard card={card} onNavigate={onNavigate} />;
    case "due-today":
      return (
        <section aria-label={card.zh ? "今天到期的作业" : "Assignments due today"} className="mt-2.5 border-t border-sep pt-2">
          <p className="t-caption">{card.zh ? `Moodle 模拟数据，${card.date}。` : `Simulated Moodle records as of ${card.date}.`}</p>
          <details>
            <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold text-label">
              {card.zh ? `截止详情（${card.items.length} 项）` : `Deadline details (${card.items.length})`}
            </summary>
            <ul className="grid gap-2 pb-3 text-sm">
              {card.items.map((item, i) => <li key={item.id} className="break-words">
                {i > 0 && <><strong>{item.title}</strong>{`: ${item.time} MYT, `}</>}
                {COURSE_BY_ID[item.courseId]?.code ?? item.courseId}{card.zh ? `，占总成绩 ${item.weight}%` : `, ${item.weight}% of the course grade`}
                {i > 0 && item.passed && <p className="t-caption">{card.zh ? "已过截止时间。" : "The deadline has passed."}</p>}
                {i > 0 && item.markedHere && <p className="t-caption">{card.zh ? "Compass 标记为完成，Moodle 未显示已提交。" : "Marked done in Compass, not submitted in the Moodle demo."}</p>}
              </li>)}
            </ul>
          </details>
          <Link href="/hub?section=assignments" onClick={onNavigate} className="press-row inline-flex min-h-11 items-center gap-1.5 rounded-md text-sm font-semibold text-accent">
            {card.zh ? "打开作业列表" : "Open Assignments"} <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </section>
      );

    case "deadlines":
      return <DeadlinesCard items={card.items} onNavigate={onNavigate} conversationId={lifecycle?.conversationId} />;

    case "class": {
      const c = card.session;
      const course = COURSE_BY_ID[c.courseId];
      const cancelled = c.status === "cancelled";
      return (
        <div className="overflow-hidden rounded-2xl bg-surface">
          <div className="flex items-start gap-3 p-3.5">
            <span className="mt-1 h-10 w-1 rounded-full" style={{ background: cancelled ? "var(--red)" : "var(--accent)" }} aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="font-semibold tracking-[-0.01em]">{course.code}, {c.kind}</p>
              <p className="t-caption">{c.start} to {c.end}, <span>{c.room}</span></p>
            </div>
            <Pill tone={cancelled ? "red" : c.status === "normal" ? "green" : "orange"}>{cancelled ? "Cancelled" : c.status === "room-changed" ? "Room changed" : c.status === "makeup" ? "Make-up" : "On"}</Pill>
          </div>
          {card.makeup && (
            <div className="border-t border-sep bg-green-soft px-3.5 py-2.5">
              <p className="text-[0.85rem] font-semibold text-green">{card.makeup.replacementId ? "Replacement class" : "Make-up class"} on {dayShort(atDay(card.makeup.day, card.makeup.start))} {dateShort(atDay(card.makeup.day, card.makeup.start))} at {card.makeup.start} in {card.makeup.room}</p>
              <WorkspaceAction input={{ kind: "map", destination: card.makeup.room }} conversationId={lifecycle?.conversationId} onNavigate={onNavigate} href={`/hub?section=map&focus=${card.makeup.room}`} className="mt-1 inline-flex items-center gap-1 text-[0.85rem] font-semibold text-green underline-offset-2 hover:underline"><MapPin size={14} /> Show {card.makeup.room} on map</WorkspaceAction>
            </div>
          )}
          {cancelled && !card.makeup && c.noticeId?.startsWith("rpl-") && (
            <Link href="/hub?section=timetable" onClick={onNavigate} className="press-row flex min-h-[44px] items-center justify-between border-t border-sep px-3.5 text-[0.9rem] font-semibold text-accent">Tell the lecturer which times work <ArrowRight size={16} /></Link>
          )}
          {!cancelled && process.env.NEXT_PUBLIC_LOCAL_TOUR === "yes" && <div className="border-t border-sep p-3">
            <ClassDirections session={c} onNavigate={onNavigate} />
          </div>}
          {!cancelled && <div className="flex flex-wrap gap-2 border-t border-sep p-3"><WorkspaceAction input={{ kind: "timetable", day: c.day }} conversationId={lifecycle?.conversationId} onNavigate={onNavigate} href="/hub?section=timetable" className="press btn btn-sm btn-plain">Open timetable</WorkspaceAction>{validDestination(c.room) && <WorkspaceAction input={{ kind: "map", destination: c.room }} conversationId={lifecycle?.conversationId} onNavigate={onNavigate} href={`/hub?section=map&focus=${c.room}`} className="press btn btn-sm btn-tint"><MapPin size={14} /> Show on map</WorkspaceAction>}</div>}
          {card.next && cancelled && (
            <div className="border-t border-sep px-3.5 py-2.5">
              <p className="t-caption">Next class: <span className="font-semibold text-label">{COURSE_BY_ID[card.next.courseId].code} at {card.next.start}</span> in {card.next.room}</p>
            </div>
          )}
        </div>
      );
    }

    case "schedule":
      return (
        <div className="min-w-0">
          <p className="text-sm font-semibold pt-1">{card.label}</p>
          <ul className="divide-y divide-sep">
            {card.items.map((c) => (
              <li key={c.id} className="flex items-center gap-3 py-2.5" style={{ opacity: c.status === "cancelled" ? 0.6 : 1 }}>
                <span className="tnum w-12 text-[0.85rem] font-semibold text-label-2">{c.start}</span>
                <div className="min-w-0 flex-1">
                  <p className={`break-words text-[0.95rem] font-semibold ${c.status === "cancelled" ? "line-through" : ""}`}>{COURSE_BY_ID[c.courseId].code}, {c.kind}</p>
                  <p className="t-caption">{c.room}{c.status === "room-changed" ? ` (was ${c.originalRoom})` : ""}</p>
                </div>
                {c.status === "cancelled" && <Pill tone="red">Cancelled</Pill>}
                {c.status === "makeup" && <Pill tone="blue">Make-up</Pill>}
                {c.status === "room-changed" && <Pill tone="orange">Room changed</Pill>}
              </li>
            ))}
          </ul>
          <WorkspaceAction input={{ kind: "timetable", day: card.items.length && card.items.every(c => c.day === card.items[0].day) ? card.items[0].day : null }} conversationId={lifecycle?.conversationId} onNavigate={onNavigate} href="/hub?section=timetable" className="press btn btn-sm btn-tint mt-2">Open timetable <ArrowRight size={14} /></WorkspaceAction>
        </div>
      );

    case "destination": {
      const { place, room } = card;
      const walk = hasWalkingStop(place.id);
      const destination = room?.code ?? place.id;
      if (!validDestination(destination)) return null;
      const url = "/hub?section=map&focus=" + encodeURIComponent(destination);
      const photo = (!room || room.code === "A3-LIB") && place.id === "A3" ? "360° shows the library entrance."
        : !room && place.id === "B1" ? "360° shows the ground floor cafeteria." : null;
      return <section aria-label={`Directions to ${destination}`} className="space-y-3 py-2">
        <div className="flex items-center gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent"><MapPin size={20} aria-hidden /></span>
          <div>
            <p className="font-semibold">{place.id === "CANTEEN" ? "D6 Cafeteria" : room && room.code !== place.id ? room.code + ", " + room.name : place.name}</p>
            {photo && <p className="t-caption">{photo}</p>}
          </div>
        </div>
        <div className="flex flex-wrap gap-2 [&>*]:min-h-11! max-sm:[&>*]:grow">
          {walk && <Link href={url + "&walkTo=" + encodeURIComponent(destination)} prefetch={false} onClick={onNavigate} className="press btn btn-sm btn-primary">Navigate</Link>}
          <CampusTour place={place.id} room={room?.code} from="chat" />
          {canViewInside(place.id, room?.code) && <Link href={url + "&inside=" + encodeURIComponent(place.id) + (room ? "&room=" + encodeURIComponent(room.code) : "")} prefetch={false} onClick={onNavigate} className="press btn btn-sm btn-plain">View inside</Link>}
          <WorkspaceAction input={{kind:"map",destination}} conversationId={lifecycle?.conversationId} onNavigate={onNavigate} href={url} className="press btn btn-sm btn-plain">Show on map</WorkspaceAction>
        </div>
      </section>;
    }

    case "room": {
      const dest = validDestination(card.room.code) ? card.room.code : card.place.id;
      const canWalk = Boolean(resolveWalkStop(dest));
      const walkParams = new URLSearchParams({ section: "map", focus: dest, walkTo: dest, ...(card.from ? { walkFrom: card.from } : {}) });
      if (process.env.NEXT_PUBLIC_LOCAL_TOUR === "yes" && card.room.floor !== "Outdoor" &&
          ROOM_BY_CODE[card.room.code]?.place === card.place.id && validDestination(card.room.code)) {
        return <AgentCardView card={{kind:"destination", place:card.place, room:card.room, walk:false}}
          onNavigate={onNavigate} lifecycle={lifecycle} />;
      }
      const dining = card.room.type === "Dining" && card.room.code === card.place.id &&
        (card.place.id === "CANTEEN" || card.place.id === "LY3");
      return (
        <div className="flex flex-wrap items-center gap-3 min-w-0 py-2">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent"><MapPin size={20} /></span>
          <div className="min-w-0 flex-1 basis-36">
            <p className="font-semibold tracking-[-0.01em]">{dining ? (card.place.id === "CANTEEN" ? "D6 Cafeteria" : "LY3 Cafeteria") : card.room.code}</p>
            <p className="t-caption break-words">{dining ? "Campus dining" : `${card.place.name}, ${card.room.floor}`}</p>
          </div>
          <div className="flex max-w-full flex-wrap gap-2 [&>*]:min-h-11! max-sm:[&>*]:grow">
            {dining && <CampusTour place={card.place.id} room={card.room.code} from="chat" />}
            {canWalk && (
              <Link
                href={`/hub?${walkParams.toString()}`}
                onClick={(event) => {
                  const custom = new CustomEvent("compass:map-directions", { detail: { to: dest, from: card.from }, cancelable: true });
                  if (!window.dispatchEvent(custom)) {
                    event.preventDefault();
                    return;
                  }
                  onNavigate();
                }}
                className={`press btn btn-sm ${card.navigate ? "btn-primary" : "btn-tint"}`}
              >
                <Navigation size={14} aria-hidden /> Get directions
              </Link>
            )}
            <WorkspaceAction input={{ kind: "map", destination: dest }} conversationId={lifecycle?.conversationId} onNavigate={onNavigate} href={`/hub?section=map&focus=${encodeURIComponent(dest)}`} className={`press btn btn-sm ${card.navigate && canWalk ? "btn-plain" : "btn-primary"}`}>Show on map</WorkspaceAction>
          </div>
        </div>
      );
    }

    case "email":
      return <EmailCard card={card} onNavigate={onNavigate} conversationId={lifecycle?.conversationId} />;

    case "layout":
      return (
        <div className="rounded-2xl bg-surface p-3.5">
          <ul className="space-y-1.5">
            {card.summary.map((s) => (
              <li key={s} className="flex items-center gap-2 text-[0.9rem] font-medium"><Check size={16} className="text-green" strokeWidth={3} /> {s}</li>
            ))}
          </ul>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Link href="/" onClick={onNavigate} className="press btn btn-sm btn-primary">View Home</Link>
            {lifecycle?.historical ? (
              <span className="t-caption">Applied during this conversation.</span>
            ) : (
              onUndoLayout && <button onClick={onUndoLayout} className="press btn btn-sm btn-plain"><Undo2 size={14} /> Undo</button>
            )}
          </div>
        </div>
      );

    case "clubs":
      return (
        <ul className="divide-y divide-sep min-w-0">
          {card.items.map((c) => (
            <li key={c.id} className="flex items-center gap-3 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="break-words text-[0.95rem] font-semibold tracking-[-0.01em]">{c.name}</p>
                <p className="t-caption break-words">{c.category}, {c.meets}{c.room ? `, ${c.room}` : ""}, {c.members} members</p>
              </div>
              <Pill tone="green">Recruiting</Pill>
            </li>
          ))}
          <li><Link href="/hub?section=clubs" onClick={onNavigate} className="press-row flex min-h-[44px] items-center justify-between text-[0.9rem] font-semibold text-accent">Browse all clubs <ArrowRight size={16} /></Link></li>
        </ul>
      );

    case "fees":
      return (
        <div className="flex flex-wrap items-center gap-3 min-w-0 py-2">

          <div className="min-w-0 flex-1">
            <p className="font-semibold tracking-[-0.01em]">{card.label}</p>
            <p className="t-caption">{card.total > 0 ? Math.round(card.paid / card.total * 100) : 0}% paid. RM {card.due.toLocaleString("en-MY")} due on {dateShort(new Date(card.dueIso))}</p>
          </div>
          <FinanceWorkspaceLink conversationId={lifecycle?.conversationId} onNavigate={onNavigate} />
        </div>
      );

    case "ge-plan": {
      const best = card.sets[0];
      return (
        <div className="overflow-hidden rounded-2xl bg-surface">
          {best ? (
            <div className="px-3.5 py-3">
              <p className="flex items-center justify-between gap-2 text-[0.95rem] font-semibold tracking-[-0.01em]">Best set for {card.target} credits <Pill tone="green">{best.credits} cr</Pill></p>
              <ul className="mt-1.5 grid gap-1">
                {best.codes.map((code) => <li key={code} className="text-[0.88rem]"><span className="font-semibold">{GE_BY_CODE[code].title}</span> <span className="t-caption">{code}, {GE_BY_CODE[code].stream}, {parsedOf(code).meetings.map(meetingLabel).join("; ")}</span></li>)}
              </ul>
              <ul className="mt-2 grid gap-0.5">{best.reasons.slice(0, 3).map((r) => <li key={r} className="t-caption flex items-start gap-1.5"><Check size={12} className="mt-0.5 shrink-0 text-green" />{r}</li>)}</ul>
              {card.sets.length > 1 && <p className="t-caption mt-2">{card.sets.length - 1} more option{card.sets.length === 2 ? "" : "s"} in the planner.</p>}
            </div>
          ) : (
            <p className="t-sub px-3.5 py-3">No set adds up to {card.target} credits without a clash.</p>
          )}
          <Link href={card.href} onClick={onNavigate} className="press-row flex min-h-[44px] items-center justify-between border-t border-sep px-3.5 text-[0.9rem] font-semibold text-accent">Open GE planner <ArrowRight size={16} /></Link>
        </div>
      );
    }

    case "upcoming-events":
      return <UpcomingEventsCard eventIds={card.eventIds} historical={lifecycle?.historical} />;

    case "event-fit":
      return <EventFitCard card={card} historical={lifecycle?.historical} />;

    case "plan-entry":
      return (
        <PlanEntryCard
          card={card}
          calendarActionId={lifecycle?.calendarActionId}
          historical={lifecycle?.historical}
          cardState={lifecycle?.cardState}
          onCardStateChange={lifecycle?.onCardStateChange}
        />
      );

    case "exams":
      return (
        <div className="min-w-0">
          <div className="py-2.5">
            <p className="flex flex-wrap items-center gap-2 text-[0.95rem] font-semibold tracking-[-0.01em]">{card.status.label} <Pill tone={card.status.phase === "teaching" ? "blue" : "orange"}>{card.status.phase === "teaching" ? "Teaching" : card.status.phase === "revision" ? "Revision" : card.status.phase === "exams" ? "Exams" : "Break"}</Pill></p>
            <p className="t-caption mt-0.5">{card.status.detail}</p>
          </div>
          <ul className="divide-y divide-sep border-t border-sep">
            {card.exams.map((e) => (
              <li key={e.id} className="flex items-start gap-3 py-2">
                <GraduationCap size={17} className="mt-0.5 shrink-0 text-accent" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="text-[0.92rem] font-semibold [overflow-wrap:anywhere]">{examName(e)}</p>
                  <p className="t-caption">{dayShort(new Date(e.start))} {dateShort(new Date(e.start))}, {timeOf(new Date(e.start))} to {timeOf(new Date(e.end))}, {e.room}, {e.weight}%</p>
                </div>
              </li>
            ))}
          </ul>
          <p className="t-caption border-t border-sep py-2">Simulated exam dates. Confirm with the exam office.</p>
        </div>
      );

    case "tool":
      return <ToolCard section={card.section} taskId={card.taskId} conversationId={lifecycle?.conversationId} />;

    case "sources":
      return <SourcesCard card={card} onNavigate={onNavigate} />;

    case "model-questions":
    case "guided-questions":
    case "suggest":
      return null;
  }
}

function DeadlinesCard({
  items,
  onNavigate,
  conversationId,
}: {
  items: Extract<AgentCard, { kind: "deadlines" }>["items"];
  onNavigate: () => void;
  conversationId?: string;
}) {
  const { submitted } = useApp();
  return (
    <ul className="divide-y divide-sep min-w-0">
      {items.map((a) => {
        const liveStatus = submitted.includes(a.id) ? "submitted" : a.status;
        return (
          <li key={a.id} className="flex items-center gap-3 py-2.5">
            <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: `var(--${liveStatus === "overdue" ? "red" : liveStatus === "todo" ? "orange" : liveStatus === "submitted" ? "green" : "accent"})` }} aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="break-words text-[0.95rem] font-semibold tracking-[-0.01em]">{a.title}</p>
              <p className="t-caption break-words">
                {COURSE_BY_ID[a.courseId].code}{liveStatus === "submitted" || liveStatus === "overdue" ? "" : `, ${dueLabel(new Date(a.due))}`}
              </p>
            </div>
            {liveStatus !== "todo" && <Pill tone={statusTone[liveStatus]}>
              {liveStatus === "progress" ? "In progress" : liveStatus === "overdue" ? "Overdue" : "Done"}
            </Pill>}
          </li>
        );
      })}
      <li><WorkspaceAction input={{ kind: "assignments", assignmentIds: items.map(a => a.id) }} conversationId={conversationId} onNavigate={onNavigate} href="/hub?section=assignments" className="press-row flex w-full min-h-[44px] items-center justify-between text-[0.9rem] font-semibold text-accent">Open Assignments <ArrowRight size={16} /></WorkspaceAction></li>
    </ul>
  );
}

function StudyPlanCard({
  card,
  historical,
  cardState,
  onCardStateChange,
}: {
  card: Extract<AgentCard, { kind: "study-plan" }>;
  historical?: boolean;
  cardState?: CardResolutionState;
  onCardStateChange?: (state: CardResolutionState | null) => void;
}) {
  const { confirmStudyPlan, studySessions, submitted, showToast } = useApp();
  const { data } = useCampus();
  const [sessions, setSessions] = useState<StudySession[]>(card.proposal.sessions);
  const [status, setStatus] = useState<"review" | "saved" | "rejected">(
    cardState?.status === "saved" ? "saved" : cardState?.status === "rejected" ? "rejected" : "review",
  );
  const [saveError, setSaveError] = useState("");
  const [editingTimes, setEditingTimes] = useState(false);
  const effectiveStatus = cardState?.status === "saved" ? "saved" : cardState?.status === "rejected" ? "rejected" : status;
  const alreadySavedInPlan = historical && sessions.length > 0 && sessions.every((s) =>
    studySessions.some((existing) => existing.title === s.title && existing.start === s.start && existing.end === s.end),
  );
  const issues = validateStudySessions(
    sessions, tasksFrom(data.assignments, submitted), [...classBlocksFrom(data.classes), ...card.proposal.blocked], studySessions, asMalaysiaIso(DEMO_NOW.getTime()),
  );
  const update = (id: string, field: "start" | "end", local: string) => {
    setSaveError("");
    setSessions((current) => current.map((s) => s.id === id ? { ...s, [field]: `${local}:00+08:00` } : s));
  };

  if (effectiveStatus !== "review") {
    return <div className="flex items-start gap-2.5 rounded-2xl border border-sep bg-surface p-4 text-[0.9rem] font-medium" role="status">
      {effectiveStatus === "saved" && <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-green" aria-hidden />}
      <span>{effectiveStatus === "saved" ? (cardState?.summary ?? "Study sessions confirmed and saved in this browser. Check your Home dashboard.") : "Plan rejected. Nothing was saved."}</span>
    </div>;
  }

  return (
    <section className="overflow-hidden rounded-2xl border border-sep bg-surface shadow-[var(--shadow-sm)]" aria-label="Review proposed study plan">
      <div className="border-b border-sep bg-surface-2/60 px-3.5 py-3">
        <div className="min-w-0">
          <h3 className="text-[0.95rem] font-semibold">Proposed study plan</h3>
          <p className="t-caption">
            {historical ? "Historical proposal, revalidated against current plans. " : ""}
            Malaysia time (UTC+8)
          </p>
        </div>
      </div>
      <div className="p-3 sm:p-4">
      {card.proposal.assumptions.map((assumption) => <p key={assumption} className="mb-3 rounded-lg bg-orange-soft px-3 py-2 text-[0.8rem] text-orange">Assumption: {assumption}</p>)}
      {sessions.length > 0 && <ol aria-label="Proposed sessions" className="divide-y divide-sep">
        {sessions.map((session) => <li key={session.id} className="py-2.5">
          <div className="flex items-start justify-between gap-2.5">
            <span className="mt-0.5 h-9 w-1 shrink-0 rounded-full bg-accent" aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="break-words text-sm font-semibold">{session.title}</p>
              <p className="mt-0.5 text-[0.8rem] tabular-nums text-label-2">
                {Number.isFinite(Date.parse(session.start)) && Number.isFinite(Date.parse(session.end))
                  ? `${dayShort(new Date(session.start))} ${dateShort(new Date(session.start))}, ${timeOf(new Date(session.start))} to ${timeOf(new Date(session.end))} MYT`
                  : "Choose a valid start and end time"}
              </p>
            </div>
            {editingTimes && <button type="button" onClick={() => {
              setSaveError("");
              setSessions((all) => all.filter((s) => s.id !== session.id));
            }} className="press min-h-8 shrink-0 text-xs font-medium text-label-2 underline-offset-2 hover:underline" aria-label={`Remove ${session.title}`}>Remove</button>}
          </div>
          {editingTimes && <div className="mt-2 grid gap-2">
            <label className="min-w-0 text-[0.76rem] font-medium text-label-2">Start
              <input type="datetime-local" step={300} value={session.start.slice(0, 16)} onChange={(e) => update(session.id, "start", e.target.value)} className="mt-1 block w-full min-w-0 rounded-lg border border-sep bg-surface px-2 py-2 text-[0.82rem] text-label" />
            </label>
            <label className="min-w-0 text-[0.76rem] font-medium text-label-2">End
              <input type="datetime-local" step={300} value={session.end.slice(0, 16)} onChange={(e) => update(session.id, "end", e.target.value)} className="mt-1 block w-full min-w-0 rounded-lg border border-sep bg-surface px-2 py-2 text-[0.82rem] text-label" />
            </label>
          </div>}
        </li>)}
      </ol>}
      {(sessions.length > 0 || card.proposal.skipped.length > 0) && (
        <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
          {card.proposal.skipped.length > 0 && (
            <details className="group min-w-0 flex-1 text-xs text-label-2">
              <summary className="flex min-h-11 w-fit cursor-pointer list-none items-center gap-1.5 rounded-md px-1 py-2 font-medium hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent [&::-webkit-details-marker]:hidden">
                <ChevronRight size={14} aria-hidden="true" className="shrink-0 group-open:rotate-90" />
                <span>{card.proposal.skipped.length} {card.proposal.skipped.length === 1 ? "task" : "tasks"} not scheduled</span>
              </summary>
              <ul className="ml-2 list-outside list-disc space-y-1.5 border-l border-sep pb-2 pl-5 leading-relaxed">
                {card.proposal.skipped.map((reason) => <li key={reason}>{reason}</li>)}
              </ul>
            </details>
          )}
          {sessions.length > 0 && (
            <button type="button" aria-expanded={editingTimes} onClick={() => setEditingTimes((open) => !open)} className="press inline-flex min-h-11 shrink-0 items-center gap-1 rounded-md px-1 text-xs font-semibold text-accent hover:bg-surface-2">
              <Pencil size={12} aria-hidden="true" /> {editingTimes ? "Done editing" : "Edit times"}
            </button>
          )}
        </div>
      )}
      {issues.length > 0 && <div className="mt-3 rounded-lg bg-red-soft px-3 py-2 text-[0.8rem] text-red" role="alert">
        {issues.slice(0, 3).map((issue, i) => <p key={i}>{issue}</p>)}
        {issues.length > 3 && <p>And {issues.length - 3} more conflicts.</p>}
      </div>}
      {saveError && <p className="mt-3 text-[0.8rem] text-red" role="alert">{saveError}</p>}
      <div className="mt-2 border-t border-sep pt-3" aria-label="Study plan review actions">
        {!alreadySavedInPlan && <p className="t-caption mb-2">{sessions.length > 0 ? "Not saved yet. Confirm to save in this browser." : "Nothing saved."}</p>}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          {sessions.length > 0 && <button type="button" disabled={issues.length > 0 || alreadySavedInPlan} className="press btn btn-primary min-h-11 justify-center disabled:cursor-not-allowed disabled:opacity-40" onClick={() => {
            const result = confirmStudyPlan(sessions, card.proposal.blocked);
            if (result.ok) {
              setStatus("saved");
              onCardStateChange?.({ status: "saved", summary: "Study sessions confirmed and saved in this browser.", at: new Date().toISOString() });
              showToast("Study plan saved to Home");
            }
            else setSaveError(result.error || "Could not save this plan.");
          }}><Check size={16} /> Confirm & save</button>}
          <button type="button" className="press min-h-11 rounded-lg border border-sep px-4 text-sm font-semibold text-label hover:bg-surface-2" onClick={() => {
            setStatus("rejected");
            onCardStateChange?.({ status: "rejected", summary: "Plan rejected. Nothing was saved.", at: new Date().toISOString() });
          }}>Reject plan</button>
        </div>
        {issues.length > 0 && <p className="mt-2 text-[0.78rem] text-red" role="status">Resolve the conflicts above before saving.</p>}
        {alreadySavedInPlan && issues.length === 0 && <p className="mt-2 text-[0.78rem] text-green" role="status">Already in your saved study plan.</p>}
      </div>
      </div>
    </section>
  );
}

function EmailCard({ card, onNavigate, conversationId }: { card: Extract<AgentCard, { kind: "email" }>; onNavigate: () => void; conversationId?: string }) {
  const router = useRouter();
  const { showToast } = useApp();
  const d = card.draft;
  const questions = emailQuestions(card.need).filter(q => (!card.structured || q.id !== "request") && (!card.clarified || !q.optional));
  const blocked = questions.some(q => !q.optional) || reviewMessage(d.subject, d.body).length > 0;
  const [copied, setCopied] = useState(false);
  const { wasSent } = useSentMail();
  const sent = Boolean(wasSent(d));
  return (
    <div className="overflow-hidden rounded-2xl bg-surface">
      <div className="space-y-1 border-b border-sep px-3.5 py-3">
        <p className="t-caption"><span className="font-semibold text-label">To:</span> {d.to.name} &lt;{d.to.email}&gt;</p>
        <p className="t-caption"><span className="font-semibold text-label">Subject:</span> {d.subject}</p>
      </div>
      <pre className="max-h-[220px] overflow-y-auto whitespace-pre-wrap px-3.5 py-3 font-sans text-[0.88rem] leading-[1.5] text-label">{d.body}</pre>
      {questions.length > 0 && !sent && <div className="border-t border-sep px-3.5 py-3"><p className="font-semibold text-sm">Before sending</p>{questions.map(q => <p key={q.id} className="t-caption mt-1">{q.label}{q.optional ? " (optional)" : ""}</p>)}</div>}
      <div className="flex flex-wrap items-center gap-2 border-t border-sep bg-orange-soft px-3.5 py-2">
        <span className="text-[0.78rem] font-semibold text-orange">{sent ? "Sent in the demo, not delivered anywhere" : "Not sent yet. Review it, then press Send."}</span>
      </div>
      <div className="flex flex-wrap gap-2 p-3">
        <SendEmailButton mail={d} blocked={blocked} />
        {!blocked && conversationId ? <button type="button" className="press btn btn-sm btn-plain" onClick={() => { const task = createMailTask(conversationId, card.need, d); onNavigate(); router.push("/mail?task=" + task.id); }}><Pencil size={14} /> Review email</button> : <Link href={`/mail?dept=${d.to.id}&need=${encodeURIComponent(card.need)}`} onClick={onNavigate} className="press btn btn-sm btn-plain"><Pencil size={14} /> {blocked ? "Answer questions and review" : "Edit"}</Link>}
        <button
          disabled={blocked}
          onClick={async () => {
            try { await navigator.clipboard.writeText(`Subject: ${d.subject}\n\n${d.body}`); setCopied(true); setTimeout(() => setCopied(false), 1600); showToast("Draft copied"); } catch { showToast("Couldn't copy. Select the text instead."); }
          }}
          className="press btn btn-sm btn-plain"
        >{copied ? <Check size={14} /> : <Copy size={14} />} {copied ? "Copied" : "Copy"}</button>
        {!blocked && <a href={mailtoHref(d)} className="press btn btn-sm btn-plain"><ExternalLink size={14} /> Open in mail app</a>}
      </div>
      <p className="t-caption border-t border-sep px-3.5 py-2.5">{SEND_NOTE}</p>
    </div>
  );
}

function FinanceWorkspaceLink({ conversationId, onNavigate }: { conversationId?: string; onNavigate: () => void }) {
  const router = useRouter();
  if (!conversationId) return <Link href="/hub?section=finance" onClick={onNavigate} className="press btn btn-sm btn-tint">Finance</Link>;
  return <button type="button" onClick={() => { const t = createWorkspaceTask(conversationId, { kind: "finance" }); onNavigate(); router.push("/workspace?task=" + t.id); }} className="press btn btn-sm btn-tint">Finance</button>;
}

function WorkspaceAction({ input, conversationId, onNavigate, href, className, children }: { input: WorkspaceInput; conversationId?: string; onNavigate: () => void; href: string; className: string; children: React.ReactNode }) {
  const router = useRouter();
  if (!conversationId || (input.kind === "map" && !validDestination(input.destination))) return <Link href={href} onClick={onNavigate} className={className}>{children}</Link>;
  return <button type="button" onClick={() => { const task = createWorkspaceTask(conversationId, input); onNavigate(); router.push("/workspace?task=" + task.id); }} className={className}>{children}</button>;
}
