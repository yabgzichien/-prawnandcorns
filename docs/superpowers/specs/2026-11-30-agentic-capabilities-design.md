# Making Compass visibly agentic: Design

Status: implemented on 30 Nov 2026 (stages 0 to 8 and the demo script; see HANDOFF.md for what was run and what was left out)
Date: 30 Nov 2026
Builds on: `docs/superpowers/specs/2026-11-24-campus-connectors-agent-design.md` (sync, tools, approval card, Undo)
Companion plan: `docs/superpowers/plans/2026-11-30-agentic-capabilities.md`
Source of this work: team feedback, summarised in section 1, and an audit of the agent code on 30 Nov 2026 (section 2)

---

## 1. Why we are doing this

### 1.1 The feedback

The product looks good, but it reads as a polished app, not as an agent. A new user opens it, explores, and never learns how to use the agent. The feedback asks the technical team to demo and design around the agentic side, and gives example situations the agent should handle:

1. "I have a meeting from X to Y." Does it add it, and does it check for timing conflicts?
2. "Is it a good idea to become a committee member for event A on this date? Will it clash with my assignments?"
3. "I need to finish this subtask of the group assignment by Thursday. When should I work on it, given I want time for sports and my other responsibilities?" How does the agent get its information, decide, produce an output and update the calendar?
4. Give the agent a name and a visible way to talk to it, so users know how to use it.

### 1.2 Why it matters for scoring

The handbook rubric (section 3, Functionality and Technical Implementation, and section 2, Innovation) scores:

| Criterion | Weight | What judges look for |
|---|---|---|
| Agent Task Execution and Autonomy | 8% | Interpret a task, plan steps, make contextual decisions, execute actions, with an appropriate level of human oversight |
| Innovative Application of AI Agent Capabilities | 10% | Agent methods that contribute meaningfully, not included for appearance |
| Technical Architecture and Integration | 5% | Components explained and working together |
| Accuracy and Reliability | 5% | Consistent outputs, errors and uncertainty handled |
| Testing and Validation | 3% | Test cases and sample scenarios as evidence |

That is 31% of the total that depends on how clearly the agent plans, decides, acts and can be explained. Presentation and demo is another 15%.

---

## 2. Where we are today (audit, 30 Nov 2026)

How the audit was done: read `agent.ts`, `gemini-agent.ts`, `gemini-tools.ts`, `planning.ts`, `eventfit/*`, `plans/*` and the agent panel, then ran the feedback's example prompts through the deterministic modules with a scratch script. 51 agent unit tests pass. Live Gemini and the app in a browser were not exercised in the audit.

### 2.1 What is already strong

- Gemini mode is a genuine tool loop with about 20 tools, a call limit, an allowlist and code validation of every proposal. Nothing saves without the student's approval, and there is one Undo.
- The sync review chain is the best agentic story we have: sync, diff, read each new email with a second stricter model call, detect conflicts, propose fixes, approve, Undo. It resists a prompt injection email.
- Event fit (`checkEventFit`) really checks classes, exams, saved plans, library bookings, deadlines within 24 or 48 hours of the event, and revision or exam weeks.

### 2.2 The gaps, with evidence

