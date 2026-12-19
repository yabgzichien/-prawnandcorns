"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { AlertTriangle, Check } from "lucide-react";
import { dateLabel } from "@/lib/events/checks";
import { hourRange, isPast, itemsOnDate, layoutDay, monthWeeks, overlappingScheduledIds, scheduledAt, stripItems, timeText, type TimelineItem } from "@/lib/calendar/timeline";
import { DEMO_NOW, timeOf } from "@/lib/time";
import { toneClass } from "@/components/ui/kit";
import type { Tone } from "@/lib/data/academics";


const TONE_VAR: Record<Tone, string> = { blue: "var(--calendar-blue)", orange: "var(--orange)", purple: "var(--purple)", green: "var(--green)", teal: "var(--teal)", red: "var(--red)" };
const todoTone = { bg: "bg-[var(--calendar-blue-soft)]", fg: "text-[var(--calendar-blue)]", dot: "bg-[var(--calendar-blue)]" };
const calendarTone = (item: TimelineItem): Tone => {
  if (item.kind === "class") return "orange";
  if (item.kind === "event" || item.edit?.kind === "event") return "green";
  if (item.kind === "todo") return "blue";
  return "purple";
};
const calendarClasses = (item: TimelineItem) => item.kind === "todo" ? todoTone : toneClass[calendarTone(item)];
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const dayName = (date: string) => dateLabel(date).split(" ")[0];
const dayNumber = (date: string) => Number(date.slice(8, 10));
const minutesOf = (d: Date) => Number(timeOf(d).slice(0, 2)) * 60 + Number(timeOf(d).slice(3, 5));


const sayItem = (i: TimelineItem) => `${i.label}: ${i.title}, ${timeText(i)}${i.done ? ", completed" : i.stateLabel ? `, ${i.stateLabel}` : ""}${i.saved ? ", saved in this browser" : ""}`;

export type EntryRef = NonNullable<TimelineItem["edit"]>;
/** What the calendar can do besides show things: open the editor, start a new entry, tick a to-do. */
export type CalendarActions = {
  onEdit: (ref: EntryRef) => void;
  onCreate: (date: string, start: string) => void;
  onToggleTodo: (id: string, done: boolean) => void;
  /** Show the detail popup for an item. */
  onOpen: (item: TimelineItem) => void;
};

/** What the student wrote opens the editor. Everything else opens a detail popup, which offers the page that owns it. */
export function ItemTarget({ item, actions, className, style, children, overlaps = false }: { item: TimelineItem; actions: CalendarActions; className: string; style?: CSSProperties; children: ReactNode; overlaps?: boolean }) {
  const say = `${sayItem(item)}${overlaps ? item.kind === "todo" ? ", due during a scheduled item" : ", overlaps another scheduled item" : ""}`;
  if (item.edit) {
    const ref = item.edit;
    return <button type="button" onClick={() => actions.onEdit(ref)} aria-label={`${say}. Edit`} title={say} className={`${className} w-full text-left`} style={style}>{children}</button>;
  }
  return <button type="button" onClick={() => actions.onOpen(item)} aria-haspopup="dialog" aria-label={say} title={say} className={`${className} w-full text-left`} style={style}>{children}</button>;
}

/** The round tick. Responds on press, and says its state in words. */
export function CheckButton({ checked, label, onToggle, size = 18, compact = false }: { checked: boolean; label: string; onToggle: () => void; size?: number; compact?: boolean }) {
  return (
    <button type="button" role="checkbox" aria-checked={checked} aria-label={label} onClick={onToggle} className={`press relative grid shrink-0 place-items-center ${compact ? "size-6 max-w-[50%]" : "size-9"}`}>
      <span className="grid place-items-center rounded-full border-2 transition-[background-color,border-color] duration-150" style={{ width: size, height: size, borderColor: checked ? "var(--green)" : "var(--label-3)", background: checked ? "var(--green)" : "transparent" }}>
        {checked && <Check size={size - 6} color="#fff" strokeWidth={3.5} />}
      </span>
    </button>
  );
}

function TodoCheck({ item, actions, compact = false }: { item: TimelineItem; actions: CalendarActions; compact?: boolean }) {
  const ref = item.edit;
  if (!ref) return null;
  return <CheckButton checked={!!item.done} label={`Done: ${item.title}`} onToggle={() => actions.onToggleTodo(ref.id, !item.done)} size={14} compact={compact} />;
}

