"use client";

import { ChevronDown, ExternalLink } from "lucide-react";
import Link from "next/link";
import { CORE_PLAN, COURSES } from "@/lib/data/academics";
import { DEFAULT_TARGET, GE_BY_CODE, STUDENT_STREAM } from "@/lib/electives/catalogue";
import { ALLOWED_STREAMS } from "@/lib/electives/types";
import { Item, PageHeader, Pill, Ring, Stagger, toneClass } from "@/components/ui/kit";
import { useApp } from "@/lib/state";

export function CoursesView() {
  const { openAgent, electives } = useApp();
  const credits = COURSES.reduce((a, c) => a + c.credits, 0);
  return (
    <div>
      <PageHeader eyebrow="BSc Computer Science, Year 1" title="Courses" sub="Tap a course for details."
        action={<a href="https://ac.xmu.edu.my/" target="_blank" rel="noreferrer" className="press btn btn-plain">Official handbook <ExternalLink size={15} /></a>} />

      <Stagger className="space-y-8">
        <Item>
          <div className="mb-3 flex flex-wrap items-end justify-between gap-2 px-1">
            <h2 className="t-headline">This semester</h2>
            <p className="t-caption">{COURSES.length} courses, {credits} credits</p>
          </div>
          <div className="grid min-w-0 grid-cols-1 items-start gap-3 sm:grid-cols-2">
            {COURSES.map((c) => (
              <details key={c.id} className="card group min-w-0">
                <summary className="press-row block cursor-pointer list-none rounded-[inherit] p-3 sm:p-5 [&::-webkit-details-marker]:hidden">
                  <span className="flex items-center justify-between gap-2">
                    <span className={`inline-flex items-center gap-2 text-[0.8rem] font-bold tracking-wide ${toneClass[c.tone].fg}`}><span className={`h-2 w-2 rounded-full ${toneClass[c.tone].dot}`} />{c.code}</span>
                    <ChevronDown size={18} className="shrink-0 text-label-2 transition-transform group-open:rotate-180" aria-hidden />
                  </span>
                  <h3 className="t-headline mt-2">{c.title}</h3>
                  <span className="t-caption mt-1 block">{c.lecturer}</span>
                </summary>
                <div className="mx-3 border-t border-sep py-3 sm:mx-5">
                  <p className="t-sub">{c.blurb}</p>
                  <p className="t-caption mt-2">{c.assessment}</p>
                  <Pill tone={c.kind === "Core" ? "blue" : "teal"} className="mt-2">{c.kind}, {c.credits} cr</Pill>
                </div>
              </details>
            ))}
          </div>
        </Item>

        <Item>
          <h2 className="t-headline mb-3 px-1">Core outlook</h2>
          <ol className="card divide-y divide-sep">
            {CORE_PLAN.map((p) => (
              <li key={p.sem} className="flex flex-col gap-3 p-5 sm:flex-row sm:gap-8">
                <div className="min-w-0 sm:w-40 sm:shrink-0">
                  <p className="font-semibold tracking-[-0.01em]">{p.sem}</p>
                  <Pill tone={p.status === "current" ? "green" : p.status === "next" ? "blue" : "purple"} className="mt-1">{p.status === "current" ? "In progress" : p.status === "next" ? "Next" : "Later"}</Pill>
                </div>
                <ul className="grid min-w-0 flex-1 grid-cols-1 gap-x-6 gap-y-1.5 text-[0.93rem] sm:grid-cols-2">{p.items.map((i) => <li key={i} className="break-words text-label-2">{i}</li>)}</ul>
              </li>
            ))}
          </ol>
          <p className="t-caption mt-2 px-1">Course lists are illustrative. Always confirm against the official programme handbook.</p>
        </Item>

        <Item>
          <div className="mb-3 flex flex-wrap items-end justify-between gap-2 px-1">
            <h2 className="t-headline">General electives</h2>
            <button onClick={() => openAgent("Which general electives fit my timetable next semester?")} className="press text-[0.85rem] font-semibold text-accent">Ask Compass</button>
          </div>
          <article className="card flex min-w-0 flex-wrap items-center gap-5 p-3 sm:p-5">
            <Ring value={electives ? Math.min(1, electives.codes.reduce((n, c) => n + (GE_BY_CODE[c]?.credits ?? 0), 0) / electives.target) : 0} size={60} stroke={7} tone="var(--accent)">
              <span className="tnum text-[0.8rem] font-bold">{electives ? electives.codes.reduce((n, c) => n + (GE_BY_CODE[c]?.credits ?? 0), 0) : 0}/{electives?.target ?? DEFAULT_TARGET}</span>
            </Ring>
            <div className="min-w-0 flex-1">
              <h3 className="font-semibold tracking-[-0.01em]">Semester 2: {electives?.target ?? DEFAULT_TARGET} GE credits needed</h3>
              <p className="t-caption mt-0.5">You are in the {STUDENT_STREAM} stream, so you may take {ALLOWED_STREAMS[STUDENT_STREAM].join(" and ")} electives. GEN1201 Malaysian Studies is already in this semester&rsquo;s timetable.</p>
              <p className="t-caption mt-1.5">{electives ? <>Saved shortlist: <span className="font-semibold text-label">{electives.codes.join(", ")}</span>. Not registered.</> : "No shortlist yet."}</p>
            </div>
            <Link href="/hub?section=electives" className="press btn btn-primary">Open GE planner</Link>
          </article>
        </Item>
      </Stagger>
    </div>
  );
}
