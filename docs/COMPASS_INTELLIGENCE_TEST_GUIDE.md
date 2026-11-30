# Compass Intelligence: fictional-data user test

Test branch: feat/compass-intelligence-david. All tasks use Alex Tan's fictional data, the fixed demo clock (Monday 23 November 2026, 13:20 MYT), and mock connections. Do not ask participants to log in to any real university system, enter their real timetable, show emails, or share any personal information. Arrange the consultation in advance and obtain appropriate permission under competition rule 7. Use only invented test inputs. Keep anonymous aggregate observations if permitted; otherwise do not collect participant data.

## Local preview
From this branch's worktree, run:
```sh
cd web
npm ci
npm run dev -- -p 3467 -H 127.0.0.1
```

Open http://127.0.0.1:3467/ and http://127.0.0.1:3467/demo in separate tabs in the same browser profile. Do not mix hosts or ports. Choose Demo in Compass assistant for a reproducible baseline. No key is required. On this local worktree, Gemini API is also configured for a real-model test with synthetic prompts only; select Flash (faster). Do not enable remote Gemini or share the local server publicly.

## Task A: decide whether lunch fits
Use a fresh demo state before saving any study plan. Click Plan a break on Home, or open Ask Compass and enter "I have 45 minutes free, can I eat at D6?". Select the 60 min and 15 min presets to compare feasibility.
- Ask the tester to choose an activity and explain why.
- Expect 45 minutes, assumed previous location A2-203, next lecture A3-G01 at 16:00, and D6 lunch estimated too tight (57 minutes); 28-minute revision and 37-minute drink options fit. These are modeled estimates, not surveyed routes.
- Try "I have 30 minutes free, can I eat at D6?" and compare the options.
- Ask what would happen if location is unknown or the next commitment is already ongoing. The app must not invent walking times.
- Open a map link and the execution trace. Ask which parts are simulated or estimated.

## Task B: recover a disrupted day
Reset to the fresh fictional scenario. On Connections, connect all four mock systems. In Compass ask "Help me plan my week", confirm the proposal, and close the assistant.
In the presenter tab, trigger "Add a Monday make-up class at 14:00". Wait for the mock Academic Centre update.
Back in Compass ask "Recover my day". Expect two affected study sessions and two proposed moves. Inspect source, conflict and new time, then approve. Verify the calendar changed only after approval, and Undo restores the original times.
Try Reject all on a separate attempt. Booking conflicts are flagged for manual review; Compass does not cancel or rebook rooms.

## Task C: inspect evidence
Expand Execution trace and identify the completed tools, declared input/source category, result and measured runtime. The offline tool executor is deterministic; Gemini mode uses the same deterministic functions through a bounded tool loop. Gemini's results are shown after its server response, not streamed live. The trace is an activity record, not a hidden reasoning transcript.

## Evaluation
If permission permits, record only aggregate measures: completion time, task success, number of wrong turns, and whether the tester understood estimated data and the approval boundary. Use the same invented timetable in any manual baseline. Do not claim improved speed, satisfaction or real integration until measured. A small convenience sample is useful for identifying usability issues, not for generalizing to all XMUM students.

## Known MVP limits
- Gap check is for the fixed current demo day. Walking times use straight-line footprint distance, a 1.4 detour multiplier, a 65 m/min pace, and an indoor margin; not routing, GPS, opening hours, lift waits or real queues. Field measurement and permitted provenance validation remain future work.
- Recovery moves only saved, future study sessions on the demo day with safe same-day slots, and rechecks hard commitments and deadlines before saving. It does not autonomously move personal events or cancel/rebook library rooms, and it is not an optimizer across multiple days.
- Local browser persistence, no actual campus connections. The student-facing demo remains accessible without Gemini.