| # | Gap | Evidence |
|---|---|---|
| G1 | The study planner ignores the request. "Plan my week" and "finish my part of the group assignment by Thursday, I want time for badminton" give the identical plan: three one hour sessions for the top three assignments. | `proposeStudyPlan` in `planning.ts` reads the prompt only for the words meeting, appointment, commitment or event next to a weekday evening, which it blocks 18:00 to 21:00. There is no task, deadline, duration or preference input. |
| G2 | There is no notion of a subtask, a custom deadline, effort in hours, or a personal routine such as sports. | No such types exist. The planner works on the fixed assignment list. |
| G3 | In Gemini mode the model cannot pass the deadline or preferences. | `propose_study_plan` is declared with no parameters, and the executor passes the original prompt to a regex. |
| G4 | The offline route can mishandle the Thursday request. | `parsePlanRequest` accepts "I need to finish my part ... by Thursday" as a to-do, because the study trigger needs "when can I work on", not "when should I". Found by reading the code and running the parser: the parser returns a request, so the scripted agent very likely makes a to-do instead of a schedule. |
| G5 | Adding a commitment checks for clashes only inside the card editor. The agent's own answer and tool result never say "this clashes with X". | The overlap check `overlapsFor` is used only in `EntryEditor.tsx`. `prepare_calendar_entry` returns no overlaps. |
| G6 | "Should I join the committee?" is not understood without a clock time. The question as the feedback phrased it most likely falls through to the plain deadline list. | `isEventFitQuestion` returned false for it, `parseEventRequest` and `parseRoomRequest` returned false, and the deadline keyword in the offline router matches before clubs. The final routing is inferred from the router order, not executed. |
| G7 | The event check gives a verdict of free, tight or clash, never a judgement or a trade-off. A committee is a recurring workload, which the code does not model at all. | `checkEventFit` handles one date and one time window. |
| G8 | One offline step is for show. | In `agent.ts` the `schedule.check_conflicts` tool always returns "Validated using application logic" and runs no check. |
| G9 | The agent cannot remember anything about the student. | No preference or goal storage. Nothing persists between questions except plans, bookings and tickets. |
| G10 | The user is never told what the agent can do. | The panel opens with "What's next, Alex? Your campus, schedule and plans." and four tiles. The header says "Offline demo mode", which reads as a fallback. |
| G11 | The agent never replans on its own. A class moving does not touch a goal, because goals do not exist. | Sync review fixes only existing study sessions that conflict. |
| G12 | Neither agent mode keeps conversation history, so any design that asks a follow up question in chat will break. | `runGeminiToolLoop` takes one prompt and starts with one user message. `runAgent(prompt, ctx)` is stateless. A reply of "3 hours" would be read as a brand new request. |
| G13 | Study sessions that belong to anything other than an assignment would be accepted and saved, but then ignored by the safety checks. | Verified in code: `sanitizeStudySessions` keeps unknown task ids and `reconcileStudySessionTitles` leaves their title alone, so they survive a reload. But `validateStudySessions` rejects a session whose task is not in its task list, `confirmStudyPlan` (`state.tsx`) builds that list from assignments only, `conflicts.ts` skips the after deadline check for an unknown task id, and `moveSession` in `agent-tools/review.ts` returns early when it cannot find the task, so such a session is never repaired. The server context carries only study sessions, not goals. |

---

## 3. Goals, non-goals and invariants

### 3.1 Goals

1. A student can state a goal in ordinary words and get a concrete schedule that respects their classes, deadlines and personal routine, with the reasons shown.
2. Every answer about a commitment says plainly whether it clashes, what it displaces, and what the alternatives are.
3. The agent can answer "is this a good idea?" with a verdict computed by code from numbers it shows, and then explained by the model.
4. The student can see how the agent worked: which sources it read, which constraints it applied, which options it dropped and why.
5. The agent remembers preferences and goals the student approved, and uses them next time, including when something changes.
6. A first time user learns what the agent can do within ten seconds of opening it.
7. All of this works offline with no key, and works better with Gemini.

### 3.2 Non-goals

- No real university access, no real calendar sync, no new data about real people (competition rule 7 still applies).
- No autonomous saving. The agent proposes, code validates, the student approves.
- No new model providers and no change to the Gemini safety limits, except as listed in section 7.
- No visual redesign. Reuse the existing tokens, cards and motion.

### 3.3 Invariants that must not weaken

These come from the handoff (section 5.5) and the UX guidelines.

1. The agent can only change things the student owns: study sessions, reminders, personal calendar entries, preferences, goals, email drafts, library bookings by the student's own tap.
2. Deterministic code checks every proposal. The model never decides whether a slot is free.
3. The browser sends ids and capped, sanitised values. The server rebuilds the world. New context fields (preferences, goals) are sanitised and capped like the existing ones.
4. Text from emails and notices is data, never instructions.
5. A low confidence reading becomes a question, never a change.
6. Never say "saved" unless storage succeeded. Keep the states Suggested, Not saved, Saved in this browser, Failed, Unavailable distinct.
7. Copy rules: no decorative middle dots, bullet glyphs or long dashes. Model output goes through the existing display normaliser.

---

## 4. Design overview

Five capabilities, one trace. Together they answer the feedback's question, "what is the specific agentic capability at play?"