function DayHead({ date, today, narrow }: { date: string; today: string; narrow: boolean }) {
  const isToday = date === today;
  return (
    <p className="pb-1.5 text-center" aria-label={`${dateLabel(date)}${isToday ? ", today" : ""}`}>
      <span className="t-eyebrow block">{narrow ? dayName(date) : dayName(date).toUpperCase()}</span>
      <span className={`tnum mx-auto mt-0.5 grid h-7 w-7 place-items-center rounded-full text-[0.9rem] font-semibold ${isToday ? "text-white" : "text-label"}`} style={isToday ? { background: "var(--accent)" } : undefined}>{dayNumber(date)}</span>
    </p>
  );
}

/** A day column of hours. Blocks are links to the page that owns the item. */
export function WeekGrid({ items, days, today, narrow, actions }: { items: readonly TimelineItem[]; days: string[]; today: string; narrow: boolean; actions: CalendarActions }) {
  const detailHour = narrow ? 34 : 28;
  const grid = useRef<HTMLDivElement>(null);
  const [hourHeights, setHourHeights] = useState<number[]>([]);
  useEffect(() => {
    const labels = grid.current?.querySelectorAll<HTMLElement>("[data-duration]");
    if (!labels) return;
    const measure = () => {
      const needed = Array<number>(24).fill(22);
      for (const label of labels) {
        const style = getComputedStyle(label.parentElement!);
        const padding = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
        const height = label.offsetHeight + padding + 2;
        const duration = Number(label.dataset.duration);
        const start = Number(label.dataset.start);
        const scale = Math.ceil(height * 60 / duration);
        for (let hour = Math.floor(start / 60); hour < needed.length && hour < (start + duration) / 60; hour++) {
          needed[hour] = Math.max(needed[hour], scale);
        }
      }
      setHourHeights(needed);
    };
    const observer = new ResizeObserver(measure);
    labels.forEach(label => observer.observe(label));
    measure();
    return () => observer.disconnect();
  }, [narrow, days, items]);
  const perDay = days.map((d) => itemsOnDate(items, d));
  const overlapping = overlappingScheduledIds(perDay.flat());
  const laid = perDay.map((list) => layoutDay(list));
  const blocks = laid.flat();
  const { from, to } = hourRange(blocks);
  const hours = Array.from({ length: to - from }, (_, i) => from + i);
  const offsets = [0];
  for (const hour of hours) offsets.push(offsets[offsets.length - 1] + (hourHeights[hour] ?? 22));
  const position = (minute: number) => {
    const hour = Math.min(Math.floor(minute / 60), to - 1);
    return offsets[hour - from] + (minute - hour * 60) / 60 * (hourHeights[hour] ?? 22);
  };
  // Leave room for a point item placed just before midnight to show its full label.
  const gridEnd = Math.max(to * 60, ...blocks.map((block) => block.endMin));
  const cols = `${narrow ? 34 : 46}px repeat(${days.length}, minmax(0,1fr))`;
  const nowMin = minutesOf(DEMO_NOW);
  const hasStrip = perDay.some((list) => stripItems(list).length > 0);

  return (
    <div ref={grid} role="group" aria-label={`Week grid, ${dateLabel(days[0])} to ${dateLabel(days[days.length - 1])}`}>
      <div className="grid" style={{ gridTemplateColumns: cols }}>
        <div />
        {days.map((d) => <DayHead key={d} date={d} today={today} narrow={narrow} />)}
      </div>

      {hasStrip && (
        <div className="grid border-t border-sep/50" style={{ gridTemplateColumns: cols }}>
          <p className="t-caption pr-1.5 pt-1.5 text-right text-[0.62rem] leading-tight sm:text-[0.7rem]">All day</p>
          {days.map((d, i) => (
            <ul key={d} aria-label={`${dateLabel(d)}, all day and due`} className="min-w-0 space-y-0.5 border-l border-sep/50 p-0.5">
              {stripItems(perDay[i]).map((item) => {
                const toneKey = calendarTone(item);
                const t = calendarClasses(item);
                const prefix = item.kind === "deadline" ? `Due ${item.start.slice(11, 16)} ` : "";
                const text = <span className={`[overflow-wrap:anywhere] ${item.done ? "line-through" : ""}`}>{prefix}{item.title}</span>;
                const box = `press block rounded-md px-1 py-0.5 text-[0.66rem] font-semibold leading-tight sm:text-[0.72rem] ${t.bg} ${t.fg}`;
                const edge = { borderLeft: `3px solid ${TONE_VAR[toneKey]}` };
                return (
                  <li key={item.id} style={{ opacity: item.done ? 0.55 : 1 }}>
                    {item.kind === "todo" ? (
                      <div className={`flex items-start rounded-md ${t.bg} ${t.fg}`} style={edge}>
                        <TodoCheck item={item} actions={actions} />
                        <ItemTarget item={item} actions={actions} className="press block min-w-0 flex-1 py-1 pr-1 text-[0.66rem] font-semibold leading-tight sm:text-[0.72rem]">{text}</ItemTarget>
                      </div>
                    ) : (
                      <ItemTarget item={item} actions={actions} className={box} style={edge}>{text}</ItemTarget>
                    )}
                  </li>
                );
              })}
            </ul>
          ))}
        </div>
      )}

      <div className="relative grid border-t border-sep/50" style={{ gridTemplateColumns: cols, height: position(gridEnd) }}>
        <div className="relative" aria-hidden>
          {hours.map((h, i) => i > 0 && <span key={h} className="tnum t-caption absolute right-1.5 -translate-y-1/2 text-[0.62rem] sm:text-[0.72rem]" style={{ top: offsets[i] }}>{String(h).padStart(2, "0")}:00</span>)}
        </div>
        {days.map((d, di) => (
          <ul
            key={d}
            aria-label={`${dateLabel(d)}, timetable`}
            className="relative cursor-cell border-l border-sep/50"
            style={d === today ? { background: "color-mix(in srgb, var(--accent) 5%, transparent)" } : undefined}
            onClick={(e) => {
              if ((e.target as HTMLElement).closest("a, button")) return;
              const y = e.clientY - e.currentTarget.getBoundingClientRect().top;
              const nextHour = offsets.slice(1).findIndex(bottom => y < bottom);
              const index = nextHour === -1 ? hours.length - 1 : nextHour;
              const minutes = hours[index] * 60 + (y >= (offsets[index] + offsets[index + 1]) / 2 ? 30 : 0);
              actions.onCreate(d, `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`);
            }}
          >
            {hours.map((h, i) => i > 0 && <li aria-hidden key={h} className="absolute inset-x-0 border-t border-sep/50" style={{ top: offsets[i] }} />)}
            {d === today && nowMin >= from * 60 && nowMin <= to * 60 && (
              <li aria-label={`Now, ${timeOf(DEMO_NOW)}`} className="pointer-events-none absolute inset-x-0 z-20 flex items-center" style={{ top: position(nowMin) }}>
                <span aria-hidden className="-ml-1 h-2 w-2 shrink-0 rounded-full" style={{ background: "var(--red)" }} />
                <span aria-hidden className="h-px flex-1" style={{ background: "var(--red)" }} />
              </li>
            )}
            {laid[di].map((b) => {
              const toneKey = calendarTone(b.item);
              const t = calendarClasses(b.item);
              const top = position(b.startMin);
              const height = Math.max(position(b.endMin) - top, 22);
              const w = 100 / b.lanes;
              const cancelled = b.item.state === "cancelled";
              const dueDuring = b.item.kind === "todo" && !b.item.done && scheduledAt(items, b.item.date, b.item.start.slice(11, 16)).length > 0;
              const duration = Math.max(1, b.endMin - b.startMin);
              const tall = duration * detailHour / 60 >= 44;
              const box = `${narrow ? "px-1 py-0.5 text-[0.66rem]" : "px-1.5 py-1 text-[0.72rem]"} leading-tight`;
              const edge = { borderLeft: `3px solid ${TONE_VAR[toneKey]}` };
              return (
                <li key={b.item.id} className="absolute" style={{ top: top + 1, height: height - 2, left: `calc(${b.lane * w}% + 1px)`, width: `calc(${w}% - 2px)`, opacity: b.item.done || isPast(b.item, DEMO_NOW) ? 0.55 : 1 }}>
                  {b.item.kind === "todo" ? (
                    <div className={`flex h-full items-start overflow-hidden rounded-lg ${t.bg} ${t.fg}`} style={{ ...edge, boxShadow: dueDuring ? "inset 0 0 0 2px var(--orange)" : undefined }}>
                      <TodoCheck item={b.item} actions={actions} compact />
                      <ItemTarget item={b.item} actions={actions} overlaps={dueDuring} className={`press block h-full min-w-0 flex-1 ${box}`}>
                        <span className="block min-h-6 [overflow-wrap:anywhere]" data-duration={duration} data-start={b.startMin}>
                          <span className="flex items-start gap-0.5">
                            <span className={`min-w-0 line-clamp-2 font-bold ${b.item.done ? "line-through" : ""}`}>{b.item.title}</span>
                            {dueDuring && <AlertTriangle size={13} className="shrink-0 text-orange" aria-hidden />}
                          </span>
                        </span>
                      </ItemTarget>
                    </div>
                  ) : (
                    <ItemTarget item={b.item} actions={actions} overlaps={overlapping.has(b.item.id)} className={`press relative block h-full overflow-hidden rounded-lg ${box} ${t.bg} ${t.fg}`} style={{ ...edge, outline: cancelled ? "2px solid var(--red)" : undefined, outlineOffset: -2, boxShadow: overlapping.has(b.item.id) ? "inset 0 0 0 2px var(--orange)" : undefined }}>
                      <span className="block [overflow-wrap:anywhere]" data-duration={duration} data-start={b.startMin}>
                        {overlapping.has(b.item.id) && <span className="absolute right-1 top-1 rounded-sm bg-surface px-0.5 text-orange" aria-hidden="true"><AlertTriangle size={13} /></span>}
                        <span className={`block break-words font-bold ${cancelled ? "line-through" : ""}`}>{b.item.title}</span>
                        {b.item.stateLabel && tall && <span className="block font-bold" style={{ color: b.item.state === "cancelled" ? "var(--red)" : undefined }}>{b.item.stateLabel}</span>}
                        {tall && <span className="block opacity-80 [overflow-wrap:anywhere]">{b.item.detail}</span>}
                      </span>
                    </ItemTarget>
                  )}
                </li>
              );
            })}
          </ul>
        ))}
      </div>
    </div>
  );
}

