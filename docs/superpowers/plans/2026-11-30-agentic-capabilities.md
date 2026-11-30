# Making Compass visibly agentic: Implementation plan

Date: 30 Nov 2026
Spec: `docs/superpowers/specs/2026-11-30-agentic-capabilities-design.md` (read it first; section numbers below point into it)
Status: implemented on 30 Nov 2026 except where HANDOFF.md says otherwise. Left out: trace lines on the older tools (smart gap, day recovery, weekly study plan), the pitch summary page, and a live Gemini run.

---

## How to use this plan

- Work one stage at a time. Each stage ends in a state that builds, passes tests and can be committed on its own.
- Write the test first when the stage says so. Each stage lists its acceptance checks. A stage is done only when they have been run and the real result is recorded in `HANDOFF.md` section 15.
- Use `.ts` extensions in relative imports under `web/src/lib/**` so the Node test runner loads them. Files that use the `@/` alias are UI or route code and are not imported by unit tests.
- Before editing any file, run `git status` and `git log -5`. Another session may have uncommitted edits in `agent.ts`, `Cards.tsx`, `gemini-agent.ts`, `gemini-client.ts`, `gemini-tools.ts` and `library/policy.ts`. Do not overwrite them. Wait for them to be committed, or work in a worktree and rebase.
- Read `web/AGENTS.md` and the relevant guide in `web/node_modules/next/dist/docs/` before touching Next specific code (routes, params).
- Do not push, merge, deploy or enable remote Gemini without the user saying so.
- Copy rules apply to all new text: no middle dots, bullet glyphs or long dashes. Use "to" in ranges.

## Overview and order

| Stage | Name | Depends on | Can run in parallel with | Size |
|---|---|---|---|---|
| 0 | Baseline, fixtures and test harness | none | none | Small |
| 1 | Preferences and goals data model | 0 | 4, 6 | Small |
| 2 | Goal planner engine (pure code) | 1 | 4, 6 | Large |
| 3 | Goal planner in the agent (offline and Gemini) | 2 | 6, 7 | Large |
| 4 | Clash aware commitments | 0 | 1, 2, 6 | Medium |
| 5 | Commitment advice | 0 and 4 | 3, 6, 7 | Medium |
| 6 | Honest trace and no fake steps (task 2, the real validation step, is cheap and should go first, on its own) | 0 | everything | Medium |
| 7 | Discoverability: intro, ability cards, labels, routine editor | 1 (editor), 3 and 5 for the examples | 6 | Medium |
| 8 | Replanning on sync (stretch) | 2, 3 | 7 | Medium |
| 9 | Demo script, evidence, docs and handoff | all | none | Small |

Suggested sequence for one person: 0, 6, 4, 1, 2, 3, 5, 7, 9, then 8 if time allows. If two people work: one takes 1 to 3 then 8, the other takes 4, 5, 6 then 7.

Minimum set for the next team meeting if time is short: stages 0, 1, 2, 3 (fixes the Thursday request), stage 6 task 2 only (replace the fake "Validated" step with a real check, the cheapest fix and the one a judge reading the code is most likely to find), and stage 7 (the user can see what the agent does). Until stage 5 lands, the "Check" ability card in stage 7 uses "Can I go to the career fair on Thursday 26 November 2pm to 5pm", which works today. This set is about 6 developer days. The full plan is about 12. Ask the team for the meeting and submission dates so the cut line is a real date, not a guess.

Two constraints shape every stage and come from the audit: neither agent mode remembers the previous message, so any missing detail becomes a control on the card that recomputes in place, never a chat follow up (spec 5.1.2); and the existing safety code only understands assignment task ids, so goals must go through one shared task list (spec 5.1.1).

---

## Stage 0: Baseline, fixtures and test harness

**Goal:** lock in today's behaviour so new routing does not break it, and make the scenarios from the spec runnable.

**Tasks**