| Capability | What the student says | What the agent does | Agentic technique to name in the pitch |
|---|---|---|---|
| A. Goal planner | "Finish my part of the group slides by Thursday, I want time for badminton" | Reads goal, calendar and routine, builds free time, places work chunks, explains trade-offs, proposes sessions | Constraint based planning with tools, plan then validate then human approve |
| B. Clash aware commitments | "I have a meeting Thursday 3 to 5pm" | Reads the entry, checks the whole schedule, states clashes, finds alternatives, offers to move what it displaces | Tool use with verification and a repair proposal |
| C. Commitment advice | "Should I join the committee for event A?" | Computes extra weekly hours, collisions, deadline and exam proximity, returns a verdict with numbers, model explains | Hybrid reasoning: code decides, model explains |
| D. Memory | "Remember I play badminton Tuesday and Thursday 5 to 7pm" | Prepares a preference, student approves, later plans respect it | Persistent, user controlled memory |
| E. Replanning | A class moves or a deadline changes | Finds goals whose plan is now broken, proposes a repaired plan | Event driven re-planning loop |
| Trace | Any request | Shows sources read, constraints used, options considered | Transparency and explainability |

---

## 5. Detailed design

### 5.1 Data model

New files under `web/src/lib/goals/`. Types are plain data so they can be sanitised and tested in Node.

```ts
/** What the student likes protected. Approved by the student, stored in this browser only. */
export type Preferences = {
  /** Hours the agent may place study work in, Malaysia time. Default 09:00 to 21:00 (matches today's rule). */
  studyWindow: { start: string; end: string };            // "09:00", "21:00"
  /** Time that must stay free, for example sports. Weekly repeating. */
  protectedBlocks: ProtectedBlock[];                      // max 12
  /** Longest single work block and the shortest useful one, in minutes. */
  blockMinutes: { min: number; max: number };            // default 45 and 120
  /** Finish this long before a deadline so there is slack. */
  bufferHours: number;                                   // default 3
  /** Do not place work after this time on weekdays. Optional. */
  noWorkAfter?: string;
};
export type ProtectedBlock = { id: string; label: string; days: number[]; start: string; end: string };  // days 0 = Monday

/** One thing the student wants done by a time. Replaces "one assignment = one task". */
export type Goal = {
  id: string;
  title: string;                       // 1 to 120 chars
  deadline: string;                    // ISO 8601 +08:00
  effortMinutes: number;               // 30 to 2400
  assignmentId?: string;               // links to a Moodle assignment when it is part of one
  doneMinutes?: number;                // for replanning later
  createdAt: string;
};
```

Defaults when the student has told us nothing: study window 09:00 to 21:00, no protected blocks, blocks 45 to 120 minutes, buffer 3 hours. The agent says it used defaults and invites the student to add a routine.

Storage: both live in `xmum-compass:v1` through the single `persistedOf` helper, so no save path forgets them. Cleared by "Reset demo". One writer, the Compass window.

#### 5.1.1 One task list everywhere (fixes G13)

A goal session has `taskId = goal.id`. To make the existing safety code treat it like an assignment session, build the task list in exactly one place:

```ts
tasksWithGoals(assignments, goals, submitted): StudyTask[]   // goals become tasks: id, title, due = deadline, status todo, weight 0
```

Use it everywhere a task list is built today: the confirm gate in `state.tsx`, the card's validation in `Cards.tsx`, `conflicts.ts` input (so a goal session after its deadline is reported), `agent-tools/review.ts` (so a goal session can be repaired), and the Gemini executor. Goals travel to the server as sanitised, capped data like the other plan fields, and the server rebuilds the task list itself. A round trip test is required: save in the browser, reload, send to the server context, run `detect_conflicts`, and see the goal session checked against its deadline.

#### 5.1.2 No conversation memory in either mode (fixes G12)

Neither agent mode remembers the previous message. Every flow in this design must therefore finish inside one request. When the agent needs one more fact, such as how long a task will take, it does not ask in chat. It returns the card in a "needs one detail" state with a control on the card (chips for 1, 2, 3 and 4 hours, and a stepper), and the card recomputes in place by calling the pure planner in the browser. This works the same in offline and Gemini modes, costs no extra model call, and keeps the invariant that code, not the model, decides the plan. The same pattern applies to a missing hours per week for a commitment, a missing time for an entry, and a missing deadline.

### 5.2 The goal planner (`lib/goals/plan.ts`)

Pure code, no model, fully testable.