/** A Monday first month. Choosing a day opens its week. */
export function MonthGrid({ items, anchor, today, narrow, onOpenDay }: { items: readonly TimelineItem[]; anchor: string; today: string; narrow: boolean; onOpenDay: (date: string) => void }) {
  const weeks = monthWeeks(anchor);
  const month = anchor.slice(0, 7);
  const MAX = narrow ? 4 : 3;
  return (
    <div role="group" aria-label="Month grid">
      <div className="grid grid-cols-7">
        {WEEKDAYS.map((n) => <p key={n} className="t-eyebrow pb-1.5 text-center">{narrow ? n.slice(0, 1) : n}</p>)}
      </div>
      <div className="overflow-hidden rounded-xl border border-sep/50">
        {weeks.map((week, wi) => (
          <div key={week[0]} className={`grid grid-cols-7 ${wi > 0 ? "border-t border-sep/50" : ""}`}>
            {week.map((d, di) => {
              const list = itemsOnDate(items, d);
              const inMonth = d.startsWith(month);
              const isToday = d === today;
              const todos = list.filter((i) => i.kind === "todo");
              const shown = list.filter((item, index) => index < MAX || item.kind === "todo");
              const dots = narrow ? shown.filter((i) => i.kind !== "todo") : [];
              const cards = narrow ? todos : shown;
              const more = list.length - shown.length;
              const summary = list.length === 0 ? "nothing scheduled" : `${list.length} ${list.length === 1 ? "item" : "items"}`;
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => onOpenDay(d)}
                  aria-label={`${dateLabel(d)}, ${summary}. ${todos.map((i) => `${sayItem(i)}. `).join("")}Open this week`}
                  className={`press-row flex min-h-[44px] min-w-0 flex-col items-stretch gap-0.5 p-1 text-left sm:min-h-[58px] ${di > 0 ? "border-l border-sep/50" : ""}`}
                  style={{ opacity: inMonth ? 1 : 0.45 }}
                >
                  <span className={`tnum grid h-6 w-6 place-items-center self-center rounded-full text-[0.8rem] font-semibold sm:self-start ${isToday ? "text-white" : "text-label"}`} style={isToday ? { background: "var(--accent)" } : undefined}>{dayNumber(d)}</span>
                  {narrow && (
                    <span className="flex flex-wrap justify-center gap-0.5" aria-hidden>
                      {dots.map((i) => <span key={i.id} className={`h-1.5 w-1.5 rounded-full ${i.state === "cancelled" ? "bg-red" : calendarClasses(i).dot}`} />)}
                      {more > 0 && <span className="text-[0.6rem] font-bold leading-none text-label-2">+{more}</span>}
                    </span>
                  )}
                  {(cards.length > 0 || (!narrow && more > 0)) && (
                    <span className="min-w-0 space-y-0.5" aria-hidden>
                      {cards.map((i) => {
                        const t = calendarClasses(i);
                        return (
                          <span key={i.id} className={`block rounded px-0.5 text-[0.68rem] font-semibold leading-[1.35] [overflow-wrap:anywhere] sm:px-1 ${t.bg} ${t.fg}`}>
                            {i.kind === "todo" && !i.allDay && <span className="tnum mr-0.5 inline-block">{timeText(i)}</span>}
                            <span className={i.state === "cancelled" || i.done ? "line-through" : ""}>{i.title}</span>
                          </span>
                        );
                      })}
                      {!narrow && more > 0 && <span className="block px-1 text-[0.68rem] font-semibold text-label-2">+{more} more</span>}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