1. Run the current checks and record the results: `cd web && npm run check:copy && npm test && npm run lint && npm run build`. Note any failures that already exist (the handoff lists two known e2e failures).
2. Add `web/tests/agent-scenarios.test.ts` with the spec scenarios S1 to S12 as `test.todo` entries first, so the list is visible and each stage turns its own entries into real tests.
3. Add a shared fixture helper in `web/tests/campus-helpers.ts` (or a new `scenario-helpers.ts`) that builds the demo world, classes, assignments and the demo clock (`DEMO_NOW`, Mon 23 Nov 2026 13:20 MYT) and returns busy blocks. Keep it deterministic.
4. Decide how to test the router. `agent.ts` imports without `.ts` extensions, so Node tests cannot load it. Either extract `detectIntent` and its helpers into `web/src/lib/agent-intent.ts` with `.ts` imports (preferred, one small commit with no behaviour change, covered by the existing "phrases must keep their old routes" test), or cover routing only through Playwright. Pick the extraction unless it drags in UI imports.
5. Record in the handoff the exact routing of these phrases today, as a regression table: "Plan my week around my deadlines", "I have a dentist appointment Friday 3pm", "remind me to buy a calculator tomorrow", "Can I go to the career fair Thursday 2 to 5pm", "What's due this week?", "Is my 2pm class still on?".

**Files:** `web/tests/agent-scenarios.test.ts` (new), `web/tests/scenario-helpers.ts` (new), optionally `web/src/lib/agent-intent.ts` (new, extracted).

**Acceptance**

- All existing tests still pass with the same counts as before the stage.
- The extraction, if done, changes no behaviour: the same phrases route the same way.
- `S1` to `S12` exist as visible todos.

**Out of scope:** any behaviour change.

---

## Stage 1: Preferences and goals data model

**Goal:** the app can store and sanitise a student's routine and goals, with Undo and Reset. No agent behaviour yet. (Spec 5.1)

**Tasks**

1. Create `web/src/lib/goals/types.ts` with `Preferences`, `ProtectedBlock`, `Goal` and `DEFAULT_PREFERENCES`.
2. Create `web/src/lib/goals/sanitize.ts`: `sanitizePreferences(raw)` and `sanitizeGoals(raw)`. Rules: cap counts (12 blocks, 20 goals), clamp minutes, validate `HH:MM`, days 0 to 6, ISO times with `+08:00`, strip control characters and angle brackets from labels, drop anything malformed. Never throw.
3. Add `preferences` and `goals` to the state in `web/src/lib/state.tsx`: initial value, the reducer, the `Persisted` type, the single `persistedOf` helper and the save effect dependencies. Add actions `savePreferences`, `removeProtectedBlock`, `saveGoal`, `removeGoal`, each returning `{ ok }` and each with an Undo through the existing toast pattern. Use the existing "persist or report failure" helper so the UI never claims saved when storage failed.
4. Make "Reset demo" clear both.
5. Add both to the context the browser sends (`web/src/lib/agent-tools/request.ts`) and rebuild them on the server in `server-context.ts` through the sanitisers, as the other plan fields are.

**Files:** `web/src/lib/goals/types.ts`, `web/src/lib/goals/sanitize.ts` (new); `web/src/lib/state.tsx`, `web/src/lib/agent-tools/request.ts`, `web/src/lib/agent-tools/server-context.ts` (edit); `web/tests/goals-data.test.ts` (new).

**Tests (write first)**

- Sanitisers accept a valid value, drop each kind of bad field, cap lengths, reject times outside `HH:MM`, reject an end before a start, and survive `null`, arrays and strings.
- A saved state round trips through `persistedOf` and back with preferences and goals intact.
- Reset clears them. Older saved states without the new keys load with defaults.
- The server context rejects an oversized or tampered preferences payload.

**Acceptance:** all the above pass, `tsc --noEmit` and lint clean, existing tests unchanged in number and result.

**Risks:** `state.tsx` is the single persistence path. A missed field means silent data loss, so test the round trip explicitly.

---

## Stage 2: Goal planner engine

**Goal:** a pure, deterministic function that turns a goal, a routine and a busy list into a validated plan with reasons. (Spec 5.2)

**Tasks**