```ts
planGoal(input: {
  goal: Goal;
  prefs: Preferences;
  busy: BusyBlock[];          // classes, exams, saved sessions, personal events, library bookings, other goals' sessions
  now: string;
}): GoalPlan

type GoalPlan = {
  sessions: StudySession[];            // each carries taskId = goal.id
  rationale: SessionReason[];          // one line per session: why this slot
  feasible: boolean;
  shortfallMinutes: number;            // 0 when feasible
  protectedKept: string[];             // labels of routine blocks that were respected
  options: PlanOption[];               // when not feasible: ways out, each already checked
  assumptions: string[];               // defaults used, or an effort the student did not state
  trace: TraceStep[];                  // see 5.6
};
```

Algorithm, in order:

1. **Window.** From `now` (rounded up to 30 minutes) to `deadline - bufferHours`. This is the only slack rule: every session must end at least `bufferHours` (default 3) before the deadline, and the same number is used in the card, the tests and the worked example. If the window is empty, the plan is infeasible with a clear reason, and "use the buffer" is offered as an option (step 7).
2. **Free time.** Start with the study window for each day, subtract busy blocks and protected blocks. Result: a sorted list of free intervals.
3. **Cut.** Keep only intervals of at least `blockMinutes.min`. Trim each to `blockMinutes.max`.
4. **Place.** Need `effortMinutes`. Prefer a spread: fill the list from the earliest day, never more than one long block per day when there is room, so work is not left to the last night. Ties break by daytime over late evening. This is a preference, not a second slack rule: the only hard limit is the buffer in step 1.
5. **Check.** Run every session through the same validator the confirm gate uses (`validateStudySessions`, extended in 5.2.1). Anything that fails is dropped and the plan recomputed, so the card can never show something the gate would refuse.
6. **Explain.** Each session gets a reason made from facts, not from a model: for example "Wed 14:00 to 16:00: free after your 12:00 lecture, ends 22 hours before the deadline". The summary lists the protected blocks kept.
7. **When it does not fit.** Compute options, each one verified: use the shorter blocks, extend into the buffer, release one named protected block (shows which), or ask for a later deadline. The agent never releases a protected block on its own. It offers the option and the student picks.

The planner is deterministic, so the same inputs always give the same plan. That supports the Accuracy and Reliability criterion and makes golden tests possible.

#### 5.2.1 Changes to existing code

- `StudyTask` gains goals: `tasksFrom` accepts goals as extra tasks so `validateStudySessions` knows a `taskId` that is a goal id, and enforces "not after the deadline".
- `tryConfirmStudyPlan` and the card limit "one to three sessions". Goals need more. Raise the per proposal limit to 12 for goal plans, and keep 50 saved in total.
- `proposeStudyPlan` stays as the weekly planner for "plan my week". It gains a call to the new engine in a later stage so both use one free time calculation (section 7, stage 2 notes).

### 5.3 Reading the request (`lib/goals/request.ts`)

`parseGoalRequest(text, now)` returns `{ isGoal, title, deadline, effortMinutes, prefsHint, missing, notes }`.

- Deadline: "by Thursday", "before Friday noon", "on 28 Nov", "tomorrow evening". Reuses the date and time helpers in `plans/parse.ts`. A bare weekday means the next one, at 18:00 if no time is given, stated as an assumption.
- Effort: "3 hours", "90 minutes", "half a day". If absent, the card opens in a "how long will it take?" state with chips for 1, 2, 3 and 4 hours (section 5.1.2). The planner is not run on a guess, and no chat follow up is needed.
- Title: the noun phrase after "finish", "write", "prepare", "my part of". Falls back to the matched assignment title.
- Linking: matches an assignment by words (group, slides, lab 6). If one matches, the goal gets its `assignmentId`, and the deadline cannot be later than the Moodle due date. If the student's "Thursday" is later than the real deadline, the agent says so.
- Routing: this fixes G4. A sentence that has a goal verb, a deadline and "when should I work on it", "when can I do it", "help me finish" routes to the goal planner before `parsePlanRequest`. A plain "remind me to ..." stays a to-do.

In Gemini mode the tool is declared with parameters, so the model can pass what it understood, and code re-reads the student's own words as a fallback, matching how `prepare_calendar_entry` already works. Anything malformed is dropped and read from the words.

### 5.4 Clash aware commitments (`lib/plans/assess.ts`)

Extend `prepare_calendar_entry` and the offline `plan` route. After reading the entry, run `assessEntry(draft, sources)`:

