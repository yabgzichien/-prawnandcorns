# Compass competition MVP: three connected stories

Scope: feature freeze. Show three reliable student outcomes rather than every available tool. All academic, email, account and calendar records used in the pitch are fictional demo data. Compass does not contact real university services. The clock is Monday 23 November 2026, 13:20 MYT.

## Run of show (10 minutes)

| Time | Segment | Student outcome |
| --- | --- | --- |
| 0:00 to 0:45 | Problem and demo-data disclosure | One conversational entry point |
| 0:45 to 3:45 | A: proactive campus change | A revised plan with approval |
| 3:45 to 6:00 | B: complete an email request | A reviewed, simulated sent email |
| 6:00 to 8:00 | C: find the next classroom | A correct room and campus map |
| 8:00 to 10:00 | Technical explanation, limitations, close | Evidence, safety, next integration steps |

## Before presenting

- Use the same localhost origin in two tabs: the student Today page and the presenter console at /demo. Reset only the fictional demo scenario, use a fresh demo browser profile, and connect all four mock systems at /connections.
- Keep the assistant in Demo mode for the reproducible run. Gemini mode is optional, and must be rehearsed with fictional inputs before showing it live. Do not enter real credentials or enable remote AI access.
- Rehearse on the actual presentation laptop. Check screen size, network, map and approval flows. Keep a short recording of the verified baseline if a live service or device fails.

## A. Proactive agent (three minutes)

Opening: "A student has already planned the week. A lecturer changes a deadline while the student is doing something else."

1. In Compass ask "Help me plan my week". Inspect and confirm the proposed study sessions. Note the original schedule.
2. In the presenter console, trigger "Extend the Lab 6 report deadline to Friday". This changes the fictional Moodle due date and adds a fictional lecturer email.
3. Return to the student tab without entering a new prompt. Look for the campus update banner. Review the update and the proposed repair.
4. Point out the source, changed deadline, affected study session and proposed reminder. Check that the plan has not yet changed. Approve selected changes and inspect the saved outcome. Undo must restore the original schedule.
5. If the deadline-extension fixture is unavailable, use the existing Monday 14:00 make-up class fixture and the "Recover my day" flow after reviewing the incoming update.

Acceptance: incoming update appears without a new student query; source and change are visible; saved sessions do not move until approval; approval and Undo have observable effects.

Enhanced showcase after PR #20 is integrated and rehearsed: use its new-assignment notification, publisher/course/deadline/workload details, and approval-gated study suggestions. Until that integration is verified, demonstrate the deadline-change fixture above instead of claiming automatic new-assignment detection or background push. Existing evidence: campus.spec.ts and intelligence.spec.ts.

## B. Action-oriented agent (two minutes)

Opening: "Instead of finding the correct office and writing an email from scratch, tell Compass the problem."

1. Type "Help me write an email to Academic Affairs asking for an assignment extension".
2. Answer the guided questions: CST1101 Assignment 1, overlapping deadlines, and 10 December 2026.
3. Review the collected information and continue to the email draft. Point to the selected recipient and actual reason/date in the draft.
4. Before pressing Send email, show the Not sent yet status. Press Send email only after reviewing; point to "Sent in the demo, not delivered anywhere".

Acceptance: no repeated questions for provided details; no fabricated reason/date; explicit student approval; no external email is delivered. Existing evidence: guided-questions-chat.spec.ts and sent-mail.test.ts. Keep this in-chat flow rather than adding another email workspace for the MVP.

## C. Campus-aware agent (two minutes)

Opening: "A student has a gap before class and needs to find the next room."

1. With a clean demo timetable, ask "When is my next class?".
2. Confirm the class time and room in the response. On the room card choose "Show on map". Verify the destination focus matches the answer.
3. For a walking-time explanation, return to Compass and ask "I have 45 minutes free, can I eat at D6?". Use the gap card and its campus trip preview to explain the trade-off. These are modeled estimates, not verified walking directions.
4. Enhanced demonstration: show mapped walking navigation and AR guidance only after the separate navigation branch is integrated and verified on the presentation phone. If GPS, heading or the camera is unavailable, demonstrate the room map instead.

Acceptance: class and room agree with the fixture; map destination matches; estimated travel is labeled honestly. No claim of live GPS navigation, surveyed routes or working AR in this Harness PR. Existing evidence: briefing-room-link.spec.ts and intelligence.spec.ts; the dedicated competition smoke suite covers the conversational room handoff.

## Technical explanation

One model chooses relevant tools. Deterministic code reads the fictional campus snapshot and checks plans; only the student can approve a save. Text agent requests have bounded model turns, tool calls and validated parameters. Session context is scoped to a conversation, and stale campus facts are not reused as current evidence. Calendar action receipts protect the existing local approval path against duplicate saves. These are MVP mechanisms, not production authentication, real integration or exactly-once distributed execution.

## Release gate

- Unit tests, type checking, lint, production build, and targeted Chromium smoke tests.
- Confirm the proactive enhancement in PR #20 and the walking/AR enhancement separately before including either in the final pitch.
- Run the real-provider conversational and campus evaluations separately with explicit approval for API usage; inspect actual answers, not only tool counts.
- Verify user confirmation, error recovery and device behavior manually. Do not say all tests passed if any check remains unrun or failed.