1. Create `web/src/lib/goals/free-time.ts`: `freeIntervals({ from, to, window, busy, protectedBlocks })` returns sorted free intervals in Malaysia time. Handle protected blocks that repeat weekly, intervals that cross the study window edge, and an empty result.
2. Create `web/src/lib/goals/plan.ts` with `planGoal(input): GoalPlan` using the algorithm in spec 5.2: window, free time, cut to block sizes, spread placement, validate each session, explain each session, compute `options` when infeasible.
3. Extend `validateStudySessions` and `tasksFrom` in `web/src/lib/planning.ts` and `planning-demo.ts` so a session may belong to a goal (its `taskId` is a goal id and its deadline is the goal's). Keep the existing messages for existing cases.
4. Extend `tryConfirmStudyPlan` so goal plans may carry up to 12 sessions per proposal, while the weekly plan keeps three. The 50 saved sessions limit stays.
5. Build `busy` in one helper `busyFor(sources)` (new, `web/src/lib/goals/busy.ts`) from classes, exams, saved sessions, personal events, library bookings and other goals' sessions. Reuse `classBlocksFrom`, `extraHardBlocks` and `busyOn` instead of writing a second source of truth.
6. Return `rationale`, `protectedKept`, `assumptions` and `trace` (the trace type is defined in stage 6, so define a minimal `TraceStep` in `goals/types.ts` now and move it in stage 6).
7. **One task list everywhere (spec 5.1.1).** Add `tasksWithGoals(assignments, goals, submitted)` and use it in every place a task list is built today: `confirmStudyPlan` in `state.tsx`, the validation in `Cards.tsx`, the conflict input in `conflicts.ts` and the agent tool context (`agent-tools/campus.ts`), `moveSession` in `agent-tools/review.ts`, and `createDemoExecutor`. Search the code for `tasksFrom(` and `assignments.filter(` to find every site, and record the list in the handoff. Goals are sent to the server in the sanitised request and rebuilt there, never trusted.

**Files:** `web/src/lib/goals/free-time.ts`, `plan.ts`, `busy.ts` (new); `web/src/lib/planning.ts`, `planning-demo.ts` (edit); `web/tests/goal-plan.test.ts`, `web/tests/free-time.test.ts` (new).

**Tests (write first)**

- Free time: a day with two classes gives the right gaps; a protected Tuesday and Thursday 17:00 to 19:00 is removed on those days only; intervals shorter than the minimum are dropped.
- Planner properties, checked over several goals and deadlines: every session lies in the study window; every session ends at least `bufferHours` (default 3) before the deadline, always, with no other slack rule; overlaps no busy block and no protected block; total minutes equal the effort when feasible; the same input gives the same output.
- Round trip (S14): a goal session saved in the browser state, reloaded through `sanitizeDemoStudySessions`, sent through `sanitizeDemoContext` and `buildCampusContext`, is found by `detect_conflicts`. A session moved past its goal's deadline is reported as after deadline. This test fails today, because `conflicts.ts` skips unknown task ids.
- Spread: with five free days, a three hour goal is not all on the last day.
- Infeasible: shortfall minutes are exact; each option is itself feasible when applied; no option removes a protected block without saying which one.
- Every session the planner returns passes `tryConfirmStudyPlan`. This is the key invariant: the card can never show what the gate refuses.
- Existing `planning.test.ts` still passes unchanged.

**Acceptance:** all pass. A recorded example for the demo goal "3 hours, deadline Thu 26 Nov 18:00, badminton Tue and Thu 17:00 to 19:00" is written into the handoff with the real output.

**Risks:** time zone handling. Reuse `asMalaysiaIso` and the existing helpers. Add a test that runs under a non Malaysian `TZ` value.

---

## Stage 3: Goal planner in the agent

**Goal:** the student can type the Thursday request, in offline mode and in Gemini mode, and get a plan card. (Spec 5.3, 6)

**Tasks**

1. Create `web/src/lib/goals/request.ts` with `parseGoalRequest(text, now)`: title, deadline (weekday, "by", "before", date, "tomorrow evening", with a stated assumption for a missing time), effort ("3 hours", "90 minutes", "half a day"), assignment link, `missing`, `notes`.
2. Routing. Add intent `goal` to `detectIntent` ahead of `plan`, matching a goal verb plus a deadline, or "when should I work on", "when can I do", "help me finish". Make sure "remind me to ..." and "I have a dentist appointment ..." still reach `plan` (use the Stage 0 regression table as tests).
3. Offline script in `agent.ts` for `goal`: steps read the goal, read the schedule and routine, build free time, place sessions, validate. Every tool call runs real code (stage 6 rule). If effort is missing, do not ask in chat (neither mode keeps history, spec 5.1.2). Yield the `goal-plan` card in a "how long will it take?" state with chips for 1, 2, 3 and 4 hours and a stepper. Choosing one runs `planGoal` in the browser and replaces the card's content in place, with no new agent request. Gemini mode returns the same card state from `plan_goal` when `effortMinutes` is absent.
4. New card kind `goal-plan` in `agent.ts` types, and `GoalPlanCard` in `web/src/components/agent/GoalPlanCard.tsx`. It reuses the study card's edit and validate flow (`validateStudySessions`), shows each session with its reason, the kept routine blocks, the slack before the deadline, and Approve and Reject. Approve calls the extended confirm gate and saves the goal and its sessions together, with Undo.
5. Gemini: add tool `plan_goal` to `TOOL_DECLARATIONS` with parameters `title`, `deadline`, `effortMinutes`, `request` (the student's own words). Executor `plan_goal` re-reads the words with `parseGoalRequest` and uses model arguments only when they pass the sanitiser. Returns `{ understood, sessions, rationale, feasible, shortfallMinutes, options, assumptions, saved: false }` and the card.
6. Whitelist `goal-plan` in `web/src/lib/gemini-client.ts` card kinds.
7. System prompt: add one paragraph telling the model to call `plan_goal` for any "finish X by Y" or "when should I work on" request, ask for effort if missing, quote the plan's own reasons, and never claim anything is saved. Keep `propose_study_plan` for "plan my week".
8. When no routine is saved, the answer ends with one offer: "Add a routine, such as sports, so I keep it free." (Button opens the stage 7 editor, or for now a preference card from stage 7 task 4.)

**Files:** `web/src/lib/goals/request.ts` (new); `web/src/lib/agent.ts`, `gemini-agent.ts`, `gemini-tools.ts`, `gemini-client.ts` (edit); `web/src/components/agent/GoalPlanCard.tsx` (new); `web/src/components/agent/Cards.tsx` (card switch); `web/tests/goal-request.test.ts`, `web/tests/gemini-goal.test.ts` (new); `web/tests-e2e/goal.spec.ts` (new).

**Tests (write first)**

- Parser table: at least 25 phrasings, including the feedback sentence, with expected title, deadline, effort and `missing`.
- Routing table from stage 0 still passes; the Thursday sentence now routes to `goal` and not `plan`.
- Gemini executor: valid arguments, tampered arguments (past deadline, huge effort, wrong assignment id), and missing arguments falling back to the words. Missing effort returns the card in its choose-effort state, never a guess. A fake model test (like `gemini-agent.test.ts`) shows the loop calls `plan_goal` once and returns the card.
- Safety: the injection email test from the existing suite still passes, and a new case shows notice text cannot create a goal.
- The card with no effort shows chips and no sessions, and tapping a chip produces the same sessions as calling `planGoal` with that effort directly.
- e2e (offline mode, no key): type the Thursday request, tap "3 hours" on the card, see a plan card whose sessions are visibly different from the "Plan my week" card, approve, see the sessions on Home, Undo, and confirm they are gone.

**Acceptance:** S5, S6 and S7 pass. The offline and the Gemini paths produce the same sessions for the same parsed goal. Record which browser ran e2e.

**Risks:** Gemini may call both `plan_goal` and `propose_study_plan`. The prompt paragraph and a test with a fake model that does so must show the second card is not shown twice (de-duplicate cards by kind in the executor).

---

## Stage 4: Clash aware commitments

**Goal:** when the student says they have something on, the agent itself states clashes and alternatives, and offers to move displaced study. (Spec 5.4)

**Tasks**

1. Create `web/src/lib/plans/assess.ts` with `assessEntry(draft, sources)` returning clashes, displaced study sessions, nearby notes, up to three checked alternatives of the same length (same day first, then the next two days, inside the study window and not on protected blocks), and a verdict. Build it on `busyOn` and `checkEventFit` so there is one overlap implementation. Make `overlapsFor` in the card editor call the same underlying check, or keep it and add a test that they agree.
2. Offline `plan` route in `agent.ts`: after reading the entry, run `assessEntry`, then say the verdict and the first clash in the first sentence, then show the existing `plan-entry` card with the alternatives as one tap "Use this time" chips.
3. If the entry displaces study sessions, add a second card: an `updates` approval card built by the existing proposal builder with `move_study_session` fixes, only for the displaced sessions. Reuse `applyFixes`.
4. Gemini: extend `prepare_calendar_entry`'s result with `assessment` (verdict, clashes, displaces, alternatives). Update its description and the system prompt so the model states the verdict first and offers the alternatives.
5. Copy: use the state words "Suggested" and "Not saved".

**Files:** `web/src/lib/plans/assess.ts` (new); `web/src/lib/agent.ts`, `gemini-tools.ts`, `gemini-agent.ts` (edit); `web/src/components/plans/EntryEditor.tsx` and `web/src/components/agent/PlanEntryCard.tsx` (alternatives chips); `web/tests/plan-assess.test.ts` (new); `web/tests-e2e/plans.spec.ts` (extend).

**Tests (write first)**

- Entry on a free evening gives `free`, no alternatives needed.
- Entry overlapping CST1103 Lab on Thursday 14:00 to 16:00 gives `clash`, names the lab, returns three alternatives that each pass `assessEntry` as free.
- Entry on a saved study session lists it under `displaces`.
- Cancelled classes do not count. The entry being edited does not clash with itself.
- Alternatives never fall outside the study window and never on a protected block.
- e2e: S1 and S2.

**Acceptance:** S1 and S2 pass. The agent's reply, not only the card, states the clash. Nothing is saved before Add.

**Risks:** the editor's own check and the agent's must not disagree. The agreement test is required.

---

## Stage 5: Commitment advice

**Goal:** "should I join the committee?" gets a verdict computed by code from visible numbers, then explained. (Spec 5.5)

**Tasks**

1. Create `web/src/lib/advice/commitment.ts`: `parseCommitmentQuestion(text)` (title, optional date and time window, optional weekly recurrence, optional hours per week, `assumed` list) and `assessCommitment(parsed, sources)` returning verdict, weekly slack before and after, collisions, pressure points, protected time hit, and reasons. The measure is weekly slack, free hours minus demand hours (spec 5.5), not free hours alone, because free hours alone would say "Fits" every time.
2. Put the demo defaults in one file `web/src/lib/advice/policy.ts`, each with a comment saying it is demo policy, not XMUM policy: committee 3 hours per week, assignment effort 0.6 hours per weight percent capped at 12, exam preparation 3 hours a week for each exam within 3 weeks, verdict thresholds (slack 6 and 0 hours), 48 hour pressure window, 4 week default period.
3. Weekly free hours: reuse `freeIntervals` from stage 2 (this makes stage 2 a soft dependency; if stage 5 starts first, write `freeIntervals` first and let stage 2 use it). Build each week date by date from `classesOnDate` and `phaseOfDate`, which already repeat the weekly timetable through 27 Dec and give no classes in revision and exam weeks. Do not write a second weekly timetable.
4. Extend `checkEventFit` (or the advice code that calls it) to flag an exam earlier on the same day as a meeting. Today it flags only an exam after the event. The MAT1101 midterm is at 10:00 on 3 Dec, the day of the Robotics Night example.
5. **Tune on real data.** Run `assessCommitment` over the demo data for these cases and write the slack numbers in the handoff: a one hour weekly commitment next week (expect Fits with trade-offs, since four assignments are due this week), the same one in a later teaching week (expect Fits), and a meeting over a class (expect Overloaded). Adjust the policy constants until the three verdicts are honestly reachable. If they cannot be, simplify the verdict.
4. Routing. Widen `isEventFitQuestion` for "become a committee member", "join the committee", "is it a good idea to take on", "should I run for". Route advice before the deadline keyword and before `clubs`. Add tests so "What's due this week?" and "join a club" keep their old routes.
5. Offline script and card `advice` (`AdviceCard.tsx`): verdict pill, a before and after weekly slack bar for the period, named collisions and pressure points, the assumptions with a way to correct them, and two next steps: "Add the dates to my calendar" (goes through stage 4) and "Plan around it" (goes through stage 3).
6. Gemini: tool `assess_commitment` with parameters `request`, optional `title`, `hoursPerWeek`, `date`, `start`, `end`. Code decides the verdict. Prompt: "Quote the verdict and its numbers. You may explain, you may not change it."
7. Add the card kind to the `gemini-client.ts` whitelist.

**Files:** `web/src/lib/advice/commitment.ts`, `policy.ts` (new); `web/src/lib/eventfit/read.ts`, `agent.ts`, `gemini-agent.ts`, `gemini-tools.ts`, `gemini-client.ts` (edit); `web/src/components/agent/AdviceCard.tsx` (new); `web/tests/advice.test.ts` (new); `web/tests-e2e/advice.spec.ts` (new).

**Tests (write first)**

- Parser table for at least 15 phrasings, including the feedback's.
- Verdict rules: one case per row of the spec's table, with fixtures built so the numbers are known by hand.
- Reachability (S15): on the real demo data all three verdicts occur, with the slack numbers asserted. This test is what stops the verdict from being "Fits" every time.
- Exam earlier the same day is flagged (the 3 Dec midterm and a 6pm event).
- A property test: the verdict never improves when a commitment gets longer or a class is added.
- Routing regressions as above.
- A fake model test shows a changed model sentence cannot change the card's verdict.
- A fake model chain test (S13): the model calls `assess_commitment` and then `plan_goal` in one request, both cards come back, the call count stays under the limit of 14, and the final answer quotes numbers from both results.
- e2e: S3 and S4.

**Acceptance:** S3, S4, S13 (with a fake model) and S15 pass. The two example questions from the feedback each produce an advice card in offline mode. The tuned constants and the slack numbers behind each demo verdict are in the handoff.

**Risks:** hours per week is an assumption. Always show it and allow correction on the card, then recompute with no new request. The demo has no assignments after 30 Nov, so weeks beyond that depend on the exam preparation constant. Say so on the card when it is used.

---

## Stage 6: Honest trace and no fake steps

**Goal:** the agent can show how it decided, and no step claims work that did not happen. (Spec 5.6, gap G8)

**Tasks**

1. Create `web/src/lib/trace.ts` with `TraceStep` and helpers `read`, `constraint`, `option`, `decision`, `check`. Move the minimal type from stage 2 here.
2. Fix `schedule.check_conflicts` in the offline `study` case in `agent.ts` so it calls `validateStudySessions` on the proposal and reports the real count. Audit every scripted `tool(...)` call in `agent.ts` for constant or decorative results and fix each one. Write the result of the audit in the handoff.
3. Add a unit test that scans scripted tool outputs for a set of fixtures and fails if a tool named like a check returns the same string for an input that should fail. Add a lint style test that fails if the literal text "Validated using application logic" appears.
4. Attach `trace` to the results of `plan_goal`, `assess_commitment`, `prepare_calendar_entry` (assessment), `propose_study_plan`, `evaluate_smart_gap` and `propose_day_recovery`, built from the real values those functions computed.
5. UI: a "How I decided" `details` disclosure in each of those cards (`TraceList.tsx`), closed by default, listing steps in order, with a small icon per kind and the source name. Use a native `details` and `summary`, keyboard accessible.
6. Real progress: in offline mode the plan steps come from the script. In Gemini mode show the tool names as they return, mapped to plain phrases through one table (`TOOL_PHRASES` in `agent-presentation.ts`), instead of the fixed three step list.

**Files:** `web/src/lib/trace.ts` (new); `web/src/lib/agent.ts`, `gemini-tools.ts`, `gemini-client.ts`, `agent-presentation.ts` (edit); `web/src/components/agent/TraceList.tsx` (new) and the cards; `web/tests/trace.test.ts` (new).

**Tests:** trace lines exist for each tool; no trace line mentions a check that is not in the result's own `checks` field; `check:copy` passes on all trace text; the fake validation step is gone.

**Acceptance:** S10 passes. A reviewer can read the trace for the Thursday plan and match each line to a function call.

**Risks:** trace text is user facing, so run it through the copy rules and through `normalizeGeneratedCopy`.

---

## Stage 7: Discoverability

**Goal:** a first time user knows within ten seconds that Compass is an agent and what to ask. (Spec 5.9)

**Tasks**

1. Write UX-ADR-005 in `docs/ux/DECISIONS.md` from spec 5.9 (problem, options, decision, acceptance).
2. Rework the empty state in `AgentPanel.tsx`: heading "Compass, your planning agent", the one sentence promise, then four ability cards (Plan, Check, Add, Review), each a native button that runs a working example prompt. Keep the existing quick tasks under "More".
3. Add a "What can Compass do?" button next to Clear once a conversation exists, which re-shows the ability cards as a sheet or inline block.
4. Preference card: `prepare_preference` Gemini tool and offline intent for "remember that I ...", `parsePreferenceRequest` in `web/src/lib/goals/preferences-request.ts` (days, times, label), `PreferenceCard.tsx` with edit, Save, Cancel and Undo. Add to the `gemini-client.ts` whitelist.
5. "Your routine" editor: a small panel in the assistant (list of protected blocks, add, edit, delete, the study window). Shows what the agent remembers and lets the student remove it.
6. Rename mode labels: "Built-in planner, works offline" and "Gemini planner". Keep "fictional data" on its own line in the header caption.
7. Add the approval strip to cards that propose changes: what will change, where it is saved ("Saved in this browser"), how to undo.
8. Responsive and accessible checks: 320 px, 200 percent text, keyboard order, focus visible, `aria-live` for progress, reduced motion.

**Files:** `docs/ux/DECISIONS.md` (edit); `web/src/components/agent/AgentPanel.tsx`, `Cards.tsx` (edit); `AbilityCards.tsx`, `PreferenceCard.tsx`, `RoutineEditor.tsx` (new); `web/src/lib/goals/preferences-request.ts` (new); `web/src/lib/agent.ts`, `gemini-tools.ts`, `gemini-agent.ts`, `gemini-client.ts` (edit); `web/tests/preferences-request.test.ts` (new); `web/tests-e2e/agent-intro.spec.ts` (new).

**Tests**

- Parser table for preferences ("Tuesday and Thursday 5 to 7pm", "every weekday morning", "no work after 9pm").
- e2e: fresh storage, open the assistant, see the four abilities, tap each and get the expected card type; at 320 px no horizontal scroll; keyboard only walk through; S8 (preference card, Save, Undo, planning respects it); S11.
- Injection: a notice cannot create a preference (S12).

**Acceptance:** S8, S11 and S12 pass. A teammate who has never seen the app is asked to find out what Compass can do, and the result (what they did, how long) is written down as user feedback evidence. This is observed, not code verified.

---

## Stage 8: Replanning on sync (stretch, highest demo value)

**Goal:** goals stay on track when the schedule changes, without the student asking. (Spec 5.8, gap G11)

**Tasks**

1. Create `web/src/lib/goals/replan.ts`: `affectedGoals(goals, sessions, changes)` and `replanGoal(...)` that reuse `planGoal` with the finished minutes (`doneMinutes`) removed from the effort.
2. In the review path (`agent-tools/review.ts` `planFixes`, and the Gemini `propose_updates` builder), add `move_study_session` fixes for sessions of an affected goal, each with a reason like "Your Wednesday lecture moved to 14:00, so this session moved to Wed 16:00".
3. Keep the existing rule: a session can be moved only when `detect_conflicts` found a problem with it, and every fix passes `applyFixes`. This depends on stage 2 task 7 (one task list everywhere): without it `moveSession` in `review.ts` returns early for a goal session and nothing is ever repaired. Add a test that fails if a goal session conflict produces no fix.
4. Banner copy: the updates banner may say "1 update changes your plan for 'Slides, part 2'".
5. Add a scenario event in `web/src/lib/world/events.ts` for the demo ("Lecturer moves Wednesday lecture") if none fits, with its console button.
6. Mark goals done: when the student approves sessions they can tick "done" on a session, which feeds `doneMinutes`. Keep this to the minimum, a checkbox on the goal row in the planner list.

**Files:** `web/src/lib/goals/replan.ts` (new); `web/src/lib/agent-tools/review.ts`, `updates/propose.ts`, `world/events.ts`, `world/world.ts` (edit); `web/tests/replan.test.ts` (new); `web/tests-e2e/campus.spec.ts` or `goal.spec.ts` (extend).

**Tests:** S9; the existing sync review tests still pass; a session of a goal that is not affected is never moved; a tampered change id still gets dropped by `verifyChanges`.

**Acceptance:** trigger the console event with a goal saved, open the review, see a repair for that session only, approve, Undo.

**Risks:** the sync diff and the new goal logic both change sessions. Run the full sync and campus e2e suites.

---

## Stage 9: Demo script, evidence and handoff

**Goal:** the team can demo the agent confidently and judges can see the evidence.

**Tasks**

1. Write `docs/AGENT_DEMO_SCRIPT.md`: a 5 minute and a 10 minute run order. For each step: the exact prompt to type, what the agent does behind the scenes (which tools, which checks), what the student approves, and the one sentence to say. Cover S1, S3, S5, S8, S9, plus the sync review.
2. Write a one page "How Compass is agentic" for the pitch: the five capabilities, the technique names from the spec table, the safety story (agent proposes, code validates, student approves, one Undo), the trace as explainability, and honest limits (demo data, no real university access).
3. Collect test evidence for the Testing and Validation criterion: the list of scenarios with pass or fail, the unit and e2e counts, and screenshots from a real run, saved under `docs/ux/evidence/`.
4. Run the full verification: `cd web && npm run check:copy && npm test && npm run lint && npm run build`, then `npx playwright install chromium` and `npm run test:e2e`. Write down which browser ran, and list unverified items separately (Safari, phone width, dark mode, live Gemini if not run).
5. If the user authorises it, run the Gemini scenarios live (`GEMINI_ENABLE_REMOTE`), including the chaining scenario S13, and record the results as a separate section, noting which model answered and how many tool calls it used. Do not enable remote access without the user's say.
6. Update `HANDOFF.md`: section 5.4 (tool list), 5.2 or 6 (new feature section), 6.3 (storage keys, `preferences` and `goals` in `xmum-compass:v1`), 3 (test counts), and the section 15 entries for each stage.

**Files:** `docs/AGENT_DEMO_SCRIPT.md`, `docs/AGENT_PITCH_SUMMARY.md` (new); `docs/ux/evidence/*` (new); `HANDOFF.md` (edit).

**Acceptance:** a teammate can run the demo from the script with no help. The script uses only prompts that the automated scenarios already cover.

---

## Cross cutting rules for every stage

- **Handoff entry:** after each stage add an entry on top of `HANDOFF.md` section 15 with the date, files, what and why, exactly what was run and what it showed, and what is unverified. Fix any section the change makes wrong. Do not rewrite other sessions' entries.
- **Never claim a check passed unless you ran it.** Report results as observed, code verified or unverified.
- **Safety review per stage:** ask "can an email, a notice or a tampered request make this stage change something the student did not approve?" and add a test for the answer.
- **Commit after each stage** with a clear message. Do not push or merge.
- **Keep the offline path first.** Every new feature must work with no key, then be added to Gemini.

## Definition of done for the whole effort

- S1 to S12 pass in offline mode, automated.
- The Thursday request produces a plan that visibly differs from "Plan my week" and respects the stated routine.
- Every agent answer about a commitment states the clash or the fit in its first sentence.
- The agent can show how it decided, and no step claims a check that did not run.
- A first time user sees the name, the promise and four runnable abilities.
- A saved preference changes the next plan. A moved class repairs a goal's plan through the sync review (stage 8).
- Full verification results are recorded in the handoff, with unverified items listed.

## Effort guide (rough, for planning only)

| Stage | Rough effort for one developer |
|---|---|
| 0 | 0.5 day |
| 1 | 0.5 day |
| 2 | 1.5 to 2 days |
| 3 | 2 days |
| 4 | 1 day |
| 5 | 1.5 days |
| 6 | 1 day |
| 7 | 1.5 days |
| 8 | 1.5 days |
| 9 | 1 day |

These are estimates, not measured. Revisit after stage 2.