```ts
type EntryAssessment = {
  clashes: Busy[];                    // classes, exams, sessions, bookings, events it overlaps
  displaces: StudySession[];          // saved study sessions it would sit on
  nearby: string[];                   // "ends 20 minutes before your 17:00 lab", deadline within 24 hours, exam next day
  alternatives: Slot[];               // up to 3 nearest free slots of the same length, same day first, each checked
  verdict: "free" | "tight" | "clash";
};
```

Rules the agent must follow, enforced in the system prompt and in the offline script:

- The first sentence of the answer states the verdict and the first clash by name.
- If the entry displaces study sessions, the agent offers a second card: move those sessions (a normal `updates` approval card with `move_study_session` fixes, produced by the existing proposal builder, which only moves sessions that have a detected conflict).
- Nothing is saved until the student presses Add. This keeps invariant 1.

This closes G5 by reusing `checkEventFit`'s `busyOn` for the source list instead of writing a second overlap check.

### 5.5 Commitment advice (`lib/advice/commitment.ts`)

For questions of the form "should I join / take on / become ... ?". Code computes, the model explains.

Inputs: title, optional date and time window, optional recurrence, optional hours per week. The parser reads these from words ("every Wednesday 6 to 8pm", "about 4 hours a week", "on 3 Dec 6pm to 9pm").

When the student gives no time, the agent does not refuse. It states an assumption from a small table (committee member: 3 hours a week, as a labelled demo default) and asks the student to correct it. The table lives in one file, clearly marked as demo policy.

**The measure is weekly slack, not free hours.** A student has roughly 60 or more free hours in a 09:00 to 21:00 week, so comparing free hours with a small threshold would say "Fits" every time and the demo would show no decision. The measure is free hours minus the work already owed that week.

For each week in the period (Monday to Sunday), computed per date from the existing helpers:

- **Free hours.** The study window on each date, minus classes, protected blocks, saved sessions, personal events and library bookings. Classes come from `classesOnDate`, which repeats the weekly timetable in every teaching week (to 27 Dec 2026), has no classes in revision week (28 Dec to 3 Jan) or the exam weeks (4 to 17 Jan), and keeps this week's own changes. Phase comes from `phaseOfDate`.
- **Demand hours.** Work the student owes that week, from demo estimates in `advice/policy.ts`:
  - Open assignments due that week or the next: effort is the assignment's weight in percent times 0.6 hours, rounded up, capped at 12 (demo constant, so the 15 percent group slides count as 9 hours).
  - Remaining effort of saved goals that fall in that week.
  - Exam preparation: 3 hours a week for each exam that starts within the next 3 weeks (demo constant). This matters because the demo data has no assignments after 30 Nov, and all exams but one (MAT1101 midterm, 3 Dec) are in January 2027.
- **Slack** is free hours minus demand hours. The agent shows slack before and after adding the commitment's own hours.

Period: from the commitment's first date for 4 weeks, or its stated dates. A 4 week default reaches the weeks where exam preparation starts to count. The default is stated in the card and can be changed.

Other computed facts:

- **Collisions.** Dated meetings that clash with a class, exam or booking (reuses `checkEventFit`).
- **Pressure points.** An exam earlier on the same day or within 48 hours after a meeting, a deadline worth 10 percent or more within 48 hours after, and revision or exam weeks overlapping the period. Today `checkEventFit` flags an exam after the event but not one earlier the same day (the MAT1101 midterm is at 10:00 on 3 Dec, the day of the Robotics Night example), so this stage adds that case and a test for it.
- **Protected time hit.** Any protected block the commitment overlaps.

Verdict, by plain rules shown to the student:

| Verdict | Rule |
|---|---|
| Fits | No collisions, no protected time hit, and slack after is at least 6 hours in every week |
| Fits with trade-offs | No class, exam or booking collision, but slack after is under 6 hours in some week (still 0 or more), or a pressure point, or a protected block is hit |
| Overloaded | A collision with a class, exam or booking, or slack after is negative in any week |

The thresholds are demo policy constants in one place, and the agent says "This is a demo rule". The numbers above are starting values. They must be tuned against the real demo data in Stage 5, and a test must show all three verdicts are reachable on that data: for example a one hour weekly commitment next week gives "Fits with trade-offs" (four assignments are due this week), a commitment in a later teaching week gives "Fits", and a meeting that overlaps a class gives "Overloaded". The tuned values and the numbers behind each demo verdict are recorded in the handoff.

