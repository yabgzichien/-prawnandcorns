# XMUM Student Companion: Technical status and demo checklist

> **Historical snapshot (23 Nov 2026).** This file is kept for reference and is not updated. For the current status, features and production URL (https://xmum-compass.vercel.app), read `HANDOFF.md` and the root `README.md`.

**Reference:** XMUM AI Agent Innovation Competition 2026 handbook in this repository. Submission deadline: 16 December 2026 (time not stated in handbook); final event: 20 December 2026.

## What the repository actually contains

| Area | Current implementation | Honest limitation |
| --- | --- | --- |
| Web UX | Next.js 16 frontend with Dashboard, Timetable, Assignments, Map, Courses, Clubs, Finance and Mail | Existing design belongs to the team's UI workstream; do not redesign unilaterally |
| Assistant | Rule-based Demo mode and server-side Gemini model with bounded function/tool calling | Gemini 2.5 Flash is now the fast default; Hydrogen remains configurable; no real university integrations |
| Scheduling MVP | Pure deterministic study-plan generation, conflict/deadline validation and explicit review/confirm/reject | Uses fictional academic data and a fixed demo clock |
| Persistence | Confirmed study sessions in localStorage, visible after refresh on Home; removal/reset available | Device/browser only, no sync, accounts or backend database |
| University integrations | Mock Moodle/academic data and contacts/campus content for a fictional student | No authorized API integration, no real student records |
| Database/hosting | Neon and Vercel proposed | Not integrated or deployed in this increment |

## Demonstration flow (fictional data only)

1. Open Home; note the demo student, demo date (23 November 2026) and fictitious class/assignment data.
2. Ask: **"Help me plan my week around my deadlines. I have a meeting on Wednesday evening."**
3. Assistant reads the demo tasks/classes, uses application scheduling logic and presents up to three one-hour study sessions. The current deterministic priority rule selects the two earliest deadlines plus one additional higher-weight assignment and tries to spread work over the two days before each deadline.
4. The unspecified Wednesday meeting time is displayed as an *assumption*, blocked 18:00 to 21:00. It is **not** silently added as a real calendar item.
5. Edit an end time so it overlaps a class, or push it past the assignment deadline. Confirm must be disabled with a clear reason.
6. Correct the time and choose **Confirm & save**. The sessions now appear on Home.
7. Refresh the browser and verify that the confirmed sessions remain. Remove one session; refresh again and check it stays removed.
8. Reset demo and verify saved sessions are cleared.
9. Reject a new proposal; ensure no new sessions were saved.

## Technical boundaries

**LLM:** The planner uses deterministic scheduling rules. When Gemini is enabled, the model parses intent and chooses from an allowlist of typed demo tools, while the application independently validates dates, overlaps, approval and commits. Tool output identifies fictional data and avoids implying live sync where none exists. Provider credentials and tool endpoints belong on the server, never in the browser.

**Data contract:** `StudyTask { id, title, due, status, weight }`; `BusyBlock { label, start, end }`; `StudySession { id, taskId, title, start, end }`; `StudyProposal { sessions, blocked, assumptions, skipped }`. All saved session times use ISO-8601 with `+08:00` and Malaysian wall-clock dates.

**Conflict policy:** Study sessions must be 30 to 180 minutes, start no earlier than the fixed demo clock, remain inside 09:00 to 21:00 MYT, end before their own assignment deadline and never overlap non-cancelled classes, assumed meeting blocks, another proposed session or a previously saved session. Absent/uncertain meeting times require explicit assumption copy and user review.

**Privacy:** Per the handbook, no personal, non-public or confidential data may be accessed or included without permission. The prototype uses invented records and stores only the user-selected fictional demo study sessions locally. Do not use real Campus ID credentials or claim official XMUM endorsement.

## Remaining technical work, in order

1. **Model choice and ownership:** A local Gemini Developer API key was configured and verified on 23 November 2026. Gemini 2.5 Flash is the default for responsive demos; Hydrogen remains an opt-in model. Confirm who owns billing, usage and rate limits before public hosting. Never commit `.env.local`.
2. **Database:** Add Neon only when there is a genuine need for multi-device persistent accounts, and agree on authentication/data retention first. Browser-local demo persistence remains appropriate for current judging scope.
3. **Integration permissions:** Obtain explicit authorization before exploring Moodle/AC; otherwise keep demo data and clearly name it.
4. **Frontend integration:** Coordinate confirmed data contracts and small component interfaces with Jinquan and the UI/UX team before modifying main navigation, home hierarchy or design system.
5. **QA and evidence:** Headless Chromium E2E tests are now part of the project and cover 320px, simulated 200% text scaling, planning, persistence, cancellation and dialog focus. Real Safari/iPhone validation, visual screenshots review, slow-operation rehearsal and a live demo run remain.

## Verification evidence (23 November 2026)

**Follow-up E2E verification later on 23 November 2026:** 10/10 project-owned Playwright tests passed in headless Chromium 159, plus 39/39 unit tests, TypeScript, lint, build and copy-style checks. The tests cover desktop keyboard assistant access, cross-origin rejection, all eight pages at 320px and 200% simulated text size, study-plan confirm/reload/remove/reject, simulated browser storage failure, cancellation of a pending Moodle demo, theme persistence and modal focus restoration. See `docs/RELEASE_READINESS_AUDIT_2026-11-23.md` for the scope and browser limitations. Real Safari/VoiceOver remains unverified.

- **20/20** combined planner and Gemini protocol tests passed using `npm test` (including deterministic planner tests, model selection, bounded retries, timeout fallback and authentication/quota failure handling).
- TypeScript (`npx tsc --noEmit`), ESLint (`npm run lint`) and production build (`npm run build`) passed.
- Production server HTTP smoke test: Home `/`, `/assignments`, and `/map` returned **200**.
- **Still unverified:** the exact end-to-end clickable interaction in Chrome/Safari, localStorage across real browser reload, narrow mobile layout, and accessibility keyboard testing. These need a team manual QA pass; a successful build does not establish them.
- **Live Gemini verification:** A real local API key successfully listed Gemini models. An initial direct `gemini-2.5-flash` call returned HTTP 200 and called `get_demo_assignments`. The local `/api/agent` with Hydrogen preferred and Flash fallback also returned HTTP 200, reported `fallbackFrom: gemini-4-hydrogen`, used `get_demo_assignments`, and produced a natural-language answer. A separate real scheduling request invoked `propose_study_plan`, returned a `study-plan` card containing three sessions and the Wednesday evening 18:00 to 21:00 assumption, and returned `saved: false`. This is **real model tool calling**, not just a mocked test. Initial Hydrogen attempts gave 503/timeouts, but a later successful Hydrogen call was observed; see the release audit.
- **Local Origin compatibility fix:** The Next.js route reports a `localhost` URL while Safari/browser may access the same preview as `127.0.0.1`. Strict host comparison incorrectly rejected these browser POSTs with HTTP 403. New local-only Origin validation permits loopback aliases on the *same scheme and port*, while external domains, other ports and remote-mode mismatches stay blocked. The exact browser `Origin: http://127.0.0.1:3456` has been retested against a real Gemini-backed planning request with HTTP 200, `propose_study_plan` and an unsaved study-plan card. This verifies the API contract, not the full browser editing/saving interaction.
- **Agent presentation follow-up:** The model's long Markdown timetable duplicated the editable `study-plan` card, and the original text renderer did not format lists. For Gemini study plans the client now displays a short explanation plus the structured, authoritative card. Other Gemini answers support safe heading/list/basic emphasis formatting without injecting HTML. Each study session also shows a readable Malaysian date/time separate from the native date inputs. These UI changes passed automated tests; browser-only appearance and confirmation remain on the manual QA checklist.
- **Study-plan action discoverability:** The confirm/reject controls already existed after the long plan card and did not show in the copied excerpt. Added an explicit `Review actions` jump link in the card header and a larger, separated decision footer so users can reach `Confirm & save` without searching the modal. The dates in `datetime-local` inputs are browser controls and may not appear in plain-text copies; the separate visible session time summary remains the reliable reference. Test the jump, buttons, localStorage persistence and mobile layout manually.
- **Long-card footer:** Made the `Ready to decide?` action footer sticky within the scrolling study-plan card, keeping the confirm/reject actions easier to reach above the assistant input. The copied text stopping at this heading is not sufficient evidence of the buttons being absent; a screenshot or real device interaction is still required to verify visibility, sticky behavior and successful save.

## Gemini connector boundaries (22 November 2026)

`web/src/app/api/agent/route.ts` is the sole browser-visible endpoint. The provider key goes in the server's `.env.local`, not client JavaScript. `gemini-agent.ts` implements a bounded model tool-call loop; `gemini-tools.ts` exposes a static allowlist of read-only fictional-data tools and a proposal-only scheduling tool. The browser still performs final confirmation, and no real-world calendar, Moodle or AC operations are available.

The GET status endpoint reports configuration without exposing the key. If no key is configured, POST returns 503 and the UI visibly defaults to the existing scripted Demo assistant. The server now defaults to Gemini 2.5 Flash; Hydrogen can still be explicitly selected with Flash as its fallback. The 18-second primary budget and limited retries on HTTP 503 remain, and fallback is attributed explicitly. It does **not** silently retry key/authentication or quota failures with another model. Tests use a mock transport, and real calls have also verified the assignment and planning flows. Real-device review of clicking, confirming and persistence is still needed before competition presentation.

## Official evaluation breakdown

Problem identification and relevance **20%**, innovation and creativity **20%**, functionality and technical implementation **25%**, practical application and potential impact **20%**, presentation and demonstration **15%**. The team should optimize first for one verifiable end-to-end agent scenario, then breadth.

## Release limits

Changes here are prepared on an isolated feature branch/worktree. No commits are merged to `main`, no production deployments, no external accounts accessed and no real academic data imported in this increment.