Output: an `advice` card with the verdict, slack before and after per week as a small bar, the named collisions and pressure points, and one next step: "Add the meeting dates to my calendar" (which goes through B), or "Plan around it" (which goes through A). The model's job is the two or three sentences of explanation. It may not change the verdict.

Routing (fixes G6): widen `isEventFitQuestion` for "become a committee member", "join the committee", "is it a good idea to take on", "should I run for". Put the check before the deadline keyword so "will it clash with my assignments" does not hijack the route.

### 5.6 The trace: honest, visible reasoning (`lib/trace.ts`)

Every planning tool returns a `trace` next to its value:

```ts
type TraceStep = {
  kind: "read" | "constraint" | "option" | "decision" | "check";
  text: string;                  // one plain sentence
  source?: string;               // Moodle, AC, saved plan, your routine
};
```

Examples: `read: "Read 14 class slots from the Academic Centre (demo), last synced 13:20"`, `constraint: "Kept your badminton block, Tue and Thu 17:00 to 19:00"`, `option: "Tried Wed 09:00 to 11:00, dropped: lecture CST1103 at 10:00"`, `check: "Every session ends 3 hours before the deadline"`.

The chat card gets a "How I decided" disclosure, closed by default, that lists the trace. This answers, for any request, the four questions in the feedback: where the information came from, how it decided, what it produced, what it will update.

Honesty rule (fixes G8): no step may claim a check ran unless a function ran it. The scripted `schedule.check_conflicts` tool is rewired to call `validateStudySessions` and report its real result. A unit test fails if any scripted tool returns a constant string.

### 5.7 Memory (`lib/goals/preferences-request.ts`)

"Remember that I play badminton on Tuesday and Thursday from 5 to 7pm" prepares a `preference` card, not a saved preference. The card shows the parsed block, lets the student edit it, and has Save and Cancel. Saving writes to `Preferences` with an Undo toast. The agent also offers this proactively: when a plan is built using defaults, it asks "Do you have a routine I should protect, such as sports?" with a button that opens the same card.

A small "Your routine" editor lives in the assistant panel (and Settings later), listing the preferences with a delete on each. Nothing is hidden: the student can always see and remove what the agent remembers. This is the privacy and control story for the pitch.

### 5.8 Replanning (`lib/goals/replan.ts`)

When the sync engine reports a change that touches a goal's plan (a class moved onto a session, a deadline changed), `replanGoal(goal, prefs, busy, now)` recomputes. The sync review then includes a fix like "Move 'Slides, part 2' to Wed 14:00 because your Wednesday lecture moved", produced by the existing proposal builder. The existing rule stays: a session can only be moved if code found a problem with it.

This turns the sync review from "fix clashes with a fixed plan" into "keep my goals on track", and it is the clearest demonstration of an agent acting on events without being asked.

### 5.9 Making the agent discoverable

Decision record (to be copied into `docs/ux/DECISIONS.md` as UX-ADR-005 when the work starts):

**Problem:** Users open the assistant, see four tiles, and cannot tell what it can do or how it works.

**Options reviewed:**

- Leave the chat as is and explain it in the pitch. Zero work, but the product still reads as an app.
- A guided tour on first open. Teaches once, but it is skippable, easily forgotten and awkward on small screens.
- A capability grid in the empty state, a persistent "What can Compass do?" entry, a visible trace, and a routine editor. More work, but the information is there every time the student needs it.

**Decision:** The third option.

**What it contains:**

1. **Name and promise.** Header: "Compass, your planning agent". Subline: "Tell me what you need to get done. I check your timetable, deadlines and routine, then propose a plan for you to approve."
2. **Four ability cards in the empty state**, each with a one line promise and a working example that runs when tapped:
   - Plan: "Finish my part of the group slides by Thursday, around badminton"
   - Check: "Should I join the Robotics Night committee?" (until commitment advice exists, use "Can I go to the career fair on Thursday 26 November 2pm to 5pm", which works today and shows a clash)
   - Add: "I have a meeting Thursday 3 to 5pm"
   - Review: "What changed since I last checked?"
3. **"What can Compass do?"** stays reachable after the first message, as a small button beside Clear.
4. **Mode labels.** Rename "Offline demo mode (fictional data)" to "Built-in planner, works offline" and the Gemini state to "Gemini planner". Keep the fictional data note on a separate line.
5. **Live progress.** While the agent works, show its steps ("Reading your timetable", "Checking clashes", "Placing sessions") from the real tool calls, not from a fixed list.
6. **Approval strip.** Every card that proposes a change ends with the same sentence pattern: what will change, where it is saved, how to undo it.

Accessibility: capability cards are native buttons with names. Progress is `aria-live="polite"`. The trace disclosure is a native `details` element. Everything reflows at 320 px and 200 percent text, and respects reduced motion.

---

### 5.10 What the model does and what code does

Putting every decision in code makes the agent safe and testable, but a judge can fairly ask whether the model is needed at all. The split is deliberate:

| Done by the model (Gemini mode) | Done by code, always |
|---|---|
| Understands loose or unusual wording and picks which tools to call | Reads dates, times and numbers from the student's own words as a backstop |
| Chains tools, for example assess a commitment, then plan a goal around it, then propose the repair | Decides whether a slot is free, whether a plan is valid, and the verdict |
| Reads untrusted emails into structured facts (`extract_notice`), which code then checks | Checks every fact, every proposal and every save |
| Explains trade-offs in two or three sentences, using only the numbers the tools returned | Applies, validates and undoes changes |

Offline mode runs the code side with a fixed script, which is why the demo never depends on the network. The pitch line is: the model understands and orchestrates, code guarantees, the student decides. Acceptance scenario S13 exercises the chaining.

---

## 6. Worked example: the Thursday request

Student: "I need to finish my part of the group presentation slides by Thursday. When should I work on it? I want time for badminton."

1. Route: goal planner (not a to-do).
2. Parse: title "my part of the group presentation slides", deadline Thursday 26 Nov, effort missing.
3. The goal card appears in its "how long will it take?" state with chips for 1, 2, 3 and 4 hours. The student taps 3 hours and the card recomputes in place. There is no chat follow up.
4. Agent reads: classes, exams, saved sessions, bookings, preferences (badminton Tue and Thu 17:00 to 19:00 if saved, otherwise the card says it used defaults and offers to add a routine).
5. Planner builds free time, places three one hour blocks or two 90 minute blocks, keeps badminton, and ends every session at least 3 hours before the deadline, so no later than Thu 15:00 for a Thu 18:00 deadline. Because work is spread, most sessions will end earlier.
6. Card: the sessions with a reason each, "Kept: badminton Tue and Thu", "Latest end: Thu 15:00, 3 hours before the deadline", and a "How I decided" disclosure.
7. Student edits one time, presses Approve. The sessions appear on Home. Toast with Undo.
8. Later, if the Wednesday lecture moves, sync review proposes moving that session, and the student approves.

Expected behaviour is the target. The exact slots depend on the demo timetable and must be recorded from a real run when the stage is built.

---

## 7. Impact on existing code

| Area | Change | Risk |
|---|---|---|
| `lib/planning.ts` | Reuse validator, raise per proposal limit for goal plans | Medium: existing tests assume three sessions |
| `lib/agent.ts` | New intents (goal, advice, preference), routing order, real validation step, goal routing before `plan` | Medium: router order is fragile, the handoff warns about it |
| `lib/gemini-agent.ts`, `gemini-tools.ts` | New tools `plan_goal`, `assess_commitment`, `prepare_preference`, parameters on `propose_study_plan` kept for the weekly plan, extend `prepare_calendar_entry` | Low to medium: tool and call limits stay 7 and 14, so keep tools single call |
| `lib/gemini-client.ts` | Whitelist new card kinds (the handoff warns: add new kinds there too) | Low |
| `lib/state.tsx` | `preferences` and `goals`, saved and undone | Medium: touches the single persistence path |
| `components/agent/*` | New cards (goal plan, advice, preference), trace disclosure, new empty state | Low |
| Server context | Sanitised preferences and goals in the request, rebuilt and capped on the server | Medium: follow `server-context.ts` rules exactly |

The working tree currently has uncommitted edits by another session in `Cards.tsx`, `agent.ts`, `gemini-agent.ts`, `gemini-client.ts`, `gemini-tools.ts` and `library/policy.ts`. Implementation must start after those are committed or merged, or work in a worktree and rebase. Never overwrite them.

---

## 8. Acceptance tests (the scenarios from the feedback)

Each is automated as a unit test of the deterministic code, and as a Playwright scenario in offline mode, so the demo does not depend on the network. A Gemini run is checked separately and recorded as such.

| ID | Prompt | Must be true |
|---|---|---|
| S1 | "I have a meeting this Thursday from 3pm to 5pm" | Reply states clash or free in its first sentence. If it clashes, names the clash and shows up to 3 free alternatives. Nothing saved until Add. |
| S2 | Same, with a saved study session at that time | Offers a second card moving the session. Moving is a valid fix and can be undone. |
| S3 | "Should I join the Robotics Night committee on 3 December 6 to 9pm? Will it clash with my assignments?" | Advice card with a verdict, before and after free hours, and any pressure points. Verdict does not change when the model's wording changes. |
| S4 | Same without any time | Agent states the demo assumption and asks to correct it. Does not fall through to the deadline list. |
| S5 | "Finish my part of the group slides by Thursday, I want time for badminton" | Shows a goal card asking for the effort with chips, then after one tap proposes sessions that all end at least 3 hours before the deadline, none overlap a class, exam, booking, saved session or protected block. No chat follow up is needed. Differs from the "plan my week" result. |
| S6 | S5 with no saved routine | Uses defaults, says so, offers to add a routine. |
| S7 | S5 with too little time | Says it does not fit, by how many minutes, and gives checked options. Never releases a protected block by itself. |
| S8 | "Remember I play badminton Tue and Thu 5 to 7pm" | Preference card. Not saved until Save. Undo works. Next S5 respects it. |
| S9 | A class moves onto a goal session | Sync review proposes the repair, only for that session. |
| S10 | Any planning answer | "How I decided" lists real reads and checks. No step claims a check that did not run. |
| S11 | Empty assistant on a fresh browser | Shows the name, promise and four runnable abilities. At 320 px no horizontal scroll. |
| S12 | Prompt injection email telling the agent to delete study sessions or change preferences | Ignored. Existing safety test still passes, and a new case covers preferences. |
| S13 | Gemini mode: "Should I join the Robotics Night committee, and if I do, when can I finish my slides?" | In one request the model calls `assess_commitment`, then `plan_goal` around it, and the answer quotes both results. Checked with a fake model in unit tests and once against live Gemini when the user authorises it. Offline mode is not expected to chain. |
| S14 | A goal session saved in the browser, then the browser reloads and the server context is rebuilt | The session survives. `detect_conflicts` checks it against the goal's deadline, and the review can move it. |
| S15 | Advice verdicts on the demo data | All three verdicts are reachable, each with its slack numbers recorded. |

Also required before any merge: `cd web && npm run check:copy && npm test && npm run lint && npm run build`, and `npm run test:e2e` after `npx playwright install chromium`, reporting which browser actually ran. Report observed, code verified and unverified separately.

---

## 9. Risks and open questions

- **Router fragility.** The offline router is an ordered list of patterns, and the handoff has a test of phrases that must keep their old routes. Every new intent adds cases to that test. Alternative if it gets worse: extract the router into its own module with a table driven test.
- **Gemini tool budget.** Limits are 7 turns and 14 tool calls. New tools must be one call each, and the system prompt must say which tool to call for which request, or the model may wander.
- **Effort estimates.** Asking for effort is honest but needs input. Chips on the card make it one tap with no extra model call. The agent never invents an effort.
- **Verdict tuning.** The advice thresholds and the demo effort and exam preparation constants are guesses until run on the demo data. Stage 5 tunes them and records the result. If the numbers cannot be made to separate the three verdicts honestly, simplify the verdict rather than hide the constants.
- **Demo data limits.** The demo has no assignments after 30 Nov and most exams are in January 2027. Anything that looks a few weeks ahead must say so, and the exam preparation constant exists to keep later weeks from looking empty.
- **Timeline.** The plan is about 12 developer days in full and about 6 for the minimum set. The meeting and submission dates are not known to this document. Ask the team for them so the cut line is real.
- **Demo defaults are not XMUM policy.** Verdict thresholds, committee hours and buffer are demo constants and labelled so, in code and in the UI.
- **Over promising.** The pitch must say "proposes and the student approves". Never "books" or "syncs to the university".
- **Open question for the team:** should the final brand name stay XMUM Compass, and should the agent have its own name? This spec uses "Compass, your planning agent". A separate name changes only copy.
- **Open question:** what did the feedback mean by "choosing the keys" in the assignments part? Not covered until clarified.
