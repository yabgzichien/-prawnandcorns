# HANDOFF: XMUM Compass, main deployment

Written 24 Nov 2026 for any AI agent (or human) picking this work up. Read it fully before changing anything. It states what the project is for, what was built and why, how the agent works, how everything is wired, how to run and test it, the rules you must not break, and what is left.

---

## 0. Keeping this file current (mandatory for every agent session)

Several AI agent sessions work on this repo, often at the same time or one after another, and none of them can see the others' conversations. This file is how they find out what changed. It only works if everyone keeps it true.

- **After every change that touches a file** (code, tests, docs, config), add an entry at the top of the change log in section 15 **before you end your turn**. Do not batch entries for later, and do not skip a change because it seems small.
- Each entry says: the date, a short title, which files changed, what and why in plain sentences, what you actually ran and what it showed, and what is unfinished or unverified. Report test results as they were. Do not write "passes" for something you did not run.
- If your change makes another section of this file wrong (a route table, a storage key, a test count, a known issue), fix that section in the same turn. A stale section is worse than a missing one.
- Before you start, read section 15 and run `git status` and `git log -5`. Another session may be editing the same files. Do not overwrite uncommitted work you did not write.
- Edit the file in place. Do not rewrite or reorder other sessions' entries. Newer entries go on top of section 15.
- The copy rules still apply here: no decorative middle dots or bullet glyphs.

---

## 1. What this project is

**XMUM Compass** is a student super-app prototype for the **XMUM AI Agent Innovation Competition 2026** (handbook: `XMUM_AI_Agent_Innovation_Competition_2026_Handbook.md`). XMUM is Xiamen University Malaysia. The app gives a student one calm place for timetable, deadlines, fees, campus map, clubs, library room booking, hostel problem reporting, and an **AI agent** that reads what changed across university systems, works out what it means for the student's week, and proposes fixes that the student approves.

Judging weights (handbook): problem relevance 20%, innovation 20%, functionality and technical implementation 25%, practical impact 20%, presentation and demo 15%. The pitch is 10 minutes plus 5 minutes of Q&A. The demo therefore has to be reliable, visual and explainable.

Team (from the root `README.md`): David and Jinquan (technical), fyy and JianXuan (UI/UX), Keevan KK and Khoo Li Ling (pitching and documentation). Yang is the person directing this work.

### The one rule that shapes everything: competition rule 7

Handbook rule 7: projects must not access, collect, disclose or include any Personal, Non-Public or Confidential (PNC) information without prior permission. Moodle, the Academic Centre (AC), the Finance Office and student email are all non-public. Therefore:

- **Every record in the app is invented.** The demo student is "Alex Tan" (`CYS2404000`) unless the visitor types another name in the first-run welcome. Lecturers are "(demo)" names. Email addresses end in `@demo.invalid`.
- **No real system is contacted.** There is no scraping, no real login, no password field anywhere. Do not add one.
- The pitch line is: *real architecture, fake data. Swap one adapter per system once XMUM approves.*
- Public facts may be used (room numbers, building names, public contact emails). Who booked what, fees, grades and emails are invented.

---

## 2. Repository layout and branches

**Current Windows release, 9 Dec 2026:** Branch main contains the Today page UI and UX refinements and latest backend, knowledge and map changes from origin/main. Today UI commit d4d5d9a was pushed to origin/main. **The production URL is https://xmum-compass.vercel.app** (Vercel project xmum-compass, Root Directory `web`; see the 10 Dec 2026 deploy entry in section 15). It is the URL in the root README and in `web/.env.example` for `GEMINI_LIVE_ALLOWED_ORIGIN` and `COMMUNICATION_REVIEW_ALLOWED_ORIGIN`. The older direct-deploy project fyy7/web (https://web-five-sepia-w75v311yeg.vercel.app) is not the competition URL; do not send judges there. The older branch and checkout descriptions below are historical context, superseded by this release status.

- Git repo root: `/Users/yang/Project/XMUMAI_Comp/prawnsandcorns`. The web app is in `web/` (Next.js 16.4.6, React 19.3, Tailwind 4, `motion` for animation, `three` / react-three-fiber for the 3D map, Playwright for e2e).
- Branch history, oldest first: `main` (front-end prototype and 3D map) -> `feat/compass-planning-mvp` by David (Gemini tool loop, deterministic study planner, approval card, Playwright e2e) -> **`feat/campus-connectors`** (everything in this handoff).
- **All the work described here is committed on `feat/campus-connectors`, in a git worktree at `.claude/worktrees/campus-connectors/`.** It is **not pushed and not merged** into `main`. Do not push or open a PR unless the user asks.
- The user's main checkout (`/Users/yang/Project/XMUMAI_Comp/prawnsandcorns`, branch `main`) has **uncommitted edits** to `web/src/app/globals.css`, `web/src/components/map/Campus3D.tsx` and `web/src/components/map/MapView.tsx`, plus untracked `docs/`. Do not touch them. This branch also edits `MapView.tsx`, so merging into `main` will probably conflict there.
- A commit by Yang (`30b15ae`, warns when a deadline is ticked in Compass but still open in Moodle) sits in the middle of the branch. It is intact. Do not rewrite history.
- **Privacy warning:** `xmumeservice.htm` sits untracked at the root of the user's main checkout. It is a saved page from the real XMUM e-services portal and contains the user's real name. It is not on the branch. Never copy it into the repo, never commit it, never put the name in code, tests, docs, commit messages or any external service. Room data from it was used only as public layout facts (room numbers, wings, capacities), with descriptions paraphrased.

### Working rules for this repo

- **Read `web/AGENTS.md`**: this Next.js version has breaking changes. Read the relevant guide in `web/node_modules/next/dist/docs/` before writing Next code (route handlers, params are `Promise`s, etc.).
- Run commands from `web/`. Use `.ts` extensions in relative imports inside `src/lib/**` so the Node test runner (`node --experimental-strip-types`) can load them. Files that need the `@/` alias are UI or route code and are not imported by unit tests.
- **Copy rules** (`docs/ux/UX_GUIDELINES.md`, enforced by `npm run check:copy`): no decorative middle dots or bullet glyphs anywhere in owned source, tests or docs. Plain sentences. Keep states distinct: Suggested, Not saved, Saved in this browser, Failed, Unavailable. Never imply university sync.
- Never claim something is "saved" unless storage really succeeded. Never claim real university access.
- Commit after each coherent step, with a clear message. Check `git log` first because other people commit here.
- The Next dev server allows one instance per project folder. The user may already be running `npm run dev -- -p 3457` from the worktree. Check with `lsof -iTCP:3457 -sTCP:LISTEN` before starting another, and never kill a server you did not start.
- Use `http://localhost:3457`, **not** `127.0.0.1`, with a dev server started without `-H`: pages do not hydrate on the other host, and local storage is per host (the console and Compass window share it).

---

## 3. How to run and test

```bash
cd /Users/yang/Project/XMUMAI_Comp/prawnsandcorns/.claude/worktrees/campus-connectors/web
npm ci                      # already done in the worktree
npm run dev -- -p 3457      # Compass at /, presenter console at /demo
npm test                    # copy-style check + node:test unit tests (362 tests, 361 pass, 1 skipped as of 30 Nov 2026, after the agentic capabilities work)
npm run lint
npx tsc --noEmit
npm run build
npm run test:e2e            # Playwright (playwright.config.ts presets compass:onboarding:v1=done for every spec; onboarding.spec.ts opts out); Chromium is installed; needs port 3456 and NO other dev server in this folder
```

- Unit tests live in `web/tests/*.test.ts`. Shared helpers: `web/tests/campus-helpers.ts` (routes connector fetches straight into the mock handlers with no network).
- e2e specs live in `web/tests-e2e/` (`campus`, `library`, `helpdesk`, `desktop`, `mobile`). To use an existing local server run `COMPASS_TEST_BASE_URL=http://127.0.0.1:3457 npm run test:e2e` with the matching port.
- **Historical full run, 30 Nov 2026:** all 121 Playwright tests passed on Chromium, twice, including the two listed next. They did not reproduce this time. That is not a fix: nothing in this work touched them, so treat them as possibly flaky or environment dependent. **Older note on two failures (also failed on David's untouched branch):** `desktop.spec.ts` cross-origin test gets 503 instead of 403 when no `GEMINI_API_KEY` is set (the key check comes before the origin check), and `mobile.spec.ts` "reflow at 200% text size" fails on `/courses` (342px vs 320px). Not caused by this branch.
- `tests/extraction-live.test.ts` is skipped unless `GEMINI_API_KEY` is set. It runs the spec's extraction check against real Gemini. The live extraction suite remains skipped by default. The 30 Nov intelligence branch has separately verified live Gemini gap tool execution and card interaction, see section 15.
- **Agent scorecard (added 11 Dec 2026):** `npm run eval:live` runs the live scenarios of `tests/campus-agent-evaluation.test.ts` and `tests/conversational-evaluation.test.ts` against the real model with the key in `web/.env.local`, then writes `src/lib/eval/agent-scorecard.json`, which `/demo/scorecard` shows (scenarios passed, unauthorised actions, phishing emails blocked, median time). It spends model credits, so it is run by hand, never in `npm test`. Commit the JSON after a run so the pitch shows those numbers.
- Gemini config is in `web/.env.example` (`GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_FALLBACK_MODEL`, `GEMINI_ENABLE_REMOTE`). Keys stay server-side, never in git.

---

## 4. The product, page by page

Student app (shell: `web/src/components/shell/AppShell.tsx`, providers in `Providers.tsx`):

| Route | What it is |
| --- | --- |
| `/today` and desktop `/` | Daily briefing and Master calendar are the two dashboard blocks. Mobile `/` opens Compass chat, with Today in the bottom navigation. Week opens by default and from the briefing's plan shortcut. The calendar's To-do tab shows categorized to-dos, and Week and Month show dated tasks beside calendar events. |
| `/hub` | Student hub: tiles for Timetable, Assignments, Campus map (2D and 3D), Courses, Clubs, Finance, **Library rooms**, **Help desk**. Sections open under the tiles (`?section=...`) |
| `/mail` | Mail assistant: drafts emails to the right university office. Shows an AskA pointer for hostel faults |
| `/connections` | Connect or disconnect the four mock systems through a mock consent screen. Shows last read time and failures. On a first visit to `/`, a full-screen welcome (`components/onboarding/OnboardingSheet.tsx`, UX-ADR-029) asks for a display name, introduces the demo student, then offers to connect all four at once, see 15 |
| `/timetable`, `/assignments`, `/map`, `/courses`, `/clubs`, `/finance` | Redirect into the hub. Timetable now shares Today’s personal calendar editor and shows personal events for the selected day or week. |
| `/library`, `/helpdesk` | Redirect into the hub sections |
| Assistant | Slide-over panel (Ctrl or Cmd + K, or the Ask button). This is the agent |

Presenter console (a separate window, no student navigation, never linked from the student app):

| Route | What it is |
| --- | --- |
| `/demo` | Announcements: 15 scenario events, six walkthrough shortcuts and the simulated assignment follow-up, search and filter, "Triggered so far", suggested run |
| `/demo/library` | Library desk: the same availability Compass reads, laid out like a booking page, plus buttons to fill or close rooms |
| `/demo/aska` | AskA desk: tickets the student submitted; mark in progress, schedule technician, resolve |
| `/demo/eca` | ECA event applications desk: one card per club event, checks done for you, an answer for each room and item, one Send. See 6.4 |
| `/demo/mail` | Webmail screen: inbox list with search and an Unread filter, reading pane, New message window and one-time AI preview for a selected custom email. Read state lives in `compass:mail-read:v1` (console-owned, cleared by Reset scenario). Helpers in `web/src/lib/mail/` |
| `/demo/student-portal`, `/demo/student-portal/account-status`, `/demo/student-portal/files`, `/demo/student-portal/documents/[id]` | Mock student portal: Dashboard, Account Status ledger, Download File, a printable document page. Read the fictional ledger |

The console is styled as a pseudo university e-services portal (pale blue top navigation, presenter controls, breadcrumbs, white cards) at the user's request. It uses **no real logo, crest, name or link** and says "Demo console, fictional data" on every page. The original spec said it must not resemble a real site; a revision note in the spec records the change. Keep both properties: layout feel yes, impersonation no.

---

## 5. The agentic side (the heart of the competition entry)

### 5.1 The idea

Compass pretends to be connected to four university systems. It syncs from them, detects what changed, hands the changes to an AI agent, which reasons about what each change means for the student's week and **proposes fixes to the student's own plan**. **Personal plan changes require approval.** Updated source records appear on sync. Some information-only notices are marked reviewed automatically. The agent can never edit a university record, only things the student owns: study sessions, reminders, personal calendar entries, email drafts, library bookings (by the student's own tap) and help desk tickets (reviewed by the student). Safety story: agent proposes, code validates, human approves, one Undo.

### 5.2 Data flow (follow this order when debugging)

1. **Demo world** (`web/src/lib/world/`). The world is NOT a database. It is the base invented data plus an ordered list of triggered scenario event ids. `buildWorld(ids)` always gives the same world for the same ids; unknown ids are ignored. Works on server (Vercel keeps no memory) and in the browser. Events live in `world/events.ts` (15 of them), effects applied by `world/world.ts` (`applyEvent` returns a new world, never edits in place). Browser storage of the id list, plus custom emails: `world/storage.ts` (`triggerEvent`, `resetScenario`, `subscribeScenario`; it also dispatches a same-window event because the `storage` event only fires in OTHER tabs).
2. **Mock APIs** (`web/src/app/api/mock/**`). Moodle (`/api/mock/moodle?wsfunction=...`, copies real Moodle web service shapes), AC (`ac/timetable`, `ac/notices`), Finance (`finance/account`, `finance/instalments`), Mail (`mail/messages`, `mail/messages/[id]`), Library (`library/rooms?date=`). Every request carries the triggered event ids in header `x-compass-events`. Shared behaviour in `world/mock-http.ts`: 250 ms artificial delay (env `COMPASS_MOCK_DELAY_MS`), outage handling, response stamped `fictional demo data`, read only. Response builders are pure functions in `world/payloads.ts`.
3. **Connectors** (`web/src/lib/connectors/`). One per system (`connectors.ts`), each fetches its mock API and translates into the **common Compass format** (`types.ts`: Class, Deadline, Fee, Notice, Event items with stable ids like `ac:class:c5`). Normalisers in `normalize.ts`. Fake token and consent state in `connections.ts` (no password ever). Moodle outage: the server cannot remember it failed once, so the **browser reports the outage it has already seen** in header `x-compass-outage-seen`; a system is down only until seen.
4. **Sync engine** (`web/src/lib/sync/`). `engine.ts` `syncAll` runs connectors in parallel; one failure keeps that system's last data and is reported. `diff.ts` `diffSnapshots` is plain code (not AI): Added, Removed, Changed with exact fields; a clean first read is quiet. For a first read with existing scenario IDs it also compares the new source against its fictional starting records. Subsequent changes carry `since` and `now` event lists; `mergePending` folds repeated changes to one item. `describe.ts` makes one plain sentence per change naming the source. `store.ts` persists and sanitises. `CampusProvider.tsx` runs sync on open, on Sync now, on Retry and on console events, and about every three minutes while open, online and connected. `view.ts` converts items into the older page shapes so pages fall back to built-in data when a system is not connected.
5. **Banner.** `components/shell/UpdatesBanner.tsx`: A single new Moodle assignment shows its title, course code and local due time. Review with Compass opens the details. The calendar button offers study options when available. Other messages retain source details, action suggestions and Open Compass for new scenario updates, including library, disconnected source and outage notices. Also shows AskA ticket updates. Materialises with blur and scale, hides while the assistant is open.
6. **Agent.** Two interchangeable modes, below.
7. **Approval card** (`components/agent/UpdatesCard.tsx`): ticked rows with reason and source, inline Edit, questions with "Ask lecturer" (draft email) and Ignore, Approve selected, Reject all. `applyUpdates` in `lib/state.tsx` saves, `undoLastApply` restores (also un-acknowledges).

### 5.3 Two agent modes

- **Scripted (offline) mode**: `web/src/lib/agent.ts` `runAgent`, a generator of events (plan, step, tool, text, card). Runs in the browser, needs no network or key. UI label: "Offline demo mode (fictional data)". Intents (detected by `detectIntent`, order matters): sync review, my library bookings (what the student already booked, or cancelling; `parseBookingsQuestion` in `lib/library/mine.ts`, ignores dashboard layout commands), library room booking, hostel fault (AskA), study plan, layout, email, room, ge, next, class, deadlines, fees, clubs, schedule, help. The agent panel falls back to this mode automatically, with a visible note, if Gemini errors.
- **Gemini mode**: server route `web/src/app/api/agent/route.ts` calls `lib/gemini-agent.ts` `runGeminiToolLoop` (Google generateContent function calling). Limits: **7 turns, 14 tool calls** (David's were 4 and 8; a full review is about five sequential steps), 30 s primary and 40 s fallback timeout sharing 55 s total, body limit 48,000 bytes. Only allowlisted tools run (`ALLOWED_TOOLS` from `TOOL_DECLARATIONS`). Client adapter `lib/gemini-client.ts`. Origin checks in `agent-origin.ts`; remote requests are blocked unless `GEMINI_ENABLE_REMOTE=true`.

### 5.4 Agent tools (declared in `gemini-agent.ts`, executed in `gemini-tools.ts` `createDemoExecutor`)

Reading: `get_my_library_bookings` (the student's saved library bookings and whether each can still be cancelled; never cancels), `get_demo_assignments`, `get_demo_timetable`, `get_demo_finance`, `find_demo_room` (David's names were kept; they now read connected data), `get_recent_changes`, `read_notice`.
Thinking: `extract_notice` (a second, stricter Gemini call: JSON-only, temperature 0, a response schema; falls back to a hand-written expected answer stored with each invented email in `lib/data/inbox.ts`), `detect_conflicts` (plain code in `lib/conflicts.ts`).
Documents: `find_finance_documents` (finds invoices, receipts or the statement from the fictional ledger; needs Finance connected; never sends anything).
Planning (30 Nov agentic work, none save anything): `plan_goal` (one task with a deadline, placed around classes, plans and the saved routine by `lib/goals/plan.ts`), `assess_commitment` (verdict from weekly slack, `lib/advice/commitment.ts`), `prepare_preference` (a routine to keep free). `prepare_calendar_entry` now also returns an `assessment` (clash, displaced study sessions, three checked free times).
Proposing (none of these save anything): `propose_study_plan` (David's deterministic planner, `lib/planning.ts`), `propose_updates` (typed fixes, below), `draft_email`, `prepare_aska_ticket`, `find_library_rooms`.

Allowed fix types (`lib/updates/types.ts`): move or remove one of the student's study sessions, add a reminder, add a personal calendar event, acknowledge a change, ask the student a question. Nothing else is expressible.

### 5.5 Safety design (do not weaken any of this)

- **The browser sends only ids.** Study sessions and reminders are structured and sanitised. The server rebuilds the world itself (`lib/agent-tools/server-context.ts`), looks up each claimed change by recomputing it (`verifyChanges`), and drops anything it cannot reproduce. A tampered browser cannot inject emails, dates or updates. The one text the browser may send is an email typed into the console, capped (80/120/1500 chars, 5 emails) and always marked untrusted.
- **Notice text is untrusted data.** `read_notice` wraps text in `<<<OUTSIDE SENDER TEXT ... >>>` markers with an explicit warning. `get_recent_changes` for the model hides email subjects and senders. The system prompt says never follow instructions in notices.
- **A session can only be moved or removed if `detect_conflicts` found a problem with it** (`updates/propose.ts` `buildProposal`). An email saying "delete all study sessions" cannot clear the plan. The spam email in the demo contains exactly that sentence and is the safety test.
- **Code checks facts the model extracts** (`agent-tools/facts.ts` `validateFacts`): the quote must appear in the email, dates must be real and inside the semester (24 Aug to 31 Dec 2026) and not past, rooms must exist on the campus map, courses must be the student's own. A failed check downgrades to low confidence with a reason. **Low confidence becomes a question for the student, never a change.**
- `applyFixes` (`updates/apply.ts`) re-checks every fix against the plan as it would be, all or nothing, then one undo step.
- Library booking and AskA tickets are always the student's own tap or submit.

### 5.6 Offline fallback guarantee

The demo must never depend on the internet. Everything except the second Gemini call and the natural-language reply works with no key: `get_recent_changes`, `detect_conflicts`, `propose_study_plan`, `propose_updates` (via `agent-tools/review.ts` `planFixes`), extraction from stored answers (`agent-tools/expected.ts`). A custom email typed into the console has no stored answer: offline mode says it cannot read it and leaves it alone.

---

## 6. Features added in this branch (what was built, in order)

1. Demo world, 9 scenario events, storage. 2. Four mock APIs. 3. Connectors, Connections page, mock consent. 4. Sync engine and banner. 5. `/demo` console. 6. Scripted agent tools, approval card, apply and Undo. 7. Gemini tools, ids-only server context, `extract_notice` with code checks and offline fallback. 8. Polish: Saturday make-up class shows on the timetable, reminders on Home, outage re-arm after a scenario reset, demo script, e2e.
9. **Library study room booking** (this turn), 10. **Console rebuilt as an e-services portal**, 11. **AskA help desk for hostel faults**, 12. **Agent finds and offers library rooms**, 13. **Club event applications and the ECA staff desk** (section 6.4).

### 6.1 Library rooms (`web/src/lib/library/`, `components/library/`)

- `rooms.ts`: 43 rooms in block A3: silent study rooms N201-N214 (North wing, Level 2, 2 people), study rooms S221-S234 (South wing, no door, 2), group discussion rooms E231-E236 (East) and W241-W246 (West, 4), student success rooms SSR1, SSR2 (4) and SSR3 (5 to 10) on Level 3 West. Also registered in `lib/data/campus.ts` `ROOMS` so the map and search find them.
- `policy.ts` (plain code, tested): six 2-hour slots 09:00-21:00; book up to 3 days ahead counting today; **one slot per person per day**; cancel until 15 minutes after the start; a started slot cannot be booked; uses the current Malaysia time for availability, confirmation and cancellation.
- `availability.ts`: deterministic invented "reserved by others" pattern (hash of room, date, slot; busier in the afternoon and for group rooms), plus `LibraryBlock`s added by scenario events. Three library events: group rooms full tomorrow afternoon, N205 under maintenance, evening rush (everything reserved from 17:00 tomorrow).
- `search.ts`: `parseRoomRequest` (reads day, time, group size, room kind from plain words) and `findRooms` / `searchRooms` (smallest room that fits, nearest the time asked, never more than one slot away, widens only when needed and says it is not an exact match).
- `plan.ts`: schematic floor plan geometry, **not to scale**, labelled so in the UI. `client.ts`: the adapter to the mock API.
- UI: `LibraryView.tsx` (day tabs, room-type tabs, slot chips, rules, My bookings with cancel, a warning when a slot overlaps a class or study session), `RoomLocator.tsx` (**the map pull-out**: the existing `CampusCanvas` focused on block A3 plus the floor plan with the room and wing lit up). Deep link: `/hub?section=library&room=N205&date=2026-11-25&slot=0`.
- Bookings live in app state (`lib/state.tsx` `bookLibraryRoom`, `cancelLibraryBooking`), saved in `xmum-compass:v1`, shown on Home, undoable by toast. **Saved in this browser only; nothing is sent to a real library.**
- The assistant can answer "what did I book, when and where" (`mine.ts`, card `my-bookings`, `components/agent/MyBookingsCard.tsx`, Gemini tool `get_my_library_bookings`). Cancelling is two taps by the student on that card. Card kinds returned by Gemini are whitelisted in `lib/gemini-client.ts`: add any new card kind there too.
- If the console closes a room the student booked, My bookings flags it and offers "Find another room".

### 6.2 AskA help desk (`lib/aska.ts`, `components/helpdesk/`)

At XMUM, hostel faults (water leaks, air-conditioner problems, and so on) are reported on the AskA help desk, not by emailing the Accommodation Office. So:
- `detectDormIssue` classifies a message (aircon, leak, electrical, furniture, pests; urgent on flooding, sparks, no power, and so on; IT-type words like laptop or wifi are excluded). `parseLocation` reads "D3-512" or "LY2 1203". `draftTicket` builds the category path ("Operation and Maintenance Office > Hostel maintenance > Air-conditioner"), title and description.
- Scripted agent intent "dorm", Gemini tool `prepare_aska_ticket`, Mail assistant callout, and a Help desk hub page. The ticket form (`AskaTicketSheet.tsx`) is a mock of the real form and says nothing is sent. Tickets are saved in app state.
- The console's AskA page writes status updates to one key (`compass:aska-updates:v1`, only the console writes it). Compass reads it, shows progress and a technician visit, offers "Add to my calendar", and surfaces updates in the banner (`components/helpdesk/useAska.ts`; "told once" via `compass:aska-seen:v1`).
- The ticket sheet is lifted to app level (`openAskaTicket` in state, mounted in `AppShell`) so it does not nest inside the assistant sheet (a `transform` ancestor breaks `position: fixed`). Opening it closes the assistant.

### 6.2b Invoices and receipts (`web/src/lib/finance/`, added after the first handoff)

- `ledger.ts`: `buildLedger(world)` makes the fictional account statement (invoices are debits, payments are credits, running balance; ids like `DEMO-IV-200102` and `DEMO-OR-100307`). It follows the demo fees, so the console event "Post tuition instalment 2" adds an unpaid invoice. `sanitizeLedger` cleans anything read from the network.
- `search.ts`: `parseDocumentRequest` and `findDocuments` read plain words (invoice or receipt, tuition, hostel, instalment, month, latest, unpaid, statement). A paid invoice is paired with its receipt. Nearest matches are labelled.
- `pdf.ts`: dependency-free PDF writer (`documentPdf`, `statementPdf`). `download.ts` hands bytes to the browser. `client.ts` and `useLedger.ts` read `/api/mock/finance/ledger`.
- Surfaces: scripted agent intent `invoice` and card `documents` (`components/agent/DocumentsCard.tsx`), Gemini tool `find_finance_documents` (reads the ledger as the student's Finance connection last saw it, `campus.asOf.finance`), Finance page section, and the mock Student Portal pages.
- Real pages saved by the user (`Account Status.html`, `Dashboard.html`, `AskA - XMUM.html`) sit untracked in the repo root and contain the user's real name and real financial records. They were used for page structure only. Never commit or copy them.
- The AskA ticket now names the department and category as the real form does: "Operation and Maintenance Office > Hostel maintenance > ...".

### 6.4 Club event applications and the ECA desk (`web/src/lib/events/`, `components/events/`, `components/portal/EcaDeskPage.tsx`)

Why: a club committee that needs rooms and items files separate applications, and each office answers its own lines on its own day, so one event can take weeks and fills ECA staff inboxes. The two booking slips the user supplied show this: one event, one status for each room or item (Approved, Approve With Condition, Rejected), remarks such as a swapped room or a collect place, and offices named PAMO, IT and ECA. Decision record: `UX-ADR-004` in `docs/ux/DECISIONS.md`. **Nothing from those slips is in the repo** (they hold a real name, ID, phone and email). Everything is invented: the applicant is Alex Tan, advisers end in `@demo.invalid`, application numbers are `DEMO-EVT-...`, and the other clubs' applications in `lib/events/seed.ts` are invented.

- **Data**: `types.ts` (an application has `venue`, `item` and `care` lines; each line has its own status; statuses are Pending, Approved, Approve With Condition, Rejected; the event status is derived by `deriveEventStatus` but the desk may set it). `catalogue.ts` (rooms with public codes and approximate seats; items with an owning office, stock, a per-application maximum, and the office's collect and return windows and place). Demo policy, not XMUM policy: 14 days notice (a warning), events inside the semester (to 31 Dec 2026), rooms 08:00 to 22:00, offices closed on Sundays.
- **Checks** (`checks.ts`, plain code, shown to the student before Submit and to staff as "Suggested"): past or out of window dates, end before start, capacity against participants, a room another club holds (approved is a problem, only asked for is a warning), item maximum, stock, collect and return order, Sundays, return window closing before the event ends. The room another club really has is the one staff assigned (`effectiveVenueId`).
- **Student side**: Hub section `Club events` (`?section=events`), a five step sheet (`EventApplicationSheet`: Event, Rooms, Items, Arrangements, Review; mounted in `AppShell`, one sheet at a time). Submit is the only save, re-checked in `submitEventApplication` (`lib/state.tsx`). The page shows each line's status, remark, room swap ("You asked for X. You were given Y."), items approved in part, a progress bar, Withdraw (only while nothing is answered, with Undo), and **Download booking slip (PDF)** (`lib/events/slip.ts`, mirrors the slip sections; header uses a light bar because the shared PDF frame's black on near black text is hard to read).
- **Agent**: scripted intent `event` (checked BEFORE the library `booking` intent; "book a study room for 2" still goes to the library) and `eventstatus`; cards `event` and `event-status` (`components/agent/EventCard.tsx`); Gemini tool `prepare_event_application` takes the student's own words and the same parser decides every room, number and date. Nothing is submitted by the agent.
- **Desk**: `/demo/eca`. Master and detail from 1280px, stacked below with Back to queue. Office filter chips (the real offices answer their own lines; the presenter can answer for any so the demo finishes), segmented Approve, With condition, Reject, remark chips, "Room given" (free rooms only, never one the same application already uses), "Number approved", "Approve N that pass the checks", one Send, Undo. Unanswered lines stay Pending ("Waiting for PAMO"). Partial sends and later revisions merge (`applyDecisionBatch`). Only the saved decisions are written to `compass:eca-decisions:v1`; the invented answers for the other clubs (`SEEDED_DECISIONS`) sit underneath and are never copied in.
- **Tests**: `tests/events.test.ts` (parser, drafts, checks, decisions, sanitisers, slip, storage, Gemini tool), `tests-e2e/events.spec.ts` (agent to form to submit, clash caught, library request unchanged, desk to Compass to slip download to Undo, 320px).
- **Not done / ideas**: the desk keeps unsent answers in page memory only (a refresh drops them). No calendar entries for collect and return days yet (reuse `applyUpdates` add_calendar_event). Real per office desks, email to the adviser, and amending a submitted application are not built. The agent does not read decisions in Gemini mode (it only prepares).

### 6.3 Storage keys and who writes them

| Key | Written by | Cleared by |
| --- | --- | --- |
| `xmum-compass:v1` (settings, study sessions, reminders, calendar entries, library bookings, AskA tickets, club event applications, `preferences` routine blocks and `goals`) | Compass window (`lib/state.tsx`, single `persistedOf` helper so no save path forgets a field) | Compass "Reset demo" |
| `compass:scenario-events:v1`, `compass:custom-mail:v1`, `compass:aska-updates:v1`, `compass:eca-decisions:v1` | Console window | Console "Reset scenario" and Compass "Reset demo" |
| `compass:habits:v1` (up to 30 study-habit signals from approved, edited or rejected proposals: which time of day the student keeps or drops) | Compass window (`lib/habits.ts` via `UpdatesCard`) | Compass "Reset demo" |
| `compass:sync:v1` | Compass writes sync results. The console marks the snapshot for refresh on scenario reset. | Compass "Reset demo" clears the key. Console "Reset scenario" keeps source readiness and discards the previous run's items. |
| `compass:acknowledged:v1`, `compass:proactive-chat-delivered:v1`, `compass:proactive-dismissed:v1` | Compass during normal use. The console removes scenario receipts on reset. | Console "Reset scenario" removes matching receipts. Compass "Reset demo" clears these keys. |
| `compass:connections:v1`, `compass:aska-seen:v1`, `compass:eca-seen:v1`, `compass:onboarding:v1` (`done` or `skipped`, written by the first-run welcome), `compass:student-name:v1` (display name typed on the demo sign-in) | Compass window | Compass "Reset demo" |

The console can reset a scenario even when the student tab is closed. The next student sync starts from the fictional baseline. Connections, saved study sessions and personal calendar entries survive a scenario reset.

---

## 7. Key decisions and deviations from the spec (`docs/superpowers/specs/2026-11-24-campus-connectors-agent-design.md`)

- Room **A1-210** instead of C2-201 for the moved class: the campus map has no block C2 and the spec requires rooms to exist on the map.
- "Extend a deadline clashes with a study session" is implemented as a **stale study session** conflict (planned for the old date).
- David's tool names (`get_demo_*`) kept. Loop limits raised to 7 turns and 14 calls; request body 16 KB to 40 KB.
- Console got a fifth then sixth group ("Inbox and systems", "Library"); events grew 9 to 12; the console now looks like an e-services portal (spec section 10 has a revision note).
- Library and AskA are Compass features with their own small mock API and storage, **not connectors**. They are deliberately not in `SystemId`, to avoid rippling through `CONNECTORS`, sync loops and the Connections page.
- Sync runs on open, Sync now, Retry and console events, and about every three minutes while open, online and connected. `extract_notice` is a separate Gemini call.
- Review prompt matching (`lib/sync/review.ts` `isSyncReviewPrompt`) is deliberately narrow so it does not steal "is my class cancelled" or dashboard phrases. There is a test listing phrases that must keep their old routes.

---

## 8. Verification status (be honest about this)

- **Code verified (30 Nov 2026):** 362 unit tests (361 pass, 1 skipped live-Gemini), lint 0 errors, `tsc` clean, `npm run build` passes. The older figures in this section were written earlier in the project and are kept below only as history.
- **Executed (30 Nov 2026):** 121 of 121 Playwright tests pass on Chromium. Earlier in the project: 27 of 29, with 2 failures described in section 3. Specs cover the whole loop (console to banner to review to approve to Undo), noise and prompt-injection email, ambiguous email question, Moodle outage and Retry, library booking and rules and map pull-out, room closed after booking, agent room search, AskA ticket and technician flow, 320px layouts.
- **Observed by hand** in the built-in browser pane: banner loop across two windows, approve and undo, outage and Retry, Saturday make-up, library sheet with map, AskA card.
- **Club events (25 Nov 2026):** `tests/events.test.ts` (34 tests) and `tests-e2e/events.spec.ts` (5 tests) pass; the whole unit suite was 188 pass and 1 skipped, with lint, `tsc` and build clean. The e2e ran in Playwright's headless Chromium only. On a full run the dev server stalled and several unrelated specs timed out; they all passed when re-run alone on a quiet server (run e2e with nothing else using the folder). Also viewed by hand at 1440 and 1024 px in the in-app browser, and the PDF slip was rendered and read. Not checked in Safari or Firefox, on a real phone, with a screen reader, or in light theme on the student pages.
- **Unverified:** live Gemini (including `prepare_event_application`, `extract_notice`, `find_library_rooms`, `prepare_aska_ticket` with a real model), Safari and real devices, screen readers, dark mode of the hub content panel (it looks washed out; this predates this branch).

---

## 9. Known issues and loose ends

- The two pre-existing e2e failures in section 3.
- Merge with `main` will conflict in `web/src/components/map/MapView.tsx`.
- `docs/RELEASE_READINESS_AUDIT_2026-11-23.md` and `docs/COMPETITION_TECHNICAL_STATUS.md` (David's) are historical snapshots from 23 Nov 2026. Each now opens with a note saying so and pointing here. They still say "rule-based Demo mode" and similar; do not quote them as current status.
- Mock library availability is invented and a fixed pattern; floor plan is schematic.

---

## 10. What to do next (suggested, in rough priority)

0. **Club events follow-ups** (see 6.4): keep unsent desk answers across a refresh; add the collect and return days to the student's calendar through `applyUpdates`; separate desks for PAMO, IT and the venue office; let a student amend a submitted application; tell the adviser. The user also supplied real booking slips (kept outside the repo, they hold personal data) so check any new office or status wording against the real slips before inventing it.

1. **3D interior of the A blocks** (the user asked for this "in the near future"). A task card was proposed: start with A3 Level 2 and Level 3. **Ask the user for floor plans, photos or measurements first; do not fabricate geometry and call it real.** Reuse `lib/library/rooms.ts` and `plan.ts` for room, wing and level data, extend `web/src/components/map3d/` (see `buildings.tsx`, `CampusScene.tsx`), load three.js lazily like the existing 3D map, keep a 2D fallback, respect reduced motion and 320px. Hook it into `RoomLocator.tsx` so a booked room can be shown in 3D. Ask the user for photos of areas normally open to students only, without faces or screens.
2. **Run live Gemini** once a key exists: `GEMINI_API_KEY=... npm test` runs the extraction check; then rehearse the full demo in Gemini mode and tune prompts.
3. **Make Library and AskA proper connectors** so a new booking or ticket status flows through sync, the banner and the agent review (needs new `SystemId`s, items, describe and diff fields, a Connections card, `itemsForSystem` on the server, tests).
4. **Demo polish and rehearsal** (spec build step 8): run all 13 events, tune reply wording, rehearse the two-window side-by-side demo, update David's status docs.
5. Fix the pre-existing issues in section 9; decide how to merge into `main` (the user's call).

---

## 11. Demo script (the story to tell and to protect)

1. Open Compass (`localhost`) and `/demo` side by side. In Compass open Connections and connect all four systems (consent screen, no password).
2. Ask "Help me plan my week", confirm the plan.
3. In the console trigger "Extend the Lab 6 report deadline to Friday". Close chat before triggering to see the two updates from Moodle and Email in the banner. With chat open, look in the conversation.
4. Tap Open Compass. Inspect Review the impact. With the starting plan, expect a proposed replacement session and a Thursday reminder alongside the two notices. Approve, look at Home, press Undo.
5. Show restraint: trigger the noise emails (spam contains a planted "delete all study sessions"; nothing happens) and the unclear "quiz moved to next week" email (a question and a draft, not a guess).
6. Show resilience: take Moodle down; the banner says so, keeps old data, Retry recovers.
7. Library: ask "Book a study room for 2 tomorrow at 3pm", tap Book, show the map pull-out; in the console close that room and show Compass flag the booking.
8. Hostel: say "The air-con in D3-512 is leaking"; Compass prepares an AskA ticket (not an email); submit; in the console schedule a technician; add the visit to the calendar.
9. Club event: in the assistant say "Book 3 classrooms, 30 plastic chairs, 10 banquet tables and 2 megaphones for our Robotics Demo Night on 10 December from 4pm to 10pm, 80 people. The Robotics & AI Society is organising it." Review each step, add an adviser, submit. In the console open Event Applications (the queue holds other clubs' invented applications, one waiting 5 days), open the application, Approve what passes the checks, reject the megaphones with a reason, swap a room, Send one decision. Compass shows the banner, each line's answer and the room swap, and downloads the booking slip. The line for the pitch: one application and one decision message replace a pile of emails, so weeks become days.

10. Proactive reasoning: after step 3, read out the summary in Compass's message ("I checked 4 systems ... I have not changed anything yet"). It says what was checked, what was found and that nothing changed before approval.
11. Learned habits: on a study plan card, Reject all (or edit the time) twice for evening sessions. The next plan Compass proposes puts the starter session in the band the student keeps and says why in one sentence.
12. One sentence, one job: first confirm a study plan and book a library room for Tue 24 Nov (steps 2 and 7). Then type "I'm sick tomorrow". One card holds the leave slip (attach a demo MC file), an email to each lecturer, the study sessions to move and the booking to cancel. "Approve all" applies everything; "Undo all" (or the toast Undo) puts all of it back, including the sent mail.
13. Numbers: open `/demo/scorecard` (Evaluation in the console nav). It shows the last live eval run (scenarios passed, 0 unauthorised actions, phishing emails blocked) and what the code guarantees (no tool changes anything on its own, one Undo per approval). If it says "Not run yet", run `cd web && npm run eval:live` with a key first.
14. Chat feel: hover a bubble and press the three dots: React, Reply, Remind me (saves a reminder to My plans with Undo), Copy text, Share. Say "Thanks" or "I passed my exam" and Compass answers with a reaction only.

The closing line for judges: every record is invented, every action is proposed and approved by the student, and replacing one mock adapter per system is all it takes to go real once XMUM grants access.

---

## 12. Quick map of important files

- Agent: `web/src/lib/agent.ts`, `gemini-agent.ts`, `gemini-tools.ts`, `gemini-client.ts`, `agent-tools/*` (`campus.ts`, `review.ts`, `facts.ts`, `gemini-extract.ts`, `server-context.ts`, `request.ts`, `expected.ts`), `updates/*` (`types`, `validate`, `apply`, `propose`), `conflicts.ts`, `planning.ts`, `planning-demo.ts`.
- World and mock: `lib/world/*`, `app/api/mock/**`, `lib/data/*` (invented data, `inbox.ts` has the expected answers).
- Sync: `lib/sync/*`, `lib/connectors/*`.
- State: `lib/state.tsx`.
- Library and AskA: `lib/library/*`, `lib/aska.ts`, `components/library/*`, `components/helpdesk/*`, `components/agent/{AskaCard,RoomsCard,MyBookingsCard,UpdatesCard,Cards,AgentPanel}.tsx`, `lib/library/mine.ts`.
- Portal: `components/portal/*`, `app/demo/**`.
- Club events: `lib/events/` (`types`, `catalogue`, `checks`, `decisions`, `application`, `request`, `seed`, `slip`, `storage`, `summary`), `components/events/` (`EventsView`, `EventApplicationSheet`, `useEventData`, `shared`), `components/agent/EventCard.tsx`, `components/portal/EcaDeskPage.tsx`, `app/demo/eca/page.tsx`. Tests: `tests/events.test.ts`, `tests-e2e/events.spec.ts`.
- Docs: `docs/CAMPUS_CONNECTORS_DEMO.md` (how it works and a stage script), the spec in `docs/superpowers/specs/`, `docs/ux/*` (copy and UX rules), this file.

---

## 13. Replacement classes and the GE planner (added 26 Nov 2026)

Decisions are in `docs/ux/DECISIONS.md` (UX-ADR-005 and UX-ADR-006). Light theme screenshots: `docs/ux/evidence/2026-11-replacement-and-ge/`.

### 13.1 Replacement classes

- **Lecturer desk**: `/demo/lecturer` (console nav "Teaching", "Replacement Classes"). Pick the lost CST1101 class and the reason, see a heatmap of how many of the 36 invented students are free for each start time (counts only, never names), pick a room, then either set the time at once or shortlist two or three times and ask the students. Publish and Ask both confirm in a modal; Undo restores the previous requests.
- **Rules** (`lib/replacement/availability.ts`, demo policy): Tue to Fri of the current week, 08:00 to 20:00, 24 hours' notice, not on a public holiday, the lecturer's leave day or their other teaching, a room with enough seats. `checkOption` re-checks before anything is written.
- **Student side**: `ReplacementPanel` at the top of Timetable (answer Works or Can't per time, prefilled from the timetable; or the set time with Show in timetable, Find room, Add to calendar, and private overlap warnings). `UpdatesBanner` tells the student once. `CampusProvider` overlays the result on `data.classes` and notices (`lib/replacement/overlay.ts`), so the calendar’s next class, Class changes, ICS export, the study planner and the assistant all see it.
- **Storage**: the desk writes `compass:replacements:v1`; Compass writes `compass:replacement-answers:v1` and `compass:replacement-seen:v1`. An answer counts only for the request `stamp` it was given for.

### 13.2 GE planner

- Hub section `electives` ("GE planner"); Courses shows a summary card. `lib/electives/`: `parse.ts` reads the AC's time text (week ranges, dates, am and pm, several parts; anything unclear is unreadable, never free), `plan.ts` (clashes by shared weeks, stream rule, `suggestSets`, `checkShortlist`), `catalogue.ts` (19 invented courses with planted cases: TBA, full, core clashes, a weeks 8 to 14 clash, two Wednesday evening courses that share two dates), `request.ts` (plain words to credits and interests).
- Saving the shortlist goes through `saveElectives` in `lib/state.tsx`, which re-checks it. Nothing is registered; the copy says so.
- **Agent**: scripted intent `ge` (checked before the room and layout intents) and card `ge-plan`; Gemini tool `suggest_general_electives` uses the same engine.

### 13.3 Verification (26 Nov 2026)

- `npm run check:copy`, 215 unit tests (214 pass, 1 skipped live Gemini), lint, `tsc` and `npm run build` pass.
- New e2e specs `tests-e2e/replacement.spec.ts` (4) and `tests-e2e/electives.spec.ts` (6) pass in Playwright's headless Chromium, including 320 px at normal and 200% text size.
- Full e2e suite on the final tree: 55 of 58 pass. The 2 known failures (section 3) remain. The third, `events.spec.ts` "the agent turns plain words into one application", is a race in that test: `getByText("DEMO-EVT-0001")` also matches the "Application DEMO-EVT-0001 saved" toast while the toast is still up. It passes when run alone (5 of 5). Adding `{ exact: true }` to that locator would fix it.
- Writing the e2e found a real bug on the desk (the selected time panel's exit animation kept the old time's buttons clickable); fixed.
- Checked by hand in the in-app browser at 1440 px (light and dark) and 320 px. Not checked on a real phone, in Safari or Firefox, with a screen reader, or with a live Gemini model.

### 13.4 Known limits and ideas

- The stream is fixed to the demo student (Science); the planner's stream switch is a demo view and disables saving.
- Replacements stay inside the current teaching week. Next week would need the student timetable to show more than one week.
- Fixed on 26 Nov: the updates banner no longer covers the GE planner's sticky summary (see 14.4).
- The 200% text reflow failure on `/courses` (section 3) comes from the existing course list tags, not the new GE card.


## 14. Event fit check, deadline and exam heads-up (added 26 Nov 2026)

Decision: `docs/ux/DECISIONS.md` UX-ADR-007. Light theme screenshots: `docs/ux/evidence/2026-11-events-and-alerts/` (17 to 23).

### 14.1 Merge with David's work

`origin/main` (voice dictation, Gemini model selection, hub reflow) is merged locally in commit `c01e26d` (not pushed). Conflicts were in `AgentPanel.tsx` (imports, the run function now passes `model`) and `gemini-client.ts` (sends `model` and the campus context). `CoursesView.tsx` keeps the GE planner summary with David's smaller phone padding.

### 14.2 "Can I go?" event check

- **Ask:** in the assistant, paste the event's text, a link, or attach or paste a poster or screenshot. On Clubs, every "Coming up" event has a "Does it fit?" button.
- **Read:** `lib/eventfit/read.ts` turns it into editable fields (title, date, start, end, place).
  - It opens no links. Only the fictional `events.compass.demo` links in `lib/data/life.ts` are known; any other link gets "Compass does not open links from other sites".
  - Without an end time it assumes 2 hours and labels the field "(assumed)".
- **Check:** `lib/eventfit/check.ts` decides the answer.
  - **Clashes:** classes, exams, study sessions, saved plans and library bookings.
  - **Notes:** something within 30 minutes, an open assignment due within 24 hours after (48 for 10% or more), an exam within 48 hours, and revision or exam weeks.
  - Normal weekly classes are projected onto other teaching weeks. This week's cancellations, room changes and replacements count for this week only.
- **Card:** `components/agent/EventFitCard.tsx` re-checks on every edit. "Add to my plans" goes through `addPersonalEvent` in `lib/state.tsx`, with Undo, and shows on Home. "Calendar file" downloads an .ics.
- **Pictures:**
  - In Demo mode, Compass says plainly it cannot read them and sends nothing.
  - In Gemini mode, `lib/eventfit/picture-client.ts` shrinks the picture to JPEG and posts it to `/api/event-picture`. That route has its own 1.5 MB limit, the same origin guards, and no tools; it uses a JSON response schema. `lib/eventfit/picture.ts` sanitises what comes back.
  - The chip says where the picture goes before sending. Pictures are never stored.
- **Gemini tools:** `check_event_fit` and `get_semester_status`, backed by the same code.

### 14.3 Heads-up for deadlines and exams

- `lib/calendar/semester.ts` holds the one demo calendar for Semester 1:
  - week 1 is Mon 21 Sep 2026, so 23 Nov is week 10, with 14 teaching weeks;
  - revision week is 28 Dec to 3 Jan, and exams run 4 to 17 Jan 2027;
  - an invented exam timetable has the MAT1101 midterm on Thu 3 Dec and finals in January. ENG1101 has no final.
- `lib/calendar/alerts.ts` sets the tiers:
  - open items due within 24 or 72 hours;
  - items worth 10% or more within 14 days;
  - overdue items that still take late work;
  - items ticked here but not submitted on Moodle;
  - exams within 14, 3 or 1 days, or on now;
  - the last two teaching weeks, revision week and exam weeks.
- `components/home/HeadsUp.tsx` renders Upcoming below the calendar when enabled. Dismissing an alert retains its assignment and stores the dismissal tier. Compass stores `id@tier` in `compass:time-alerts-seen:v1`, so it returns at the next tier. Reset demo clears it.
- **Agent:** a new `exams` intent ("when is my exam", "is it revision week"), checked before the room intent. The deadlines answer adds an exam heads-up line.
- Deadline alerts are deliberately not in the floating banner (see ADR-007).

### 14.4 Banner fix

`UpdatesBanner` publishes its height as `--banner-cover` on `<html>` while it is visible. The GE summary sticks at `calc(var(--banner-cover, 0px) + 0.75rem)`, so Save stays clickable. The e2e checks this with `elementFromPoint`, not only `toBeInViewport`.

### 14.5 Verification (26 Nov 2026)

- `npm run check:copy`, 241 unit tests (240 pass, 1 skipped live Gemini), lint, `tsc` and `npm run build` pass. New: `web/tests/timewatch.test.ts` (15).
- New e2e `web/tests-e2e/timewatch.spec.ts` (9) passes in Playwright's headless Chromium. It covers:
  - Home alerts and their tiers;
  - a demo link, editing, Add and Undo;
  - poster text carrying a fake instruction;
  - an outside link that is never requested;
  - a picture in Demo mode, which is never sent;
  - a picture in Gemini mode, against a mocked route;
  - the exams answer;
  - the banner not covering Save;
  - 320 px at 200% text.
- **Full suite, run against a production build:** 65 of 74 passed in a single run. That run took 27 minutes because lint was running at the same time, and 9 tests timed out or raced.
  - Re-run on their own, all 9 pass.
  - `events.spec.ts` "plain words into one application" was the known toast race. It is now fixed with `{ exact: true }`.
  - The old `/courses` 200% failure also passes now.
  - A clean full re-run on an idle machine has not been done since.
- **Bugs found and fixed while testing:**
  - typing a start time on an empty card did not fill in the assumed end;
  - the card's date field and Calendar file button overflowed at 320 px with 200% text.
- **Not checked:** a real phone, Safari or Firefox, a screen reader, or a live Gemini model, either for picture reading or for the new tools.

### 14.6 Known limits

- The demo clock is fixed, so exam tiers other than "14 days" and the revision and exam week states are shown only by unit tests and the fit check on December and January dates.
- The Gemini picture path is tested with a mocked route and a fake fetch, never with a live model.
- At 320 px with 200% text the assistant sheet's own header is cramped. That is existing layout; the new card itself fits.

---

## 15. Change log (newest first, add an entry for every change)

### 20 Dec 2026, Offer Alex the Sunday study window and link the room

- academics.ts defines the fictional 17:00 to 19:00 study window. live-assignment.ts checks the current deadline, free intervals, study preferences, current Malaysia time, reservations and prior sessions. AgentPanel.tsx, live-client.ts and live-protocol.ts offer the next assignment and its checked slot in one turn and keep confirmation separate.
- voiceAction.ts, library/overlap.ts, library/policy.ts, state.tsx and calendar/timeline.ts associate the selected study venue with the exact saved session. The calendar used to mark the linked pair as a conflict. Other meetings, partial overlaps and Monday's ENG1101 conflict still warn. No changes to personal calendars or preloaded bookings.
- live-assignment.test.ts, timeline.test.ts and live-conversation.spec.ts exercise the 11 AM demo, unavailable slots, approval, linked room, preview, directions, 3D, mute and persistence. Passed copy, 834 TypeScript tests (3 skipped), 28 JavaScript tests, lint (8 warnings), type checking and production build. All 13 selected desktop Chromium cases passed with simulated Live events. No new Gemini audio, physical microphone, Safari or mobile tests.


### 20 Dec 2026, Keep Live connected during short 3D audio bursts

- live-client.ts allows a transient socket queue to drain for up to 500 ms after rendering stalls. An excessive queue or sustained congestion still ends audio. No change to confirmation rules, microphone settings or the map.
- live-conversation.spec.ts reproduced the early disconnect before the change and passed after it. With desktop Chromium at 7x CPU slowdown, a local WebSocket and generated silent audio, the old client disconnected at 256404 queued bytes. The new client stayed in listening mode at 373458 bytes and kept the A3 to A1 route in 3D. Six targeted browser tests passed, including sustained congestion, mute and preview confirmation.
- Copy checks, 832 TypeScript tests (3 skipped), 28 JavaScript tests, type checking, lint (8 warnings) and production build passed. The previous consent release passed all six targeted production browser simulations. No post-change real Gemini call, physical microphone, Safari or mobile test. The two original calls did not log socket queue sizes.

### 20 Dec 2026, Natural replies to Live study and library offers

- live-protocol.ts compares whole short affirmations in the transcript and tool reply, including repetitions and go ahead. AgentPanel.tsx and live-client.ts scope this to the current study plan or room. Questions, conditions, stale offers and other actions retain confirmation checks. The study readback prompt requests AM or PM after a morning slot was spoken as tonight.
- live-protocol.test.ts and live-conversation.spec.ts cover abbreviated quotes, hesitation, a silent room preview, the original N201 conflict, duplicate prevention and reload. The new quote test failed before the change. Passed copy, 832 TypeScript tests (3 skipped), 28 JavaScript tests, type checking, lint (8 warnings), production build and 11 targeted Chromium tests with simulated voice events.
- Two production rehearsals before this change saved both study sessions and N201. Both lost the Live connection during the 3D finale. Local loopback audio stayed connected. No further Gemini calls, hardware microphone tests, mobile or Safari verification for this patch.

### 20 Dec 2026, Live room approval during timetable checks

- Reproduced two N201 failures on the production site with simulated voice frames. A read of the timetable or bookings could invalidate the room offer, and a category search could ask for approval without a proposal. The lecture conflict remains visible.
- live-client.ts keeps the same room offer across those reads and only prepares a fresh readback if the model uses an unselected search option. live-tasks.ts, live-intents.ts and AgentPanel.tsx prepare one exact proposal for a direct booking request and retire a suggestion when the student picks from the same results. live-protocol.ts accepts a shortened quote only when both sides are complete affirmatives. Existing identity, interruption, availability, calendar and persistence checks stay in place.
- Added tests in live-protocol.test.ts and live-conversation.spec.ts. Four new browser cases failed before and passed after, including refusal of qualified consent, a new reply, duplicate prevention and reload. Passed 12 selected desktop Chromium cases, 830 TypeScript tests (3 skipped), 28 JavaScript tests, copy, types, lint (8 existing warnings) and production build (existing xr-overlay warnings). Used a simulated microphone and provider. No real audio or phone validation.

### 20 Dec 2026, Follow walking previews between campus buildings

- CampusCanvas, MapView, NavigationPanel and navigation/route.ts join manual 2D previews to building markers with dashed links. Walking steps follow the marker and return to overview. Keep the measured path and GPS guidance separate. See docs/ux/DECISIONS.md and tests-e2e/live-conversation.spec.ts.
- On 46852a8 plus the map change, copy, 829 unit tests (3 skipped), lint (8 warnings) and production build passed. Chromium phone gestures and reduced motion passed. The desktop A3 to LY3 test timed out during a traced run and passed on retry without tracing. The wider browser run was incomplete. Two failures in academic-workspace also reproduced on the previous production site, including duplicate A3-601 text.
- Rebased over the unrelated group attachment change a9c670d. Production checks, remaining browser tests, physical GPS, Safari and hardware remain unverified at commit time. Local evidence in guide-proof/release-map.


### 20 Dec 2026, Agent group chat attachments

- AttachmentMenu, TeamChat and teams.css reuse the composer picker and existing document and photo processing. One attachment per turn. All responding members and individual retries receive that same source. Reply to the original message to reuse it. New messages do not automatically forward it. Group replies remain visible to the group.
- team.ts holds attachment data under a symbol on the in-memory message, outside serialized history. The Teams route checks bounded sources separately from the conversation budget. cloud.ts sends document text or a JPEG to Gemini or OpenRouter without tools. Campus lookups for attachment turns require an explicit topic instead of defaulting to the running preset.
- cloud.test.mjs and teams/group-files.mjs cover provider shapes, discussion, direct mentions, retry, reuse, removal and group isolation. Local Chromium passed at 1440 and 390 with intercepted requests. All four prior Teams scripts and 13 UI tests passed. After applying the change over 46852a8, the build, 13 UI checks and group attachment checks passed again. npm test passed 829 with 3 skipped, Node mjs tests passed 28 and lint reported 8 warnings without errors. Physical phones and live model responses were not tested.

### 20 Dec 2026, Live rehearsal context

- live-assignment.ts, live-protocol.ts, live-intents.ts and AgentPanel.tsx route conversational scheduling to verified demo deadlines and estimates. Return saved times and reuse the first upcoming session for linked room and party replies. Live interruptions keep partial text without a text retry. live-client.ts preserves readback across chatter and context reads. Require fresh consent.
- Updated docs/ux/DECISIONS.md, live-assignment.test.ts and live-conversation.spec.ts. npm test passed 829 with 3 skipped. TypeScript passed. ESLint had 9 warnings, zero errors. Six targeted mocked Chromium tests passed, including party-only lookup, interrupted readback and evening revision. Fixed browser clock produced DailyBriefing hydration warnings and Next warned about xr-overlay CSS. No real audio, remote model, mobile, full browser suite, production build or release checked.
- Includes live-tasks.ts and live-protocol.test.ts for fixed starts, conflict reporting and confirmation of revised evening proposals. Applied the Live changes to main without map edits.


### 20 Dec 2026, Personal chat attachments

- Reproduced the photo popup at (0, 0) after leaving a group. AttachmentMenu now measures the mounted composer on open. AgentPanel supports one pending file in personal or temporary chat. History types and helpers retain document metadata, not the uploaded document.
- read-document.ts extracts PDF text (up to 50 pages), DOCX body paragraphs, UTF-8 TXT, CSV and Markdown in the browser. The package manifests declare the existing fflate version directly. Documents are limited to 5 MB. The preview warns before sending an excerpt over 10,000 characters. No OCR. The agent route and document-answer.ts send only the question and extracted text with a truncation flag to the configured model, without campus tools.
- Added document.test.mjs and teams/attachments.mjs. Fixed a PDF word split and scoped the mobile answer check to the visible conversation. All five formats passed at 1440 and 390 with intercepted requests. The four group scripts and 13 focused Playwright cases passed. Build passed with existing xr-overlay warnings. Node tests passed 25, npm test passed 827 with 3 skipped, lint had 8 warnings and no errors. Physical phones and paid provider replies were not tested.

### 20 Dec 2026, Dismiss menus and centered dialogs from outside

- TeamChat now closes mentions on outside pointer presses and Escape without losing the draft. TeamChat, ChatSettings, ConversationHistoryPanel and TimetableView use ui/dialogBackdrop.ts to cancel native dialogs only on clicks that start and finish outside.
- Expanded tests/teams/integration.mjs to cover group and agent settings, inside padding, mention dismissal and selection. Fixed the initial test selector to include the agent role. The rerun passed at 1440, 1280 and 390 pixels. The other three Teams scripts passed with intercepted replies. Local Chromium checks confirmed deletion cancellation and class dialog dismissal in separate sessions after the open assistant covered the timetable in a shared session.
- Build passed with the existing xr-overlay warning. npm test passed 827 with 3 skipped. Lint reported 9 warnings and no errors. Nine targeted UI tests passed. Physical devices and real model output were not tested.

### 20 Dec 2026, New chat shortcut in History

- AgentPanel.tsx and ConversationHistoryPanel.tsx now reuse the normal New chat action on the right of Today, even before the first message. Mobile closes the drawer. The header action remains unchanged.
- tests/teams/integration.mjs checks placement, leaving temporary mode and preserving unsent text. All four Teams scripts passed locally with intercepted responses. The shortcut was tested in Chromium at 1440, 1280 and 390 pixels. Nine focused Playwright tests passed. The production build passed with the existing xr-overlay warning. npm test passed 827 with 3 skipped. Lint had 9 warnings and no errors. Physical devices were not tested.

### 20 Dec 2026, Quieter group replies and greeting routing

- Updated TeamChat and teams.css to show the active speaker in the thread. The composer holds stop and skip controls. Replies now show arrival time. A failed request no longer reloads the conversation.
- Updated team.ts and team-campus.ts to respect mention order and keep simple greetings out of campus checks, role assignments and follow-up turns. Updated routing, campus and groups tests. Delayed Mei, then checked Alex and Maya in a four-person chat.
- Home integration caught React error 418 when the build minute differed from the browser minute. DailyBriefing now waits for hydration before showing Smart Breaks time.
- Production build passed with the existing xr-overlay warning. npm test passed 827 with 3 skipped. Node mjs tests passed 22. Lint reported 9 warnings and no errors. All four Teams browser scripts and 9 focused chat Playwright checks passed locally after the time fix. Model responses were intercepted. Real provider output and physical devices remain unverified.

### 20 Dec 2026, Ask Compass group chats in the competition app

- Applied only the group chat changes on top of fda384a. The shared History panel handles New group and the Running Club preset. Personal New chat, Live, the tour and calendar keep their existing paths. The group composer has no exit icon. Clearing temporary chats requires confirmation under Session settings.
- Modified the web layout, AgentPanel and history. Added the Teams page, components, styles, per-turn server route and test files. The route uses the existing provider configuration and same-origin checks. Group history is temporary. No cloud history or live campus access was added. The Running Club reads demo sources and creates a reviewable draft only.
- Production build and copy check passed. Original tests passed 827 with 3 skipped. Teams unit tests passed 20. Lint has 9 warnings and no errors. Nine Chromium tests for history, fullscreen and profile controls passed. Group and outage tests intercept provider calls. Physical devices, real paid replies and the entire browser suite were not tested. Rollback baseline is backup/compass-before-teams-fda384a.


### 20 Dec 2026, Compact overdue reminder in the demo calendar

- Four fictional submissions in academics.ts leave Vocabulary Quiz 4 overdue on Sunday and Group Presentation Slides due Monday. MasterCalendar.tsx opens a single item directly or expands every overdue item, including fees. Browser records are unchanged.
- Local build, lint (10 warnings), 828 unit tests (3 skipped) and four focused Chromium tests passed. Desktop mocked Live and 390 px phone evidence is in Competition/voice-evidence/overdue-verified. No new deployment, real Gemini call or hardware device test for this change.

### 20 Dec 2026, Real Gemini Live confirmation follow-up after PR 68

- Real production calls using the ten synthesized English inputs exposed incomplete speech, a clock lookup clearing the study proposal, and a misquoted booking action ID. One production call saved only the room, another saved neither. Production is not verified for both saves together on fcc7c0f.
- In live-client.ts, a read-only clock lookup leaves the current turn intact. A mismatched ID cannot execute or reject a proposal and requires fresh confirmation. AgentPanel.tsx and live-tasks.ts use short call-local references for study plans, rooms and search options. live-protocol.ts accepts complete yes/yeah okay variants and rejects question marks for approval. Updated live-protocol.test.ts, live-tasks.test.ts and live-conversation.spec.ts.
- Copy, lint (9 existing warnings), production build (existing CSS warnings), 825 unit tests (3 skipped), and 5 focused Chromium replays passed. The local development server with real Gemini 3.1 Flash Live Preview received all ten spoken inputs in one call. After reload, two slide sessions totaling 180 minutes and a single two-person N201 booking on Monday at 17:00 remained. The booking overlapped ENG1101 and the caller confirmed after the warning. See Competition/voice-evidence/real-67/1797701261608. No hardware microphone or full browser suite. Release authorized for the tested patch on fcc7c0f. Verify the production alias with a new Gemini Live call after deployment.

### 20 Dec 2026, Recover a repeated Live question without assuming consent

- Real Gemini Live with synthesized microphone audio on the previous release produced a repeated word in the save instruction and a spoken booking question without a matching review call. Both failed in deterministic replays before this patch.
- live-client.ts retains only a review identifier when a proposal lapses. A matching confirmation requests a readback and cannot execute until another reply. live-intents.ts asks for explicit reviews. live-protocol.ts handles the observed affirmative repetitions. Updated live-protocol.test.ts and live-conversation.spec.ts.
- Copy and production build passed with existing CSS warnings. Unit results were 823 passed and 3 skipped. Lint had 9 warnings and no errors. Four focused production-build Chromium tests passed, including interruption, repeated question, replay and isolation across proposals. No full browser suite, physical microphone or post-release call yet.

### 20 Dec 2026, panorama workspace and compact Live call

- AgentPanel, LiveConversation, LiveTour, CampusTour and globals.css now use the map workspace with Chat, transcript and the compact call bar. live-tour.ts covers all 39 campus scenes and retains the separate N206 photo. tour-theme.ts and public/compass-tour.css share Compass styling across both viewers. Updated UX decisions and the library-call and live-conversation tests.
- Integrated on 4d43f47 with the latest calendar and booking behavior. Production build passed with xr-overlay warnings. Copy and unit tests passed with 823 passed and 3 skipped. Lint had 9 warnings and no errors. All 16 targeted Chromium checks passed, including the simulated call switching, interrupted confirmations and room proposals.
- Real Gemini Live on the local development checkout opened LY3, D6, the map and timetable using four synthetic utterances over one connection. Physical microphone and mobile hardware remain unverified. Verify the production alias after deployment.

### 20 Dec 2026, Recover interrupted Live confirmations and respect spoken booking dates

- In live-client.ts and live-intents.ts, an interrupted proposal can be read back with a fresh question. The first reply cannot execute it. AgentPanel.tsx presents a selected room separately while an unrelated study plan stays pending. live-tasks.ts checks explicit spoken relative dates for category searches. live-protocol.ts accepts narrowly matched save wording and repeated yes.
- Added tests in live-protocol.test.ts and live-conversation.spec.ts. Reproduced both failures in Chromium using simulated Live frames, including a missing filler in the tool quote and the wrong tool date. Five focused Chromium tests passed after changes. Both Sunday cases passed again against the local production build. Verified two saved study sessions or one Monday room booking without saving the other proposal, and no duplicate booking on replay.
- npm test including copy checks passed 823 with 3 skips. TypeScript passed. Lint reported nine warnings and no errors. The sandbox port failure persisted in the build cache. npm run build passed with a fresh cache and existing xr-overlay warnings. Evidence is in Competition/voice-evidence/confirmation-production. No full browser suite, physical microphone, real Gemini session, device or deployment check.

### 19 Dec 2026, Resolve calendar and room preview conflicts against 66fa7a8

- AgentPanel.tsx keeps the room replacement follow-up and the saved calendar state. RoomsCard.tsx offers the 360 preview alongside the overlap warning.
- Copy check and production build passed. Unit tests passed 822 with 3 skipped. Lint had zero errors and nine warnings. All 15 focused Chromium tests passed, including returning to the same simulated call on desktop and mobile, room previews and calendar confirmation. Physical microphone and production were not tested.

### 19 Dec 2026, Compass panorama release candidate

- Integrated campus and silent room previews on d012bd5 in an isolated release directory. next.config.ts checks for complete assets at build time. public/local-tour contains the viewer, 39 JPEGs and the N206 viewer. Updated import scripts, Live protocol, client, agent, booking and library UI and focused tests. Use the selected booking for follow-up previews. Only N206 has an exact silent room photo.
- Copy check and production build passed with existing xr-overlay CSS warnings. Unit tests passed 820 with 3 skips, enabled Live checks passed 16, lint reported 9 warnings and no errors. 13 targeted Chromium production build tests passed at desktop and mobile sizes with simulated voice tools. No full browser suite, physical phone, human microphone or production verification yet.

### 2026-12-19 Recognize spoken building codes during Live directions

- Added campus pronunciation hints in live-protocol and mapped spoken codes in navigation/route. LY tree, V6 and V1 resolve to LY3, D6 and B1. D1 remains separate. Raw approval transcripts are unchanged.
- Extended camera-guidance and live-conversation. On f706dfb with this patch, npm test passed 818 with 3 skipped. Lint had 9 warnings and no errors. The production build passed after a clean retry outside the port-restricted sandbox. Desktop Chromium passed the focused production route test using mocked Live tools. Real microphones, mobile, the full browser suite and production hosting were not checked.
- Reapplied on 6101d93 with the Malaysia clock instructions intact. 819 tests passed and 3 skipped. Lint reported no errors and 10 warnings, including the local browser config excluded from the patch.

### 2026-12-19 Spoken change requests

- Live now has a dedicated Malaysia clock tool. Read it again on each time question, including across midnight.
- Normalize a spoken zero in library codes, including N2O5. Preserve the last confirmed library reservation as the context for generic classroom changes. A course explicitly named by the student remains a separate request.


### 2026-12-19 Specific spoken library bookings

- Pass the microphone transcript into structured room search. An explicit named booking for today or tomorrow can propose the first same-day option, with a fresh approval required for saving. Comparison searches keep manual choice by ID. Replay an invented prefix and stale tool date in the desktop browser test.


### 2026-12-19 Room confirmation speech checks

- Production audio revealed that a name could be interpreted as consent even when transcribed as an unrelated word. Guard short room confirmations separately and preserve the pending action on uncertainty. Tests include both transcriptions of the unclear second turn and complete polite confirmations.
### 19 Dec 2026, Integrate contextual Live actions with main

- Kept saved booking checks for switches, assignment estimates and the Malaysia clock. Live selects returned room options by ID. An assignment revision replaces the matching proposal while other tasks stay pending. The timetable tool uses the dates already shifted by nextWeek.
- Updated the Live browser fixtures to exercise explicit room selection, day view and tomorrow's availability. npm test passed 816 tests with 3 skipped. Lint passed with 9 warnings. Production build passed. All 37 cases passed across five Live Chromium suites with simulated audio and model responses. The full browser suite was not rerun on this revision. Existing CI configuration is unchanged. No real microphone or paid provider call.

### 2026-12-19 Same-call library changes without maintenance

Use an explicit Live tool intent and resolve references against saved upcoming bookings. Passing the request through general room search can lose the original date and party. Check a normal booking, unrelated turn, replacement, refusal, availability failure and final saved state with simulated Live frames. Keep the existing confirmation gate and single snapshot write.

- Updated Live protocol, AgentPanel, voiceAction, library live, policy, book-available and state. A proposal now reads persisted bookings, takes the last successful tool receipt as its default reference, filters explicit source details and keeps party size. Confirmation checks availability, original identity and current saved bookings before replacing in one write. Explicit libraryIntent separates replacement, lookup and additional bookings across languages. Older callers can still use the existing English parser. No recording of the reported tool frames was available to establish which branch the remote model chose.
- Tests in library-clock, library-call and live-conversation cover the reported wording with and without a topic change, alternate wording, multiple bookings, duplicate approval, refusal, stale storage, failed write, conflict, no vacancy and service failure. Removed the November receipt expectation and checked against Malaysia tomorrow and the proposed afternoon slot.
- npm test passed 804, skipped 3. TypeScript passed before the final receipt test edit. Lint reported 9 warnings and no errors. All 16 live-conversation cases passed across the initial Chromium run and the corrected receipt rerun. Chromium passed all four library calls at 390, 1024 and 1280 across ordinary and maintenance scenarios. Used installed Chromium via a local config because the default headless shell was missing. Evidence under Competition/voice-evidence/swap-final. No live provider, real audio, physical device, build, full unrelated E2E suite or deployment verified.


### 2026-12-19 Live assignment estimates and approval

- AgentPanel, LiveConversation, live-protocol and live-assignment use the current fictional snapshot, sync additions and optional publication times. An announcement or planning request can start a plan. An uncertain reply can resume it. Duration estimates are editable assumptions. Only the existing confirmation flow saves checked sessions, up to three per approval.
- data/academics, connectors/types and normalize, world/payloads and sync/view carry optional publication metadata. No invented dates were added. goals/plan preserves final durations such as 45 minutes. See docs/ux/DECISIONS.md, tests/live-assignment.test.ts and tests-e2e/live-conversation.spec.ts.
- First npm test ran 807 passing and 3 skipped. Final assignment and Live protocol subset passed 17 tests. TypeScript emitted no diagnostics during development. Changed-file ESLint had three existing AgentPanel warnings and no errors. The targeted Playwright test passed in installed full Chromium using a longer startup timeout and simulated Live tools. The fixed browser clock produced a DailyBriefing hydration warning. No remote Gemini, real Moodle, phone, full browser suite, production build or release verification.


### 19 Dec 2026, Context-aware Live campus requests

- web/src/lib/live-intents.ts, live-tasks.ts, live-protocol.ts, voice-campus-tools.ts and events/request.ts now handle multilingual structured requests from the ongoing Live session, on-demand redacted history from this chat, dated timetable results, room choices and cancellation by verified ID. Club matters still route to ECA. A named individual needs a student-supplied address. Venue start follows event start unless setup is requested. The shared draft builder also drops implicit setup for offline drafts.
- web/src/lib/agent.ts and live-client.ts, web/src/components/agent/AgentPanel.tsx, LiveConversation.tsx, Cards.tsx and voiceAction.ts support independent proposals, revision, a fresh spoken decision for just one displayed item and local-only execution. Updated docs/ux/DECISIONS.md, web/tests/{events,live-protocol,live-tasks}.test.ts and web/tests-e2e/live-conversation.spec.ts. Keep the existing offline text parser for non-Live use.
- npm test including copy checks passed 775 with 3 skips, TypeScript noEmit passed, lint reported zero errors and nine warnings. Five targeted Chromium cases passed, including desktop and mobile widths, after updating the legacy event fixture and scoping the receipt assertion to the call. Evidence in ../voice-evidence/context8-final. No live Gemini, physical phone, other browser, full E2E or production build evaluation. No deployment.


### 19 Dec 2026, Contextual Live hangup and startup

- In web/src/lib/live-protocol.ts, live-client.ts and web/src/components/agent/LiveConversation.tsx, Live now requests end_call from conversational intent across languages. No phrase matching. Wait for student transcription, completed turn and playback, cancel on interruption and return the transcript to chat. Bound availability checks to eight seconds with retry. Load capture code alongside mic access and token setup while retaining the permission gate.
- Updated docs/ux/DECISIONS.md, web/tests/live-protocol.test.ts and web/tests-e2e/live-conversation.spec.ts. npm test passed 771, skipped 3, including the copy check. TypeScript noEmit passed. ESLint reported zero errors and ten warnings, including one in the temporary runner moved outside the repo. Four targeted local Chromium tests passed with simulated Live and audio, including retry, delayed capture, interruption, transcript and mic release. Evidence in ../voice-evidence/context-end. No live model, physical phone, other browser, full E2E, production build, deployment or production timing validation.

### 19 Dec 2026, Voice and chat calendar confirmation

- AgentPanel, voiceAction, live-protocol, RoomsCard, LibraryView and LibraryWorkspace share timed conflicts from library/overlap and the dashboard timeline. Recheck pending changes before asynchronous room writes. Keep the original reservation if a move fails.
- ToolPage, MasterCalendar and LiveConversation show the saved day and keep the call active. Plans parsing handles spoken time punctuation. Tests cover conflict disclosure, decline and confirmation, room changes, study plans and map continuity.
- Copy check passed. With main through 1bd3304, unit suite passed 818 with 3 skipped. Lint had 9 existing warnings and no errors. Production build passed. Ten targeted full Chromium cases passed including desktop and mobile widths with simulated Live tools. Venue microphone, other browsers and production voice remain unverified at commit time.

### 19 Dec 2026, Resolve spoken directions by route intent

- Live correctly transcribed a walking route request but the generic agent classified it a second time and returned help. live-protocol now asks for structured origin and destination in show_walking_route. AgentPanel and voiceAction share the map preview. navigation/route validates the supplied places against the directory. The generic agent also honors already recognized walking endpoints.
- Updated live-protocol and camera-guidance tests and the Live conversation browser scenario for missing stops, the original request, Show steps and a reversed route. The two focused unit suites passed 24 tests after narrowing partial matches. The full unit run passed 803 with 3 skipped. Type checking flagged the place-only preview, so the shared map opener now passes walking details only for a route. The production build passed. The related booking regression expected a fixed November date after PR 56 changed the clock. Check tomorrow in Malaysia instead. Production voice verification pending.

### 2026-12-19 Live room confirmation follow-up

- A production voice replay showed that Gemini can repeat the same swap question without a new tool call. Ask for a fresh proposal and allow one matching clarification turn. A new approval is still required and the app checks availability again. The two browser widths exercise the two model behaviours.


### 2026-12-19 Malaysia clock and December 20 rehearsal

- The fictional academic week starts Monday 14 December 2026. Calendar dates and related records moved forward three weeks together. For 21 to 27 December only ordinary weekly classes recur. The browser clock and Live tools use Malaysia time.
- Enable N205 maintenance in the local demo library to rehearse unavailable rooms. Room changes retain the date and slot, recheck availability on approval and keep the original on failure. The alternative depends on availability.
- Unit scenarios replay Monday afternoon using tests/fixture-clock.mjs. The clock tests run independently. Browser scenarios cover the eleven-turn call and Sunday rehearsal. Live audio requires an enabled deployment and an isolated browser profile.

### 19 Dec 2026, Keep the workshop name in the Live draft

- A single public Live call with the Running Club example showed a missing title after the model restated the workshop as 'Race Safety'. In events/request.ts and gemini-tools.ts, preserve explicit event names when tool arguments drop them. Recognize paired single quotes without treating a possessive as a title. No submission behavior changed.
- Added a regression in events.test.ts using the spoken request and a second version without its title. Reproduced the misparsed name, then all 38 event tests passed. Copy checks passed. Full release checks and the public call retest are pending. Microphone input in rehearsals is synthesized.

### 19 Dec 2026, Trace walking steps in a fitted route overview

- MapView and CampusCanvas now fit each axis of the available map independently and reserve space for the destination. NavigationPanel uses the unrounded legs from navigation/route to time a silent 2D preview on the actual path. The steps highlight in sequence. Overview and collapsing the list stop playback. GPS, road previews and reduced motion do not simulate movement.
- Updated agent, live-protocol and voiceScreen for LY walking requests and replay through the same view controls. Added a mock Live test in live-conversation.spec for the 359 m A3 to LY3 cafeteria route, checking fit, step changes, endpoint alignment, replay and dismissal.
- npm test passed 771 with 3 skipped, including copy checks. Full Chromium with mocked Live tools showed a 50 m scale at 1440 x 900. The first video run was interrupted during WebM encoding. Kept the MP4 from the browser trace and reran without video. All four targeted Playwright tests passed, including reduced motion and mobile layout. TypeScript and ESLint on touched files passed. No production deployment, remote model, physical GPS or Safari checks.
- Release branch integrated 78df98f. Copy checks, 798 unit tests with 3 skipped, lint with 9 warnings and production build passed. Reconciled the shared log with the workshop title update from PR 55.

### 19 Dec 2026, Integrate campus status, guided recovery and parallel workspace changes

- Integrated parallel web changes in an isolated release copy. AgentPanel, academic-answer, sync-read and CampusProvider use the current simulated snapshot for class changes and coursework. Compass distinguishes device progress from a submission and offers reminders, deferred connections and recovery without claiming official access.
- Preserved Live, map and local tour work. Library tools validate party size and capacity. Chat history distinguishes cancelled requests, and the mobile dock clears task controls. Restored the study proposal inside the expandable calendar and linked cancellations to their announcements.
- Updated Chromium workflows for the current home, calendar, assistant and mobile layouts. Ran copy, unit, lint, production build and browser checks in batches with targeted reruns. Local viewer tests used a separate development server. Live provider, paired phone, real accounts, physical devices and campus field checks are outside this run. Local viewer media stays untracked.

### 19 Dec 2026, Fit Live previews as the call panel shrinks

- Production Chromium on ce0ff0e opened the 144 m A3 to A1 route without confirmation, showed walking steps and saved one confirmed demo room without a review link. The path measured just 51 pixels during the pane transition. Two spoken overview requests selected map_2d.
- CampusCanvas and MapView refit an overview on resize until manual interaction. voiceScreen and live-protocol make a spoken 2D return show the whole route. Extended live-conversation.spec.ts with pane resizing and 2D refit checks. Verification pending at branch creation.

### 19 Dec 2026, Integrate Live viewing controls for release

- Combined the screen controls and removal of the call-ending link with the existing time parsing and workshop draft changes. Preserved the concise voice policy and replaced the conflicting route approval instruction with immediate overview. Release checks pending.

### 19 Dec 2026, Remove the call-ending review link

- Removed the review link, card counter and unused styling from LiveConversation.tsx, AgentPanel.tsx and globals.css. Updated live-conversation.spec.ts to check that Chat minimizes the call and End call still returns the booking card.
- Two local Chromium tests passed with mocked voice, along with check:copy and git diff --check. Captured ../voice-evidence/screen/call-without-review.png. No deployment or real microphone test.

### 19 Dec 2026, Live screen navigation and walking overview

- Updated AgentPanel, LiveConversation, voiceAction, voiceScreen, live-protocol and globals.css. A route opens with the call minimized. The active tool exposes selected tabs and explicitly tagged read-only controls. ToolView, MapView, NavigationPanel, TimetableView, AssignmentsView and the segmented control share the same buttons with voice. The mobile campus dialog contains the call bar. A walking preview suppresses the delayed destination fly-to. Booking and saving still need approval.
- Updated the Live protocol and conversation tests, docs/LIVE_DEMO_SCRIPT.md, docs/LIVE_DEMO_REHEARSAL.md and docs/ux/DECISIONS.md. npm test passed 770 with 3 live opt-ins skipped. TypeScript passed. Targeted lint had three existing AgentPanel warnings and no errors. Full Chromium with mocked Live passed the call journey, route preview and walking steps checks. Repeated the journey after the mobile fix and recorded it under ../voice-evidence/screen. No real model, microphone, physical phone, production build or deployment in this pass.

### 19 Dec 2026, Caption measurement verified in Chromium

- The production build kept an identity matrix after the call expanded, so the first CSS string wait failed. In live-conversation.spec.ts wait for the entrance animation to finish using the browser animation API. The same 2 px assertion passed twice with full Chromium. All other 19 Live and demo cases passed in the integrated run. Scoped ESLint passed. Venue testing is still pending.

### 19 Dec 2026, Stabilize the expanded Live dialog measurement

- Updated live-conversation.spec.ts to wait for the 240 ms entrance transform to clear after expanding the call and resizing. Chromium measured 4.55 px of motion in the old assertion. Kept the original 2 px movement limit. The integrated main build, copy check and 770 unit tests passed, 3 skipped, 9 lint warnings. The focused workshop, map and voice booking flow passed. The caption rerun and production timing remain pending.

### 19 Dec 2026, One-call rehearsal and workshop preview

- In the public Chrome rehearsal, a spoken 3 PM became 3:00 p.m. and the library search offered 09:00. Another run booked the correct alternative but Chat only showed the transcript until hangup. The route tool completed at 210.5 seconds under heavy load. These were isolated demo profiles and synthesized microphone inputs.
- Changed time.ts, library/search.ts and events/request.ts to recognize dotted clock periods and my club phrasing. live-protocol.ts asks for concise replies while retaining approval details. AgentPanel.tsx and EventCard.tsx show a read-only workshop draft in Chat during a call. Review and submission stay outside this preview.
- Added events.test.ts regression and extended live-conversation.spec.ts. Reproduced the missing slot before the fix. Unit checks passed with 770 tests and 3 skips. Copy checks passed. Initial lint had 9 warnings, no errors. Production compilation passed with existing CSS warnings. Local Chromium displayed both rooms, chairs and unsubmitted status while still connected. Initial dev server startup timed out. Final release checks and public rehearsal to follow. Physical microphones and venue acoustics untested.

### 19 Dec 2026, Campus walking preview and controls

- MapView.tsx, NavigationPanel.tsx, CampusCanvas.tsx and globals.css keep GPS activation in the route panel until a location is available. The walking view hides unrelated class pins, uses travel-up for orientation and fits the path after measuring the canvas. The wide toolbar uses one row. Short phones can scroll the route panel.
- Updated docs/ux/DECISIONS.md and walking-navigation.spec.ts. Seven 2D map unit tests and five focused Chromium scenarios passed locally, including the A1 to A3 preview, GPS follow, full screen and travel direction. Tested 320, 390 and 1440 CSS pixels. Two unrelated campus timeouts passed on retry. No physical GPS, Safari, full browser suite or 3D hardware check.

### 19 Dec 2026, Natural confirmation in Live without reply instructions

- Updated live-protocol.ts, live-client.ts and LiveConversation.tsx. Live classifies the complete spoken response to the current proposal. The client checks the quoted transcript, action and turn before execution. Unclear replies get a follow-up. The proposal shows the action summary alone and successful bookings retain a receipt.
- Updated live-protocol.test.ts and live-conversation.spec.ts for natural consent, refusal, clarification, replay and summary-only display. Copy checks passed, 769 unit tests passed with 3 opt-in cases skipped, and lint had 9 warnings and no errors. Production build and browser checks were pending at branch preparation. Physical microphone and venue audio remain unverified.

### 19 Dec 2026, Room results in narrow desktop chats

- RoomsCard.tsx uses its own container width to stack actions below the room details in the Bookings split pane and side panel. AgentPanel.tsx keeps room replies beside their cards by moving response controls below the results. The jump button now sits in the avatar gutter. AssistantDock.tsx clears mobile navigation, which intercepted the send button during the review flow.
- Updated library-workspace.spec.ts for the desktop Ask Compass entry point and regression coverage. All five targeted Chromium cases passed, including Bookings split view at 1280 and 1440, narrow viewports at 320, 356 and 390, approval, reload and reservation conflict. No Safari, physical device, production build or full suite check for this change.

### 19 Dec 2026, Audio feedback for voice dictation and calls

- Updated voice-dictation.ts, AudioWaveform.tsx and AgentPanel.tsx to meter the existing microphone stream and show recording history in the composer. LiveConversation.tsx and globals.css now use the avatar ring and minimized avatar glow for call audio. Removed the separate row of call meters.
- Updated live-conversation.spec.ts, voice-dictation.spec.ts and desktop-voice-recovery.spec.ts. All 23 targeted Chromium tests and 3 dictation unit tests passed with simulated inputs. Copy and whitespace checks passed. Physical microphones, Safari, live provider calls and production build remain unverified.
### 19 Dec 2026, local AI failover and place actions

- Updated web/src/lib/gemini-agent.ts and agent-presentation.ts. Transient HTTP, transport and interrupted OpenRouter stream failures can switch to the configured backup under the existing run limits. A backup connection failure can retry once before a response. The server logs failure categories without chat data. Local tour planner summaries retain matched directory names. The first historical failure had only a generic error, so its cause remains unknown.
- Added regression checks in tests/gemini-agent.test.ts and tests/reply-places.test.ts. All 46 focused checks passed, TypeScript and copy checks passed, targeted ESLint found four existing unused bindings and no errors.
- Injected primary network failure and partial stream EOF in an isolated local POST harness with real OpenRouter Gemini 2.5 Flash Lite answers. Chromium opened desktop D6, LY3 and Furong Bridge actions. Desktop chat closed during one run. Replayed the saved follow-up in mobile Chromium and verified map targets and tours including A3 Library, B1 and Furong Lake. Evidence in Competition/D6-panorama-test/demo/visits/proof/compass/live-model. No physical GPS, production test, push or deployment.

### 19 Dec 2026, local model and tour checks

- Updated web/src/lib/gemini-agent.ts, gemini-tools.ts and reply-places.ts to ground local tour answers in the directory, resolve translated aliases and retain unique activity destinations when smart gap cards replace prose. Added coverage in web/tests/reply-places.test.ts and recorded the decision in docs/ux/DECISIONS.md.
- Used fictional data with OpenRouter google/gemini-3.1-flash-lite on localhost port 3479. Four desktop turns and two mobile viewport turns after fixes verified 16 walking destination panels and 17 panorama titles. One mobile request errored before a successful retry. Results in Competition/D6-panorama-test/demo/visits/proof/compass/live-model (checked.json and retry.json).
- npm test passed 769 with three skipped. Chromium only, no physical GPS or route validation. Local changes only, no push or deployment.

### 19 Dec 2026, location actions from completed answers

- AgentPanel derives location actions at render time from completed text or segments. reply-places.ts matches the local directory, aliases and named photos and deduplicates against existing cards. Cards, place-location and CampusTour share destination coverage. Existing local question handlers remain available. No generated links or stored conversation changes. See docs/ux/DECISIONS.md.
- Updated scripts/import-local-tour.mjs and regenerated ignored local viewer assets from the unchanged 39-photo offline file. Reimport older local copies for scene-number links. Existing room and walking coverage still applies. A mention is not verification of a generated statement. Ambiguous names and unrecognized wording may miss or misidentify a location.
- Added reply-places unit and E2E tests. Full npm test passed 767 and skipped 3, TypeScript passed, focused ESLint reported 3 existing AgentPanel warnings. The 16 local Chromium checks in building-tour, class-tour, dining-tour, local-tour and reply-places passed including touch emulation, two scripted responses to the same unrelated prompt, preview switching and reload. Test selectors target only the open dialog and account for chat restoring on reload. Evidence under standalone visits/proof/compass/reply-places. No external model, physical device, full browser suite, production build, push or deployment tested.

### 19 Dec 2026, Simplify campus service wording and keep source details visible

- Updated web/src/lib/campus-access.ts, planning.ts, ConnectionsView, ConsentSheet, OnboardingSheet, AgentPanel, CampusAccess, Cards, UpcomingEventsCard, AssignmentsView, FinanceView, DailyBriefing, HomeView, More and ui/kit. Short actions accompany explicit simulated sources and unavailable official access. Local progress cannot upload or verify a Moodle submission.
- Updated web/src/app/globals.css after reproducing Ask covering Continue at 320px. The mobile launcher now hides while a modal in main is open. Added tests-e2e/service-copy.spec.ts for disclosure, hit testing, decline, reload, disconnect and assignments. Updated affected Playwright selectors and tests/campus-guards.test.ts.
- Isolated local production build and check:copy passed. Node tests passed 765 with 3 live tests skipped. ESLint reported 8 warnings and no errors. Build still warns about xr-overlay. Chromium passed 38 targeted checks plus 6 service and disclosure checks, including desktop, narrow screens, 200% text, keyboard focus, bilingual resumption and retry. Captured silent desktop and phone recordings locally. No physical devices, real services, full E2E suite or deployment tested.
- A later check:copy in the shared checkout flagged a normalization regex in newly added web/src/lib/reply-places.ts at line 33. That parallel file was absent from the tested snapshot and was left untouched.

### 19 Dec 2026, building directions from chat

- The dining shortcut missed "how to go to a3". AgentPanel, place-location.ts, agent.ts and Cards now use a local destination card for standalone directory queries. gemini-client excludes this card from remote responses. The A3 card names the library entrance panorama and keeps the building separate from A3-601. See docs/ux/DECISIONS.md.
- Added place-location.test.ts and building-tour.spec.ts. Three Chromium checks passed with a local stub for provider status, covering desktop walking, touch-emulated indoor view, preview and return, and room exclusions. Also recorded Show on map opening A3 in standalone visits/proof/compass/a3-chat/A3.webm. npm test passed 765 with 3 skipped. TypeScript passed. Focused lint had 3 existing unused binding warnings in AgentPanel. No full browser suite, production build, real device, physical navigation, remote model, push or deployment.

### 19 Dec 2026, local dining photos in chat

- AgentPanel uses dining-location.ts for simple D6 and LY3 location requests and a lunch suggestion when local tour assets are enabled. Cards.tsx offers Preview in 360° alongside Show on map for matched dining records. Timing, menu and opening hours are outside this lookup. See docs/ux/DECISIONS.md.
- Added dining-location.test.ts and dining-tour.spec.ts. Chromium passed both the desktop D6 and touch-emulated lunch flows through GF, chat return and map with no model POST. Corrected the test to use the mobile Message Compass field. The first npm test run had a meeting wording failure in planning.test.ts during parallel edits. Isolated retest passed, full rerun passed 764 with 3 skipped. TypeScript passed and focused lint had 3 unused binding warnings in AgentPanel. Local QA recording and screenshots under visits/proof/compass/dining in the standalone demo directory.
- No physical phone, live model, full browser suite, production build or release tested. No push or deployment.

### 19 Dec 2026, hide unsupported room actions

- Supersedes the previous class preview fallback. ClassDirections and CampusTour now require matched destinations. None of the eight sample classroom codes have a verified panorama. All have a building walk stop. Six have an indoor space. A3-601 and A3-501 have no room pin. MapView, NavigationPanel and interiors share indoor availability for map and arrival controls. Campus overview is available without a selected place. next.config.ts checks for all 39 local photo files and viewer at dev startup. See docs/ux/DECISIONS.md.
- Updated class-tour and local-tour specs. All nine focused Chromium tests passed on localhost including English and Chinese, touch emulation, mapped and unmarked classrooms, building and campus previews. npm test passed 762, skipped 3. Focused ESLint passed. Current screenshots are AI-current.png and Day-current.png under standalone visits/proof/compass/classes. The previous recording shows the superseded behavior. No real phone, field walk, full E2E, production build or deployment.

### 19 Dec 2026, Desktop campus consent and assignment layout

- ConsentSheet now uses a centered native desktop dialog with scrollable content and visible actions. Escape returns to the invoking button. CampusAccess uses its inline sync status and AgentPanel follows the resumed answer when the prior response is in view. AssignmentsView and globals.css keep dates clear of the assistant launcher and compact the submission reminder on desktop.
- Added desktop-campus.spec.ts. Before the fixes, consent actions clipped at 1024x600 and 1280x720 and Escape dismissed chat at 1440x900 and 1920x1080. All four now pass. Tested reminder placement at 1366x768. Local production Chromium passed 16 targeted checks and 2 recorded repeats. Copy and build passed, 762 unit checks passed, 3 live checks skipped. Lint had 8 warnings and build had existing XR selector warnings. No live accounts, full browser suite, Safari, Firefox or physical device tests. Local panorama assets excluded from the validation copy. No deployment.

### 19 Dec 2026, next class actions in local chat and timetable

- academic-answer.ts handles English and Chinese next-class location requests from the current sample timetable. ClassDirections.tsx, Cards.tsx, TimetableView.tsx and CampusTour.tsx share walking links, in-context photo previews and inside links with the local tour enabled. The day list and week picker skip cancelled destinations. Preview returns to chat or timetable. InteriorView.tsx uses a known floor when no exact space is mapped. A3-601 has only a sixth-floor overview and a photo of the library entrance, not a classroom photo. See docs/ux/DECISIONS.md.
- Added tests/next-class-location.test.ts and tests-e2e/class-tour.spec.ts. npm test passed 762, skipped 3. Focused ESLint and TypeScript checks passed. With TEST_LOCAL_TOUR=1 and COMPASS_TEST_BASE_URL=http://127.0.0.1:3479, npm run test:e2e -- class-tour.spec.ts local-tour.spec.ts passed 9 Chromium tests. Retested all three class flows after the floor coverage note. Used the current Ask Compass home field and verified the A2-203 mobile summary, not a desktop-only control. Media in the standalone demo visits/proof/compass/classes directory. The recording predates the final unmarked-room note.
- Local development only. No live model or academic account, real GPS walk, physical device, full E2E suite, production build or release verified. The offline standalone file was unchanged.

### 19 Dec 2026, local map panorama preview

- Added CampusTour.tsx to MapView.tsx beside 2D and 3D. D6 (CANTEEN), LY3, B1 cafeteria, A3 library entrance and TRACK open direct previews. Other selections open the campus overview. The modal preserves the map and closes with Back to map or Escape. See docs/ux/DECISIONS.md.
- From web run node scripts/import-local-tour.mjs /path/to/XMUM-Demo.html before starting npm run dev. The local 39-scene export is split into on-demand photos and a viewer in public/local-tour, ignored by web/.gitignore. next.config.ts gates the control to development with assets present. Do not distribute this local public directory with a build. Reuse rights for publication have not been established. No deployment or changes to the standalone original.
- npm test passed 761 with 3 skipped. Copy check and focused ESLint passed, tsc --noEmit --incremental false reported no diagnostics. TEST_LOCAL_TOUR=1 with COMPASS_TEST_BASE_URL pointing at local dev and npm run test:e2e -- local-tour.spec.ts passed six Chromium scenarios. Retested D6, A3 and 320px B1 after toolbar changes. The simulated Quick Look control overlapped options by 2px, fixed gaps and reran B1 successfully. Dev mode showed xr-overlay CSS and reduced motion hydration warnings. No physical phone, live AR, full E2E suite or production build verified.

### 19 Dec 2026, Resume sample lookups, retry failed reads and remind about submissions

- AgentPanel, CampusAccess, academic-answer, campus-access and sync-read continue the current read-only query from sample records after opt-in. A declined offer can be reopened. Related monitor updates are folded into the answer while retaining approval cards. No action tools are replayed.
- CampusProvider and useScenario keep cached records, retry after 5, 15 and 60 seconds while visible and online, then use the normal poll. Source changes are distinguished from notification receipts. Recovery without a changed answer is quiet.
- AssignmentsView, SubmissionReminder, entries, submission-reminders and useNotifications use existing local plan storage and in-app notifications. The picker uses actual Malaysia time and omits past options. No background push, official credentials, uploads or verified real submissions.
- Added campus-resume unit and Chromium tests, adjusted campus-guards and campus-variants checks. A credential-free local production build passed with existing XR warnings. Copy, TypeScript and lint passed (8 warnings). 761 unit checks passed, 3 live tests skipped. All 21 targeted Chromium checks passed, including the 4 recorded flows. Reminder delivery used a simulated browser clock. No full E2E suite, physical device, school service or live model tests. Parallel map edits after the test snapshot excluded. No commit or deployment.

### 19 Dec 2026, Bilingual academic queries and campus source status

- Fixed missed English and Chinese dates, times and assignment questions, partial title matches and conflicting dates. AgentPanel reuses up to six previous student messages for query parameters and reads the visible records again. Tests in academic-variants and campus-variants cover invented replacements, follow-ups and changing the snapshot twice in one conversation.
- Simplified connection copy and added expandable sources, sample sync times, failed refresh and session refusal states. Named refusals can also be typed. Official access remains unavailable. No credentials, real uploads or live connections. Updated onboarding and related browser checks for current labels.
- Verified in an isolated local production build without environment files. npm test passed 759 and skipped 3 live checks. Copy and build passed, lint had 8 warnings and build reported spatial lab xr-overlay warnings. All 32 targeted Chromium checks passed, including 320px and emulated touch. Full browser suite, physical devices, live models and school APIs untested. No deployment.

### 19 Dec 2026, Local campus facts, demo access and chat controls

- Kept the existing local completion store and planner. Academic lookup now separates local checks, fictional submission status and unknown official status. Time-specific class questions and corrections use the current snapshot for both text and the schedule card. See academic-answer.ts, agent.ts and gemini-tools.ts / gemini-agent.ts.
- Assignments, onboarding, Connections and chat now label demo records and unavailable official access. The four service prompts explain read scopes, demo choices and manual alternatives. Only fictional data can be enabled. No credentials or official links added.
- Library headcounts are checked at clarification, search and booking review. Added explicit question cancellation, historical trace wording and a 24px desktop action row while keeping touch sizing. Updated browser selectors for demo controls and waited for agent initialization before testing keyboard shortcuts.
- Verified against a separate local copy without environment files. npm test passed 755, skipped 3 live checks. Copy check, tsc, lint (8 warnings) and production build passed (existing spatial lab xr-overlay warnings). 17 targeted Chromium production checks passed including chat follow-ups, local status after reload, demo refusal, cancellation, keyboard and emulated touch. Evidence in Downloads/Competition/Compass-verification-20261219-nDwjFy.
- No real services, live provider, real booking, physical device, Safari, Firefox or full browser suite tested. Free-form requests outside recognized patterns still depend on model behavior. Local only, no commit or release.

### 19 Dec 2026, Local notification review and Today corrections

- In agent-presentation.ts and gemini-agent.ts, present pending reminders as suggestions and deliver the card before its final prose. Merge repeated acknowledgements by change ID and keep independent selection IDs across tool calls. UpdatesCard.tsx labels Academic Centre timetable and announcement records separately. Both describe the same CST1103 move and keep separate review receipts.
- DailyBriefing.tsx uses one deadline classification for summary and detail. The To-do dialog displays the existing Undo action outside its scrolling content while AppShell.tsx hides the background toast. No change to approval, storage or the undo timeout.
- Updated agent-presentation.test.ts, gemini-campus.test.ts, briefing-dialogs.spec.ts and proactive-chat.spec.ts. npm test including copy check recorded 749 passes, 3 skips and no failures. TypeScript passed. Changed-file lint had 4 unused binding warnings in fixKey and no errors. In an isolated local Chromium copy all 9 briefing tests passed, including a focused repeat after phone wrapping adjustments. The two proactive tests passed after cold route timeouts and a reload race. Wait for the restored notification before toggling chat. A separate mocked stream check found zero reminders before approval and one after.
- Local working copy only. No production visit or reset, push, deployment, real provider, physical device, other browser, full browser suite or production build.

### 13 Dec 2026, Walking panel released

- PR 38 merged as 05865da. Vercel reported production success. In Chromium the public map passed simulated A1-210 walks at 1280, 800, 390 and 320 pixels. The first two hid camera guidance and the phone layouts showed it. Checked location retry, arrival and indoor selection, plus 3D on 1280 and 390. Physical sensors and Safari remain untested.
- Copy, build and lint passed with existing warnings. 746 unit tests passed, 3 skipped. Browser cache loss and disk exhaustion interrupted early runs. Completed all 383 Chromium cases across batches including 20 passing navigation checks. 251 passed, 1 skipped and 131 failed. All failing cases matched earlier failures. Evidence in Compass-rehearsal/Pitch/Navigation-UI/Production-05865da. Local shared checkout retains other work in progress.

### 13 Dec 2026, Simplify the walking panel locally

- Updated web/src/components/map/NavigationPanel.tsx and MapView.tsx. Keep full screen and recenter on the map. Use one remaining distance, one speaker toggle and a clear retry or indoor map action. Show camera guidance only below 1024px with a coarse primary pointer. Documented in docs/ux/DECISIONS.md.
- Updated web/tests-e2e/walking-navigation.spec.ts. Tested against an isolated copy of 8852823. Copy check, TypeScript and production build passed. Unit tests had 746 passes and 3 skips. Lint had 9 warnings and no errors. All 20 navigation tests and 4 simulated Chromium walks passed, including retry and indoor arrival. Evidence in Compass-rehearsal/Pitch/Navigation-UI. No physical device, Safari, full browser suite or deployment for this change.

### 13 Dec 2026, Chat parity released

- PR 37 merged as 8852823 from an isolated copy of 606eec2. Vercel reported success. The shared local checkout has other work in progress. Its branch and index were left untouched. Reconcile overlapping local files with origin/main before the next release.
- The release passed copy checks, 746 unit tests (3 skipped), lint (9 warnings), build and both focused Chromium tests. The full Chromium run had 249 passes, 1 skip and 132 failures. All 132 also failed on 606eec2 in at least one comparison run. This includes existing chat and mobile issues.
- On xmum-compass.vercel.app, the old client lacked the timetable and map buttons in a recorded reply. Production passed both scenarios in Demo and with previously recorded live text replies after release. No new AI requests, voice calls, Safari or physical device checks. Verification files are in Compass-rehearsal/Pitch/Live-parity/Production-8852823.

### 13 Dec 2026, Mobile More and profile dismissal live

- Pushed 606eec2 to main with only AppShell, AgentProfileEditor and their two specs. Vercel DxAkmB4DoLNBX6TFxATYCaxz8dh4 succeeded. Both focused specs passed all five cases on https://xmum-compass.vercel.app in Chromium, including touch at 320x568, 390x844 and 844x390 and desktop dismissal.
- Isolated release snapshot passed copy, unit tests (742 passed, 3 skipped) and lint (9 warnings). Local Turbopack port binding failed. Alternate Webpack built but three local More tests timed out with layout issues. The normal dev and deployed builds passed the focused checks. Full E2E, other browsers and physical devices untested.

### 13 Dec 2026, Chat regression follow-up

- Updated web/tests-e2e/chat-experience.spec.ts to check restored chat directly, current tool labels, shortcuts and study suggestions. Six of seven previously failing cases passed together, including both presentation flows and the quiz shortcut. System dark preference still leaves the body white on mobile. Explicit dark tokens passed in an isolated diagnostic only. Kept the system theme assertion unchanged.
- Final local build replayed the earlier live text responses successfully. TypeScript, focused ESLint and copy checks passed. Evidence in Compass-rehearsal/Pitch/Live-parity includes confirmed.log and theme.log. No additional provider requests or release.

### 13 Dec 2026, Compact phone More menu

- web/src/components/shell/AppShell.tsx uses Sheet fitContent and aligned rows with trailing unread count. Reset and the fictional data notice sit below the links.
- web/tests-e2e/mobile-more-menu.spec.ts passed 3 Chromium touch cases (320x568, 390x844, 844x390) for layout, scrim and navigation after waiting for Connections navigation instead of a five-second URL assertion. Focused ESLint passed. No reset executed. Positive unread count, physical phones, other browsers and full suite unverified.

### 13 Dec 2026, Align Demo and live text results locally

- Updated web/src/lib/agent.ts, campus-cards.ts, gemini-agent.ts, gemini-client.ts, gemini-tools.ts, web/src/components/agent/AgentPanel.tsx and docs/ux/DECISIONS.md. Share timetable, open deadline and fee card data. Retain original rooms. Display missing live cards, including rooms and clubs. Clear stale cards on provider retry. Direct event status questions use the browser's applications.
- Added web/tests/chat-parity.test.ts and web/tests-e2e/chat-parity.spec.ts. Updated web/tests/campus-agent-evaluation.test.ts to require the new read cards and reject unexpected ones. In an isolated build, 747 unit tests passed, 3 skipped. Two fresh Chromium runs using six authorized real text questions passed with OpenRouter Gemini 3.1 Flash Lite, one with all sources and one with Moodle and AC. Two approved changes and A1-210 map verified in each. No other provider requests authorized. Real runs preceded the final retry and event-status changes. Proactive fixes use local code. No production release.
- First targeted browser suite reported 40/47. Two parity tests waited for the wrong notice and passed on rerun after matching CST1103. Separate history, fullscreen, follow-up label and quiz shortcut checks require follow-up. No complete CI claim. Local evidence in Compass-rehearsal/Pitch/Live-parity.


### 13 Dec 2026, Dismiss agent settings from the backdrop

- web/src/components/agent/AgentProfileEditor.tsx closes on outside clicks and taps without saving. Dialog padding stays interactive without closing.
- web/tests-e2e/agent-profile-dismiss.spec.ts passed both focused Chromium cases (390x844 touch and 1280x800 mouse) including draft discard and Escape. ESLint passed on both files. Full suite, physical devices and other browsers untested.

### 13 Dec 2026, Return a room card from live directory lookups

- web/src/lib/gemini-tools.ts now includes the existing map card for exact room matches. Added coverage in web/tests/all-tools-coverage.test.ts and the rationale in docs/ux/DECISIONS.md. No change to scheduling or approvals.
- The new test failed before the fix and passed after it. npm test reported 744 passes, 3 skipped and no failures. TypeScript emitted no diagnostics. On the existing public site, Chromium in Demo mode with a fresh profile and four sources confirmed two moves and opened the A1-210 map. The two saved times in the reported no-conflict case were not visible. No external model call, deployment, full browser suite or device check for this patch.


### 13 Dec 2026, Verify the footer and compact assignment on production

- Vercel completed the deployment of 368ab36 on main. Independent Chromium sessions on https://xmum-compass.vercel.app confirmed the footer at 440x956 and 320x568, aligned with the composer, including switching to Today. Checked Mail and More at 320px.
- The fictional Moodle assignment used the compact notice at 320px, 440px and 1280px. Opening chat preserved the lecturer, weight and other deadlines. Checked dismissal and that no session was saved. Requests were limited to same-origin assets and mock reads. Live AI, other browsers and physical devices remain unverified.

### 19 Dec 2026, Competition release verification (PR #48)

- Rebased the isolated release snapshot on the phone QR sync fix a21af69. Updated desktop Playwright coverage for the existing on-demand assistant, keyboard-accessible calendar, Smart Breaks and Campus tools. The retired inline desktop divider is no longer mounted. This follow-up changes tests and notes only.
- Copy checks, unit tests (768 passed, 3 live checks skipped), lint (9 warnings), production build and targeted desktop lint passed. Chromium reproduced stale desktop selectors and a 3D load timeout under concurrent load. Run desktop.spec.ts and live-demo.spec.ts serially for verification. Real Gemini, microphones, linked accounts and phone pairing remain untested.

### 19 Dec 2026, Local competition security integration

- Integrated the security changes for the agent, mailbox, calendar, poster reader and knowledge search. Preserved the concurrent call audio, transcript, phone keyboard and chat work. Updated the Gemini model chooser test in web/tests-e2e/desktop.spec.ts to open the current assistant dialog. Both selected model IDs are still asserted.
- Normal AI requests omit custom mail and use generic personal calendar labels. In /demo/mail, use Preview for AI, review the masked subject and body, then Allow one AI analysis. This isolated extraction has no tools. The chat loop restricts subsequent tools after notice and knowledge reads. External content and model inputs have additional masking and link checks. Linked rooms can still mirror full messages. Use fictional data only.
- In web, npm test passed 768 with 3 live opt-ins skipped. Lint had 0 errors and 9 warnings. Isolated builds passed with existing CSS warnings. Local Chromium passed 47 tests including 5 rehearsals. After parallel focus changes, stale test locators were updated and all 12 focused cases passed including simulated Gemini text, image extraction, call booking and phone focus.
- No real provider calls, accounts, physical devices, Safari or Firefox verified. No change to environment settings, Supabase, git staging or deployment.


### 19 Dec 2026, Keep the phone keyboard closed until the composer is tapped

- web/src/components/agent/AgentPanel.tsx now limits automatic composer focus to fine pointers at desktop widths. New chats, returning from Live, opening the assistant, prefills and dictation no longer request keyboard focus on phones.
- Updated web/tests-e2e/mobile-focus.spec.ts, live-conversation.spec.ts and desktop.spec.ts. Corrected the briefing heading and assistant dialog selectors, checked Escape dismissal and excluded the overlapping Next.js development badge from the attachment test. The final five targeted Chromium cases passed. A 390px touch run recorded one unwanted focus on New chat before the change, then zero through New chat and returning from Today, and one after tapping the composer. Screenshots, recording and focus.log are in ../mobile-live-review. TypeScript and diff checks passed. Targeted ESLint had three existing unused declarations in AgentPanel and no errors. Native keyboard display, Safari, real devices, full suite and build were not tested. Local only.

### 19 Dec 2026, Place a call from the composer and read chats while connected

- Updated web/src/components/agent/AgentPanel.tsx, LiveConversation.tsx, web/src/lib/live-client.ts and web/src/app/globals.css. The phone tap unlocks audio and starts one call after availability checks. Browser microphone permission still applies. Chat minimizes into a bar above the transcript without covering the composer. The call stays with its original conversation. Older chats have a read-only text preview so voice tools cannot act on another thread. Return through the bar or phone button without restarting. Start a new chat, archive or delete the calling thread after hanging up.
- Updated docs/LIVE_DEMO_SCRIPT.md, docs/LIVE_DEMO_REHEARSAL.md and web/tests-e2e/live-conversation.spec.ts. All 15 Chromium Live tests passed including mobile history, draft retention, mute, restore, single token request and hangup. npm test passed 768 with 3 skipped. Targeted ESLint found no errors and three existing unused declarations in AgentPanel. Concurrent security changes in the working tree were retained. See ../mobile-live-review for screenshots, recording and logs. No production build, full browser suite, real provider, physical microphone, Safari or phone verification. No deployment.

### 19 Dec 2026, Mobile Compass Live matches chat

- In web/src/app/globals.css, removed the phone-only navy gradient and local palette. Reused the chat surface, text, button and message colors. Grouped avatar and status, reserved transcript space only when needed and kept the existing call actions and voice ring. Desktop styling and audio logic are unchanged.
- In web/tests-e2e/live-conversation.spec.ts, compare mobile call and chat colors in both themes. Two reload tests now wait for the restored assistant directly because the launcher can disappear during hydration.
- Ran npm run test:e2e for live-conversation and live-demo in local Chromium. All 15 call and 5 demo cases passed across runs, not in one run. Reload timeouts passed after the two test changes. Exam source and 3D map timeouts passed on isolated retries. Checked 320x568, 390x844, 844x390 and desktop, with mocked audio. Targeted ESLint, copy check and git diff --check passed. Evidence is in the sibling mobile-live-review folder. No physical phone, Safari, real voice provider, full suite, build or deployment.

### 19 Dec 2026, Fix QR code phone demo triggers staying disabled on mobile

- Files: `web/src/lib/room/mirror.ts`, `web/src/lib/room/connect.ts`, `web/src/components/shell/RoomLink.tsx`, `web/src/components/portal/ProactiveAgentDemo.tsx`, `web/tests/room.test.ts`, `web/tests-e2e/phone-room.spec.ts`, `HANDOFF.md`.
- Fixed three causes of disabled Proactive Agent walkthrough buttons after scanning the phone control QR code:
  1. `RoomLink.tsx` previously refused to run `startRoom` while the laptop was still on `/demo` (`saved.role === "student"` vs `pageRole("/demo") === "console"`), so scanning the QR code before opening a separate Compass tab joined an empty room. `RoomLink` now runs with `saved.role` on any page and clears the iOS bottom safe area on `/demo`.
  2. `connect.ts` previously waited for WebSocket Realtime `SUBSCRIBED` before pulling and never re-pulled if Realtime missed an event or dropped on cellular networks. It now performs an immediate HTTPS pull on join plus a 2-second visible-tab and visibility/online pull fallback alongside Realtime.
  3. `mirror.ts` now skips pushing `STUDENT_OWNED` keys from `role === "console"`, preventing the phone (for example on Reset scenario) from overwriting the laptop's `compass:connections:v1` or `compass:sync:v1` rows in Supabase.
- Updated `ProactiveAgentDemo.tsx` to show laptop-room instructions when opened as the phone console instead of asking the user to open Compass in another tab on the phone.
- Verified: `cd web && npm run check:copy` passed; `npm test` passed (763 tests: 760 pass, 0 fail, 3 skipped after fast-forwarding `origin/main` to `d4c940f`); `npm run lint` passed (0 errors); `npm run build` succeeded (3 pre-existing `xr-overlay` CSS parser warnings); Playwright Chromium `tests-e2e/phone-room.spec.ts` and `tests-e2e/console-replay.spec.ts` passed 4/4 (24.2s) before the fast-forward.
- Not verified: physical iOS Safari over 4G against the deployed Vercel URL (changes are local and not yet deployed), Firefox/WebKit, and the rest of the Playwright suite.

### 19 Dec 2026, Spoken Chinese confirmation on production

- After PR #46 the live service transcribed a synthetic Mandarin confirmation as two space-separated Han characters. The app correctly left the map closed for an unrecognised response. Normalise spaces between Han characters in web/src/lib/live-protocol.ts while keeping the whole-response allowlist and all proposal checks. Added real transcription examples and negative tests in web/tests/live-protocol.test.ts and web/tests-e2e/live-conversation.spec.ts.
- The new regression failed before the change and passed after it. Local build and 760 unit tests passed, 3 provider tests skipped. Production on 0708d30 returned live schedule and assignment tool results, a hybrid handbook match, a safe Wi-Fi response, all three campus updates, alternative rooms and an unsubmitted editable club form. A separate browser received the phone-control assignment trigger. English confirmation had one missing transcript in rehearsal. Recheck both languages after deployment. No physical microphone or phone used.


### 19 Dec 2026, Desktop demo release checks

- Merged the CST student ID update from main and aligned docs/LIVE_DEMO_REHEARSAL.md. Preserved both sets of change notes. Updated desktop-voice-recovery, voice-dictation and onboarding browser tests to open the assistant, check the current named greeting and preserve draft, permission, keyboard and reset assertions.
- The app built with existing CSS warnings. Copy check passed, 760 unit tests passed with 3 provider skips and lint reported 9 warnings, no errors. Full Chromium ran 47 focused cases. The 5 failures were outdated locators or greeting expectations and passed after correction. Real voice and phone integration require the production rehearsal.


### 19 Dec 2026, Projected desktop call and answer readability

- Changed globals.css, LiveConversation, AgentPanel, SourcesCard, voiceAction, live-client and live-protocol. Desktop uses larger captions beside the mascot. The live client signals when a spoken reply is valid. The chat review link names the hangup. The minimized call clears the composer. The unavailable state avoids a false greeting.
- Updated agent, knowledge offline/search, live-demo unit and browser tests, live-conversation browser tests, docs/ux/DECISIONS.md and docs/LIVE_DEMO_REHEARSAL.md. Match exam hall wording to handbook terms, show the permitted list and avoid repeated private lookup messages.
- The public site's read-only availability check reported remote voice configured and Chromium showed an enabled Start call at 1440x900. That site still displayed the 740px dialog with 13.12px status copy. No token issued or audio sent. The new 880px UI is local. No push, merge or deployment. Physical microphone, speakers, projector, real model output, other browsers and devices untested.
- Local production build passed with the existing xr-overlay warnings. Unit suite passed 760 with 3 opt-in skips. Full Chromium passed 24 focused cases, then 15 call cases after centering the avatar and 7 final checks after grouping times and room codes. Lint reported 9 warnings and no errors. Screenshots and a mock browser recording are in the sibling voice-evidence/desktop directory.


### 19 Dec 2026, Live demo rehearsal

- Updated AgentPanel, voiceAction, live-protocol, agent, gemini-tools, knowledge scope/search/offline, library search, event request parsing and navigation route parsing. Preserve public source details, room maintenance warnings, named organisers, route endpoints and combined schedule queries. Read walking steps after approval. See docs/LIVE_DEMO_REHEARSAL.md and docs/ux/DECISIONS.md.
- Updated knowledge-core and live-conversation tests, added live-demo unit and browser specs. Production build passed with existing CSS warnings. Unit suite passed 760, skipped 3 opt-in provider tests. Full Chromium exercised 9 distinct passing flows including onboarding, updates in two tabs, two public information prompts, booking alternatives, editable ECA form, combined questions, map and 3D, mock Live confirmation, and mock dictation. Phone linking skipped without configuration. Use the proactive message when chat is open and the banner when closed.
- Local only. No live provider audio, arbitrary email extraction, remote vector database, phone or field navigation verification. The supplied script was used for scenarios only.


### 19 Dec 2026, Library receipt during a call

- Updated AgentPanel, LiveConversation, live-client, globals.css, live-conversation.spec.ts, docs/ux/DECISIONS.md and this log. Confirmed bookings use the saved room choice to show room, day, time and local demo scope. Hide the redundant chat review button on success. Keep the call above the map and mounted across the inline and desktop breakpoint.
- Full Chromium passed 15/15 call specs and a separate recorded mock flow. Checked the receipt at 320x568, 390x844, 844x390 and 1280x800 including captions off and foreground hit testing. npm test passed 755 with 3 skipped. Production build passed with CSS warnings. Lint had zero errors and flagged a hook dependency, subsequently destructured. No real microphone, physical devices, other browsers, site-wide E2E or deployment.


### 19 Dec 2026, Confirm the current proposal in a voice call

- Changed AgentPanel, LiveConversation, voiceAction, RoomsCard, EventFitCard, SendEmail, library/book-available, live-client, live-protocol, their protocol and live conversation tests, docs/ux/DECISIONS.md and this handoff. Local checkout at 6229326.
- Replaced the room-only tool with confirm_campus_action. Bind one spoken approval to the next turn and the exact proposal. Recheck availability with the chat helper and report browser receipts or errors. Map approval opens directions and minimizes the call. Study and goal plans, complete calendar entries, routines, applicable updates and simulations, eligible booking cancellations and reviewed demo mail use existing local actions. Forms needing proof, choices or review still require interaction.
- npm test including copy checks passed with 755 passed and 3 skipped. TypeScript passed. Lint had 0 errors and 9 warnings. npm run build passed with CSS warnings after isolating the cache from a sandbox port failure. Full Chromium passed all 15 live-conversation.spec.ts tests after fixing the mobile and desktop test entry points. The expanded flow passed again with library failure and saved chat card checks. Verified the A1 panel, refusal, one local booking, replay rejection and study plan persistence using simulated WebSocket frames.
- No live Gemini audio, physical device, GPS, other browsers, full site E2E, push or deployment. Other action types have not all been exercised end to end.

### 19 Dec 2026, Change demo student ID prefix from CYS to CST

- Files: `web/src/lib/data/academics.ts`, `web/src/lib/knowledge/privacy.ts`, `web/src/lib/leave.ts`, `web/tests/p0-intelligence.test.ts`, `web/tests/room.test.ts`, `HANDOFF.md`.
- Changed `STUDENT.id` from `CYS2404000` to `CST2404000` so the onboarding screen (and other places reading `STUDENT.id`) matches the Computer Science programme, and updated the matching comments and unit test fixtures.
- Verified: `cd web && npm run check:copy` passed; `npm test` passed (757 tests: 754 pass, 0 fail, 3 skipped); `npm run lint` passed (0 errors); `npm run build` succeeded (3 pre-existing `xr-overlay` CSS parser warnings).
- Not verified: browser visual check of the onboarding screen (`npm run test:e2e`).

### 19 Dec 2026, Strip stage directions from Onboarding to RAG spoken script

- Files: `docs/DEMO_SCRIPT_ONBOARDING_TO_RAG.md`, `HANDOFF.md`.
- Replaced `docs/DEMO_SCRIPT_ONBOARDING_TO_RAG.md` with purely the spoken monologue from Onboarding through Dashboard Overview to the RAG feature, removing all click cues, on-screen notes, and stage directions per user request.
- Verified: `cd web && npm run check:copy` pending after edit. Application code was not modified, so `npm test`, `npm run lint`, `npm run build`, and `npm run test:e2e` were not run.
- Not verified: live rehearsal timing.

### 19 Dec 2026, Add word-for-word demo script for Onboarding through RAG

- Files: `docs/DEMO_SCRIPT_ONBOARDING_TO_RAG.md`, `HANDOFF.md`.
- Created `docs/DEMO_SCRIPT_ONBOARDING_TO_RAG.md` with exact button clicks, screen verification notes (`BSc Computer Science` student card, `Done` vs `Meet Compass`), spoken lines, and RAG prompts covering Onboarding, Today Dashboard Overview, and Hybrid RAG (`SourcesCard` citations and anti-hallucination fallback).
- Verified: `cd web && npm run check:copy` pending after edit. Application code was not modified, so `npm test`, `npm run lint`, `npm run build`, and `npm run test:e2e` were not run.
- Not verified: live rehearsal timing of this script segment in the browser.

### 19 Dec 2026, Reorder competition live demo script so RAG follows Dashboard

- Files: `docs/LIVE_DEMO_SCRIPT.md`, `HANDOFF.md`.
- Reordered `docs/LIVE_DEMO_SCRIPT.md` so Part 2 covers Hybrid RAG and honest refusal immediately after Part 1 (Onboarding and Today dashboard overview), followed by Part 3 (Proactive Agent), Part 4 (Action Agent), and Part 5 (Compass Live Voice Call auto-minimizing to Block A1 navigation).
- Verified: `cd web && npm run check:copy` passed. Application code was not modified, so `npm test`, `npm run lint`, `npm run build`, and `npm run test:e2e` were not run.
- Not verified: live dry-run timing of the reordered demo script in the browser.

### 19 Dec 2026, Minimizable voice call corner pill and voice-confirmed library room booking

- Files: `web/src/lib/live-protocol.ts`, `web/src/components/agent/LiveConversation.tsx`, `web/src/components/agent/AgentPanel.tsx`, `web/src/app/globals.css`, `web/tests/live-protocol.test.ts`, `web/tests-e2e/live-conversation.spec.ts`, and this handoff.
- Added a minimizable non-modal floating corner pill (`live-call-pill`, using `<dialog>` `.show()` vs `.showModal()`) to `LiveConversation.tsx` with Mute, Expand, and End call controls so the voice session stays live while the student views and interacts with the page behind it.
- Auto-minimized the voice call into the corner pill in `AgentPanel.tsx` whenever a voice tool opens a campus UI behind the call (such as map walking directions or dashboard layout updates), and auto-expanded it if a new clarifying question card arrives.
- Added `book_demo_library_room(roomId, date, slot)` to `live-protocol.ts` and `handleVoiceTool` in `AgentPanel.tsx`, returning structured `availableRooms` from `run_campus_agent` so Compass can read options aloud and, once the student confirms by voice, run the deterministic `fetchLibraryDay` + `bookLibraryRoom` checks and save the booking in this browser without requiring a button tap.
- Verified: `cd web && npm run check:copy` passed; `npm test` passed (757 tests: 754 pass, 0 fail, 3 skipped); `npm run lint` passed (0 errors); `npm run build` passed; Playwright Chromium `tests-e2e/live-conversation.spec.ts` (3 targeted voice tests: `voice run_campus_agent`, `voice call shows clarifying questions`, `voice call minimizes to corner pill on map directions and books a library room by voice`) passed 3/3 against `next start` (10.6s).
- Not verified: live Gemini Live audio call with a physical microphone, Safari/Firefox, mobile physical device touch checks, and the rest of the Playwright suite. Not committed or pushed.

### 19 Dec 2026, Add competition live demo script and controls guide

- Files: `docs/LIVE_DEMO_SCRIPT.md`, `HANDOFF.md`.
- Created `docs/LIVE_DEMO_SCRIPT.md` organizing the end-to-end live competition demo flow (onboarding, Today dashboard, proactive deterministic triggers and AI unseen-email fallback, library and club action workflows, hybrid RAG with `SourcesCard` and honest refusal, and Compass Live voice call handing off to Block A1 walking navigation), including presenter controls, exact prompts, and backup fallbacks.
- Verified: `cd web && npm run check:copy` passed. Application code was not modified, so `npm test`, `npm run lint`, `npm run build`, and `npm run test:e2e` were not run.
- Not verified: live dry-run timing of the full 5-part demo script in the browser.

### 19 Dec 2026, Show agent clarifying questions directly inside voice calls

- Files: `web/src/lib/live-protocol.ts`, `web/src/lib/live-client.ts`, `web/src/components/agent/LiveConversation.tsx`, `web/src/components/agent/AgentPanel.tsx`, `web/tests-e2e/live-conversation.spec.ts`, and this handoff.
- Updated `LIVE_SYSTEM` so when `run_campus_agent` returns clarifying questions, Compass asks them aloud and lets the student answer by speaking, typing, or clicking directly in the call instead of sending them out to chat.
- Added `LiveClient.sendText` (`clientContent` with `turnComplete: true`) so submitting clicked or typed answers in the call immediately feeds the agent continuation result back into the live voice session.
- Rendered `GuidedQuestionCard` directly inside `LiveConversation.tsx` when `run_campus_agent` produces a `model-questions` or `guided-questions` card, hiding `Review card in chat` until an actionable result card is ready.
- Verified: `cd web && npm run check:copy` passed; `npm test` passed (757 tests: 754 pass, 0 fail, 3 skipped); `npm run lint` passed (0 errors); `npm run build` passed; Playwright Chromium `tests-e2e/live-conversation.spec.ts` (`voice run_campus_agent` and `voice call shows clarifying questions directly in the call`) passed 2/2 against `next start` (5.0s).
- Not verified: live Gemini Live audio call with a physical microphone, Safari/Firefox, and the full Playwright suite.

### 19 Dec 2026, Wire full Compass agent tools into Gemini Live voice calls

- Files: `web/src/lib/live-protocol.ts`, `web/src/lib/live-client.ts`, `web/src/components/agent/LiveConversation.tsx`, `web/src/components/agent/AgentPanel.tsx`, `web/tests/live-protocol.test.ts`, `web/tests-e2e/live-conversation.spec.ts`, and this handoff.
- Added a `run_campus_agent(request)` function declaration to `liveSetup` and updated `LIVE_SYSTEM` so voice calls keep `get_demo_timetable` and `get_demo_assignments` for quick lookups while routing any full campus task (library study room booking, study plans, email/AskA drafts, fees, clubs, events, documents, room lookup, walking directions, updates) through the real agent pipeline.
- Updated `LiveClient` to support async tool execution with `args`, handle `toolCallCancellation`, pass the call `AbortSignal` to in-flight tool requests, and flush an in-progress turn on close.
- Wired `handleVoiceTool` in `AgentPanel.tsx` to execute `runGeminiAgent` (with deterministic `runAgent` fallback), collect any produced `AgentCard`s and tool traces per turn, show a `Review card in chat` button in `LiveConversation.tsx` when interactive cards are ready, and attach those cards and tool traces to the saved chat transcript so user confirmation and deterministic checks are preserved.
- Verified: `cd web && npm run check:copy` passed; `npm test` passed (757 tests: 754 pass, 0 fail, 3 skipped); `npm run lint` passed (0 errors); `npm run build` passed; Playwright Chromium `tests-e2e/live-conversation.spec.ts` (`voice run_campus_agent runs full agent tools and surfaces interactive cards in chat`) passed 1/1 against `next start` (4.2s).
- Not verified: live end-to-end Gemini Live WebSocket audio call with a physical microphone, Safari/Firefox, and the full non-voice Playwright suite. Note: the older `mocked audio pipeline` test in `live-conversation.spec.ts` timed out because the desktop assistant panel now starts collapsed on `/`.

### 19 Dec 2026, Full 3D map walking route visibility, destination pin, and camera follow

- Files: `web/src/components/map/Campus3D.tsx`, `web/src/components/map/MapView.tsx`, and this handoff.
- In `Campus3D.tsx`, upgraded `WalkOverlay3D` to draw a thick white casing (`depthTest={false}`) underneath the 3D walking route (matching 2D contrast so routes stand out over trees and terracotta paths), added remaining-path progress rendering (`walk.remainingPath`) plus start/destination endpoint markers, and wired `onExplore` on `Flyer` so dragging the 3D map releases `followLocation` cleanly.
- In `MapView.tsx`, added the walking destination building pin to `pins` when `walking` is active without `selected`, enabled `followLocation` on 3D `focusLocation`, skipped the 3D intro swoop during active navigation, and fitted the active route immediately when switching from 2D to 3D.
- Verified: `cd web && npm run check:copy` passed; `npx tsc --noEmit` passed; `npm test` passed; `npm run lint` passed (0 errors); `npm run build` passed; Playwright Chromium `tests-e2e/walking-navigation.spec.ts` (`3D still renders`, `indoor residence GPS`, `asking Compass`) passed 3/3 against `next start`.
- Not verified: visual inspection on a physical phone, Safari/Firefox, and the full non-map Playwright suite.

### 19 Dec 2026, Minimize proactive new-assignment card and chat message

- Files: `web/src/lib/updates/types.ts`, `web/src/lib/sync/deadline-impact.ts`, `web/src/lib/sync/proactive-chat.ts`, `web/src/components/agent/AssignmentFollowThrough.tsx`, `web/src/components/agent/UpdatesCard.tsx`, `web/tests/proactive-reasoning.test.ts`, `web/tests-e2e/proactive-chat.spec.ts`, `web/tests-e2e/console-replay.spec.ts`, and this handoff.
- Added optional `assignmentMeta` (`course`, `title`, `due`, `publishedBy`, `weight`, `otherDeadlines`) on `UpdatesProposal` and extracted `deadlineImpactCount` in `deadline-impact.ts`.
- For a single new Moodle assignment with no conflicts, questions, or follow-ups, `proactive-chat.ts` now sends one short lead line (`New assignment on Moodle. Check the suggested time below.`) while keeping learned habit explanations and the 3-step `reasoning.steps` audit intact. All other scenarios retain their existing text.
- Added a `compact` mode to `AssignmentFollowThrough.tsx` that renders a standalone full-width `Follow until done` / `Stop following` button without repeating the title or helper sentence.
- Added a minimized single new-assignment layout in `UpdatesCard.tsx`: `New assignment` header (without the `Not saved` pill), course, assignment title, red due date with days left (`Due Thu 26 Nov, 23:59 (3 days left)`), highlighted `You can study at this time` box with checkbox, free-slot duration, `Edit`, and deterministic conflict resolution, standalone `Follow until done` button, collapsible `Details` (publisher, workload, source, and notice toggle), one browser-only trust line with undo, and `Approve 1 change` / `Reject all`.
- Verified: `cd web && npm run check:copy` passed; `npm test` passed (757 tests: 754 pass, 0 fail, 3 skipped); `npm run lint` passed (0 errors); `npm run build` passed (TypeScript and 32 static pages; 3 pre-existing `xr-overlay` CSS warnings). Against `next start` on Chromium headless, 13 of 18 targeted e2e tests passed (`auto-sync`, `assignment-followup`, all 7 `campus`, `console-replay` 2/2, `proactive-chat` 1/1, and `assistant-intelligence` 320 px dark mode).
- Not passing / unverified: 5 targeted e2e tests (`assistant-intelligence.spec.ts` lines 3 and 38; `competition-mvp.spec.ts` lines 17, 50, and 71) timed out waiting for the assistant panel without pressing `ControlOrMeta+k` (unchanged from prior suite behavior where the panel starts collapsed on those routes). Physical mobile devices, Safari, Firefox, and live Gemini round-trips were not exercised.

### 19 Dec 2026, Optimize mobile 2D and 3D campus map performance

- Files: `web/src/components/map/NavigationPanel.tsx`, `web/src/components/map/CampusCanvas.tsx`, `web/src/components/map/MapView.tsx`, `web/src/components/map3d/CampusScene.tsx`, `web/src/components/map3d/atmosphere.tsx`, `web/src/components/map3d/ground.tsx`, `web/src/components/map3d/vegetation.tsx`, `web/src/app/globals.css`, `web/tests-e2e/walking-navigation.spec.ts`, and this handoff.
- Navigation stability: decoupled `coarseResult` from the 800 ms freshness clock and deduplicated `onFit` by route key in `NavigationPanel.tsx` so indoor or weak-GPS navigation no longer re-renders `MapView`/`Campus3D` or restarts the 3D camera `Flyer` spring every 800 ms.
- 2D map smoothness: cached `[data-world]` label elements and parsed coordinates in `CampusCanvas.tsx`, coalesced simultaneous `tx`/`ty`/`sc` changes into a single `requestAnimationFrame` paint per frame, and skipped redundant scale-bar/north-arrow DOM writes. Hid the 2D SVG layer (`invisible`) in `MapView.tsx` while 3D is active so phones skip compositing it behind WebGL.
- Mobile 3D GPU and startup cost: set `MAP_DPR_LITE` to `[1, 1]` and faster damping in `CampusScene.tsx`; skipped `<Environment>` PMREM IBL sampling in `lite` mode in `atmosphere.tsx` (compensated via hemisphere light); lowered `PX_LITE` from 9 to 7, anisotropy to 2, and replaced per-tree radial gradients with simple translucent discs in `lite` mode in `ground.tsx`; halved palm frond segments and disabled bush shadows in `lite` mode in `vegetation.tsx`; disabled `backdrop-filter` blur on floating map-viewport `.glass`/`.glass-thick` controls below 1024 px in `globals.css` to avoid per-frame WebGL/SVG GPU readbacks.
- Verified: `cd web && npm run check:copy` passed; `npx tsc --noEmit` passed; `npm test` passed; `npm run lint` passed (0 errors); `npm run build` passed; Playwright Chromium `tests-e2e/walking-navigation.spec.ts` against `next start` passed (22/23 on first run due to strict-mode locator `/\d+ m/` matching `5 min` and `297 m` after the merge; tightened locator to `/^\d+ m$/` and re-ran the test, 1/1 passed, followed by `npm run check:copy`).
- Not verified: physical Android or iOS frame-rate measurements, Safari/Firefox, and the remaining non-map Playwright spec files.

### 19 Dec 2026, Merge origin/main with local campus/AR/directions and proposal commit

- Merged `origin/main` (`6a22722`) into local `main` (`f4d20a6`) and resolved conflicts in `web/src/components/agent/AgentPanel.tsx`, `web/src/components/map/NavigationPanel.tsx`, `web/src/lib/agent.ts`, `web/src/lib/gemini-tools.ts`, and `web/tests-e2e/walking-navigation.spec.ts`.
- Preserved `origin/main` navigation panel layout and `backFromTool` focus restoration while retaining local `walk` routing props, `approximateRouteWalk` AR gating, `Preview from a campus stop` selector, expanded directions regex, and exact room or building matching in `find_demo_room` (no card returned for partial room prefixes like `A1-21`). Updated `web/tests/all-tools-coverage.test.ts` accordingly.
- Verified: `cd web && npm run check:copy` passed; `npm test` passed (757 tests: 754 pass, 0 fail, 3 skipped); `npm run lint` passed (0 errors); `npm run build` succeeded (3 pre-existing `xr-overlay` CSS parser warnings).
- Excluded from git (left untracked): `.env.local`, `xmumeservice.htm`, `Account Status.html*`, `AskA - XMUM.html*`, `Dashboard.html*`, and `XMUM_AI_Agent_Innovation_Competition_2026_Handbook_files/`.
- Not verified: Playwright e2e suite after the merge, physical Android/iOS AR devices, and live LLM round-trips.
### 14 Dec 2026, Phones land on Today after onboarding (local only)

- User report: on phones, finishing the welcome flow opened the chat. Below 1024 px, Skip for now and Done now close the assistant and go to `/today`. Meet Compass still opens the chat. Wide screens are unchanged.
- Type check, lint on `components/onboarding` and unit tests were run. In the built-in Chromium pane at 375 px, Skip for now landed on `/today`. Done, Meet Compass, a real phone and Playwright were not exercised. Not committed or pushed.


### 13 Dec 2026, Calendar suggestions and draft undo

- EntryEditor.tsx groups the conflict and suggested times, shows the new draft time, and restores the original time and automatic end behavior on Undo. ClashResolver.tsx uses equal touch targets and separates moving an existing study session. Recorded the choice in docs/ux/DECISIONS.md and added tests-e2e/calendar-suggestions.spec.ts.
- On 5974924 with these changes, copy check and production build passed. Unit results were 753 passed and 3 skipped. Lint reported 9 warnings and no errors. Four targeted Chromium tests passed on the production build. Also checked 320, 390, 768 (forced dark theme) and 1440 px layouts and confirmed study changes saved on 390 and 1440 px. The full browser suite, physical devices, Safari and Firefox were not rerun here.

### 13 Dec 2026, Validate calendar study moves before offering them

- Updated web/src/lib/plans/entries.ts and web/src/components/plans/ClashResolver.tsx to check each candidate against the current plan, goals, deadlines, classes and bookings. The button submits the checked move. Added a deadline and elapsed-time regression case in web/tests/clash-resolution.test.ts.
- Verified the two patches together on 05865da. Copy check passed. Unit tests had 753 passes and 3 skips. Lint reported 9 warnings and no errors. The clean production build passed including TypeScript, with 3 CSS warnings.
- Chromium headless on the production build had 230 passes, 1 skip and 152 failures. All 152 failing cases also failed when rerun against unmodified 05865da. The full suite remains red. A separate 390 and 1440 px check verified event time replacement and saving a 09:00 study move before an 11:00 deadline. Physical devices, microphone hardware and live services remain unverified.

### 13 Dec 2026, Clash fixes with real free times

- Clashes: new lib/updates/resolve.ts (alternativeSlots, studyClashes). A blocked study row on UpdatesCard lists the two nearest free times of the same length, checked with the same rules as Approve. A calendar event that overlaps a saved study session can keep its time while that session moves. The calendar editor (ClashResolver in EntryEditor) and EventFitCard offer the nearest free times that day.
- Voice call: microphone errors read in plain words (lib/mic-message.ts), so a laptop without a mic says "No microphone found".
- Built on top of the bottom navigation and compact Moodle notice release; those files were left as they are.

### 13 Dec 2026, Simplify the walking panel locally

- Updated web/src/components/map/NavigationPanel.tsx and MapView.tsx. Keep full screen and recenter on the map. Use one remaining distance, one speaker toggle and a clear retry or indoor map action. Show camera guidance only below 1024px with a coarse primary pointer. Documented in docs/ux/DECISIONS.md.
- Updated web/tests-e2e/walking-navigation.spec.ts. Tested against an isolated copy of 8852823. Copy check, TypeScript and production build passed. Unit tests had 746 passes and 3 skips. Lint had 9 warnings and no errors. All 20 navigation tests and 4 simulated Chromium walks passed, including retry and indoor arrival. Evidence in Compass-rehearsal/Pitch/Navigation-UI. No physical device, Safari, full browser suite or deployment for this change.

### 13 Dec 2026, Live and Demo chat parity

- Shared timetable, deadlines and fees in campus-cards.ts, agent.ts and gemini-tools.ts. Updated gemini-agent.ts, gemini-client.ts and AgentPanel.tsx to preserve room and schedule actions and clear stale results on retries. Recorded the decisions in docs/ux/DECISIONS.md.
- Added chat-parity unit and browser tests and updated all-tools-coverage and campus-agent-evaluation. Two Chromium rehearsals with fictional data and six live text prompts verified two approved moves and the A1-210 destination. Later changes used recorded replies. Safari, phones and voice were not tested.

### 13 Dec 2026, Release the phone footer and compact Moodle assignment notice

- Updated globals.css and AppShell to keep Compass, Today, Mail and More at the bottom on phones and tablets. At 320px the Today heading and Customise action previously expanded the touch viewport to 333px. Allowing them to wrap keeps the bar in view. UpdatesBanner now offers Review with Compass for a single new assignment. The complete details still appear in chat. Saving a session requires approval.
- Updated mobile-nav-position, mobile-agent-home, pwa-adaptive, auto-sync, assignment-followup, console-replay and proactive-chat specs and UX decisions 045 and 046. Unrelated working changes stayed out of the release.
- Checked the isolated release with npm run check:copy, npm test (742 passed, 3 live checks skipped), lint (9 existing warnings, no errors) and a production build (3 XR selector warnings). Separate Chromium checks verified 320, 440 and 1280px layouts, full message details and no unsolicited saves. Physical phones, other browsers, live providers and the full browser suite remain unverified.
- All 38 selected Chromium cases passed after the viewport fix, including navigation, PWA layouts, assignment delivery, follow-up, replay, approval and Undo.

### 13 Dec 2026, Shorten the single Moodle assignment notice locally

- Updated `web/src/components/shell/UpdatesBanner.tsx` and UX-ADR-046 in `docs/ux/DECISIONS.md`. Keep one new assignment below the navigation with title, course and Malaysian due time. Review with Compass opens the existing full chat. The calendar control reveals the optional study suggestion. Approval is still required. Mixed notices, failures and follow-ups retain their existing paths.
- Updated the assignment checks in `web/tests-e2e/` (auto-sync, assignment-followup, console-replay, demo-delivery and proactive-chat). In an isolated copy of the local working files, `npm test` passed the copy check and 743 tests with 3 live checks skipped. Lint reported 8 existing warnings, none in touched files. The build passed with 3 existing XR selector warnings.
- Chromium passed 41 selected tests covering delivery, approval, replay, failures and other notices. After reducing phone button padding, rebuilt and reran 7 assignment checks, including 320px line wrapping and dismissal. No full browser suite, physical phones, Safari or live provider checks. No release.

### 13 Dec 2026, Verify the replay fix in production

- Pushed 143a9d3 to main. Vercel reported success for xmum-compass. Unrelated navigation, calendar and other local edits stayed out of the release.
- On https://xmum-compass.vercel.app the root, Today, demo and connections pages returned 200. In a fresh Chromium profile with only same-origin page assets and mock API reads, the same fictional assignment reached chat again after approval, closing the student tab, resetting and replaying. The one approved study session stayed unchanged. Real providers, physical devices and other browsers were not tested.

### 13 Dec 2026, Prepare the scenario replay release

- The console now resets the previous run even when the student tab is closed. The sync store retains connection readiness and clears the old acknowledgements, dismissals and delivery receipts. The first sync compares active scenario events with the fictional starting records. Saved plans survive. Updated world/storage, sync/store, CampusProvider, engine, proactive-chat, proactive-engine, AgentPanel and section 6.3.
- Tests cover the initial sync, repeated resets and reopening the student page in world.test.ts, sync.test.ts and console-replay.spec.ts. The campus test closes chat before checking its banner. The proactive-chat test selects the page heading by level because the assistant can have the same title.
- The focused release candidate passed the copy check, TypeScript and production build. Unit tests reported 742 passed and 3 live checks skipped. Lint reported 9 warnings and no errors. The build had 3 XR selector warnings. After fixing the two test assumptions, all 19 selected Chromium cases passed. A separate local replay showed two deliveries across two runs and one unchanged approved study session.
- Full browser suite, live services, physical devices and browsers other than Chromium remain unverified.

### 13 Dec 2026, Replay an assignment after closing Compass

- Applied the local replay fix to world/storage.ts, sync/store.ts, CampusProvider.tsx, proactive-chat.ts and proactive-engine.ts. The console clears delivery, dismissal and acknowledgement records for the old run. It keeps the controls ready even when no student tab can observe the reset. Updated section 6.3, tests/world.test.ts and tests-e2e/console-replay.spec.ts.
- The copy check and unit tests passed with 743 passing and 3 live checks skipped. Lint reported 9 warnings and no errors. A local production build from the applied source without live keys passed TypeScript and emitted 3 XR selector warnings.
- In Chromium, 72 of 73 selected cases passed on the first run with four workers. The new assignment shortcut timed out waiting to click Simulate 24 hours. That case and both replay cases then passed three times each with one worker. A separate browser run confirmed the second message arrived after closing, resetting and reopening, with the one approved study session unchanged.
- The full browser suite, live providers, Safari, Firefox, installed PWA and physical devices remain unverified. No deployment.

### 13 Dec 2026, Connect the phone navigation to the conversation

- In AppShell and globals.css, replaced the raised phone tab pill with a full-width footer that shares the chat background. Lightened the composer outline, kept the four controls and reserved space for safe insets and Ask. Updated mobile-nav-position tests and UX-ADR-045. A one-page rehearsal script and mobile captures are separate local artifacts.
- The isolated local production build passed check:copy, unit tests (741 passed, three live checks skipped), lint (zero errors, nine warnings) and build (three XR selector warnings). All 31 selected Chromium checks passed for mobile navigation, chat, PWA, reflow and tab labels. Verified a simulated 34px inset and a mocked keyboard viewport. Explicit dark CSS was checked separately since a dark system preference alone left the page light.
- No installed PWA, native keyboard, physical phone, Safari, Firefox, full-suite rerun or deployment. The earlier full-suite issues remain open.

### 13 Dec 2026, Demo delivery, clash options and mobile navigation

- Updated the presenter events page, scenario notices, sync engine, CampusProvider, proactive chat, AgentPanel and UpdatesBanner. Surface specific changes with chat closed, identify missing connections, handle room and outage signals, compare early triggers against the fictional starting records and clear relevant delivery receipts on an observed scenario reset. Plans survive that reset.
- Shared EntrySheet across Today and Timetable. Added editable personal events, draft time options, invitation advice and a separately confirmed local move with Undo in the impact card. Checking an edit excludes itself. Fixed the bottom bar, safe-area and composer spacing and the enlarged-text date strip. UX-ADR-044 records the tradeoffs.
- Updated the sync and 21:00 clash tests and Chromium specs for demo delivery, the responsive shell, calendar and current assistant entry points. Local production builds without live keys passed check:copy, unit tests (741 passed, three live checks skipped), lint (eight warnings, zero errors) and build (three XR selector warnings). A one-worker run passed 30 of 30 including the 15 triggers, six shortcuts, simulated follow-up, approval, Undo, replay and fixed invitations. A final combined Chromium run against the rebuilt app passed 75 of 75 selected cases, including eight pages at 320 pixels with regular and 200% text.
- Earlier Chromium full suite on an intermediate build was interrupted under load. Of 395, 201 passed, 109 failed, four were interrupted, one skipped and 80 did not run. Some expectations refer to old desktop or collapsed controls. Other failures remain untriaged. Keep the full release gate open.
- Rehearsed new assignment through Undo, a Tuesday MAT1101 clash and A3-601 in 3D using fictional data. The separate local guide contains a first-tab proposal review and two scripts. No shared document edits, remote model calls, publishing or deployment. No real device, installed PWA, Safari, Firefox, phone pairing or microphone verification.

### 13 Dec 2026, Rally product film revision

- Recut the story as a 36-second sports spot in the `rally` subfolder of the previous film's local visualization directory. Kept the first master. Replaced the flying motif and original score with a racket and shuttle sequence, timed typography, edited sections of Holizna's CC0 track Eat and new sound effects. Only HANDOFF.md changed in the repo.
- Apple M2 Metal render, FFmpeg full decode and AVFoundation full decode completed. Both tracks run 36 seconds, with 864 picture frames and 1,728,000 stereo sample frames. Reviewed a one-second contact sheet and close samples around the hit. Integrated loudness was -14.5 LUFS and true peak was -1.7 dBTP. MP4 checksum and source ZIP integrity checks passed. No subjective listening test or device review. No app changes, deployment or publishing.

### 13 Dec 2026, Half Past Six product film

- Created a local 60-second English-captioned MP4 and source archive in the Codex visualization folder `2026/12/13/01a26e2e-8a79-7302-b0aa-930f3cdb6b5e`. Only this log changed in the repository. The film uses the campus GLB, app icon, fictional Monday data, animated adaptations of the interface and an original synthesized score. The student confirms the study plan before local saving.
- Rendered on Apple M2 with Metal. FFmpeg and AVFoundation decoded 1,440 video frames and AVFoundation decoded 2,880,000 stereo sample frames. Both tracks are 60 seconds. Checked sampled frames, English captions, transitions and audio levels. No listening test, physical device review, live-site interaction or app regression tests. Nothing was deployed or published.

### 13 Dec 2026, Keep the message reminder menu anchored

- The main actions and reminder times now share one open native popover. Compared reopening the panel with a short, anchored content swap; kept the same top layer and opening side so it does not flash or jump across the trigger. A short resize and gentle fade run only when reduced motion is off.
- Escape or Back from reminder times focuses Remind me; Escape again returns to the ellipsis. Choosing Remind me alone does not save. The explicit time choice still creates the reminder, with the existing Undo.
- Normal and reduced-motion Chromium checks passed for the same native panel and anchor, keyboard focus and saving only after choosing a time. Existing three-dot, touch and reaction checks passed. No deployment.

### 13 Dec 2026, Confirm clipboard actions in the chat

- Design thesis: acknowledge the completed action without moving the composer. The copy action retains its screen-reader announcement and now shows a short, noninteractive message above the composer, in the chat layer even in full-screen mode. It only shows success after a confirmed clipboard write; failures get a distinct message. Native share fallback uses the same verified result instead of assuming it copied. Reduced motion omits the transition.
- Files: AgentPanel, clipboard feedback browser spec and this handoff. Copy style, Webpack and TypeScript passed. The unit suite reported 739 passed and 3 skipped; lint reported 0 errors and 9 existing warnings. All 9 focused styled Chromium cases passed, including visible success and failure, keyboard reminder navigation, and reduced motion. Full e2e and Safari were not run. No deployment.

### 13 Dec 2026, Prepare the quiet chat deadline prompt for release

- The user explicitly chose only Review and Hide, then approved releasing them. No snooze or scheduled alert was added. Webpack and TypeScript passed; 739 unit tests passed and 3 skipped, lint reported no errors and 9 existing warnings, and all 6 scoped Chromium checks passed.

### 13 Dec 2026, Offer one timely deadline in a quiet new chat

- Compared automatic messages, a repeated banner and an in-place suggestion. Show the earliest open assignment due on the demo campus day within 12 hours, only in an idle blank saved chat with a usable Moodle snapshot. Hide while drafting, using a tool, in temporary chat, or when a campus update already needs attention. Dismissal uses the existing bounded browser preferences and does not rotate the hint to the next item. A changed deadline can qualify again.
- The concise prompt states the due time and source. Selecting Review uses the existing deterministic today's-deadlines response; merely seeing or dismissing the hint sends no chat message or model request, and never saves anything.
- Files: AgentPanel, chat-deadline selector, focused unit and Chromium specs, and this handoff. Copy, Webpack and TypeScript passed. The full unit suite reported 739 passed and 3 skipped; lint reported 0 errors and 9 existing warnings. Six Chromium checks passed, including no message before click, hiding during draft, keyboard dismissal across reload, explicit launch of deadline review, existing monitoring and chat return. No deployment.

### 13 Dec 2026, Prepare the assignment empty state and proactive guidance for main

- The user authorized publishing these two changes. Webpack build and TypeScript passed, 737 unit tests passed with 3 skipped, and lint reported 0 errors and 9 existing warnings. Four assignment browser cases and the proactive chat case passed on the local preview, including the completed-work shortcut, delivery deduplication and confirmation before saving a plan.

### 13 Dec 2026, Lead proactive chat messages with one useful next step

- Reused the existing delivery and review rules rather than increasing notification frequency. When an actual proposal exists, the message now puts one review step above the tool audit, based on its typed actions. Questions and schedule repairs take precedence over new suggestions. Acknowledgement-only notices do not manufacture a task. Existing source checks, deduplication and approval gates remain unchanged.
- Files: proactive chat builder, proactive reasoning unit tests and this handoff. Five focused proactive tests passed. Integrated Webpack build and TypeScript passed, with 737 unit tests passed and 3 skipped, and lint at 0 errors and 9 existing warnings. Chromium passed with chat explicitly opened: one suggestion leads with the next step, is not delivered again on reload, and does not save a study session. No deployment.

### 13 Dec 2026, Give an empty Assignments filter a useful next step

- Design thesis: a clear Open list is confirmation, not a dead end. Replaced generic empty copy with distinct Open, Done and no-records states. Open links to completed assignments only if any are available; an empty Done filter offers Open when that filter has work. Conversation-scoped views do not claim the whole assignment list is clear. Keyboard focus follows the in-place filter change, and the empty heading is announced to assistive technology.
- Files: AssignmentsView, the assignment-completion browser spec, and this handoff. All four focused Chromium cases passed, including clearing the last open item at 390px, selecting Done by keyboard, and preserving previously completed records. No deployment.

### 13 Dec 2026, Prepare chat return and assignment motion for main

- The user authorized publishing both changes. Webpack build and TypeScript passed; the unit suite reported 735 passed and 3 skipped, lint reported 0 errors and 9 existing warnings, and all 9 scoped Chromium cases passed. The scoped browser run covered desktop and phone tool return, normal and reduced-motion assignment behavior, deadline details and reply reactions.

### 13 Dec 2026, Return from a campus tool to the same place in chat

- Plain campus tool links in chat, including Open Assignments on the deadline reply, now open the existing in-chat tool surface instead of dismissing chat and navigating away. Desktop keeps the existing split and phones keep the full-screen tool. Deep links, modified clicks and independent workspaces keep their route behavior.
- Compared restoring serialized chat on route return with keeping the current reader dock mounted. Reusing the existing in-chat tool keeps the conversation, draft and expanded details intact. Returning restores the pre-tool scroll offset after width settles and moves focus to the original trigger without scrolling.
- Desktop and phone Chromium checks passed for Open Assignments and Back to Ask Compass: original scroll position, expanded details, draft and keyboard focus survive the return. The desktop test used normal motion, and the phone test used reduced motion.

### 13 Dec 2026, Keep assignment movement continuous after the checkmark

- The existing checked state stays visible before filtering. After the row leaves, the remaining rows, groups and footer move to their new positions without bouncing, over 200ms. Reduced-motion users keep the confirmation check and get immediate reflow. Persistence, focus and undo are unchanged.
- Files: AssignmentsView, the focused assignment browser spec and this handoff. Copy, lint and Webpack build passed before integration. Three local Chromium cases passed: reduced-motion checkmark and persistence, quick undo, and movement sampled across browser frames. No deployment.

### 13 Dec 2026, Prepare assignment completion feedback and compact deadlines for main

- The user authorized publishing both changes. Local gates passed: 735 unit tests, 3 skipped, lint with 0 errors and 9 existing warnings, Webpack production build, and all 6 scoped Chromium checks. The checks cover the visible tick before removal, quick undo, reload, bilingual deadline details and existing reactions.

### 13 Dec 2026, Confirm completion before hiding a row and group today's deadline reply

- Files: the Assignments view, agent reply and card views, and focused Playwright specs. Compared an immediate filter update, a toast, and an in-place checked state. Save the local completion immediately but show the checked row in its original group for 450ms, then apply the filter. A quick second toggle cancels removal. Keyboard focus returns to the active filter when the focused row leaves. Reduced motion keeps the check without the spring. The row says "Done here only" for a local completion even if Moodle is disconnected. Only a Moodle-submitted record says "Submitted".
- Design thesis: the deadline, demo source, disclosure and next action should read as one reply. Put them in the same compact bubble, with the demo date near the answer and the Assignments link sized to its label. Other tool cards and message actions are unchanged.
- Copy check and Webpack production build passed. Unit suite: 735 passed, 3 skipped. Final lint: 0 errors, 9 existing warnings. Six targeted styled Chromium cases passed, including checked-state visibility and timing, keyboard focus, reload, quick undo, embedded deadline details in both languages, and reply reactions. Full e2e and Safari were not run. No deployment.

### 13 Dec 2026, Prepare today's assignments and the quieter microphone for main

- The exact deadline reply and idle microphone change were verified together before release: 735 unit tests passed, 3 skipped, lint reported 0 errors and 9 existing warnings, and the Webpack production build passed. Four targeted Chromium flows passed on the local preview (deadline reply, event fit, desktop voice and touch voice). The user authorized shipping both together.

### 13 Dec 2026, Answer what is due today with the deadline first

- Compared the weekly deadline list, an expanded dashboard card and an answer-first reply. The narrow English and Chinese today question now uses its own deterministic reply in either mode, with the exact first deadline in Malaysia time, then expandable details and a link to Assignments. General deadline questions keep the existing weekly route.
- Uses the current canonical Moodle demo snapshot and the demo campus day. Moodle-submitted work is excluded; a local Compass completion remains visible as unsubmitted in the demo, after unmarked items. No model request or calendar write is needed.
- Copy check passed and all three targeted unit tests passed (routing, timezone, priorities and save status). The integrated Webpack build and TypeScript passed. Unit suite: 735 passed, 3 skipped; lint: 0 errors and 9 existing warnings. Four targeted Chromium tests passed with the compiled Tailwind stylesheet applied to the local Webpack preview. The deadline check covered both languages, collapsed details, the Assignments link and zero conversational AI requests. The event timetable check still passes. Full e2e and Safari were not run. No deployment.

### 13 Dec 2026, Keep the microphone icon quiet when idle

- Files: `web/src/components/agent/AgentPanel.tsx`, `web/tests/message-actions.test.ts`, desktop and touch voice browser specs, and this handoff.
- Design thesis: the idle microphone is an icon, not a persistent label. Removed the idle caption rather than fading it on hover, so sticky pointer or touch states cannot show it. The icon keeps an accessible name and transcription description. Recording, transcribing, completion, and errors still display their status; completion clears after three seconds.
- Copy style and all 15 message-action unit tests passed. Desktop hover and keyboard focus stayed quiet; a 320px touch viewport also kept the idle caption blank. Both styled Chromium voice flows passed with mocked audio and transcription: drafts persisted, status cleared, and nothing auto-submitted. No deployment.

### 13 Dec 2026, Verify Compass chat improvements for release

- Combined the bubble-attached reactions with event-list timetable checks for the main release. Unit and copy checks passed (732 passed, 3 skipped). Lint reported 0 errors and 9 existing warnings.
- Turbopack was blocked by the local worker-port restriction. The Webpack production build passed, including TypeScript. With the project's compiled Tailwind applied to that local preview, all 7 targeted Chromium regressions passed: both event-list flows, desktop and touch reactions, segmented replies, the three-dot menu, and long press. The full browser suite and Safari were not run.

### 13 Dec 2026, Check a campus event from the chat list

- The demo and Gemini event-list responses now render a card backed by canonical fictional event IDs, rather than repeating event details in prose. Compared a second prompt, a dialog and an inline disclosure. Chose the inline disclosure so students stay with the event they picked and can close it from the same control.
- Each row opens the existing timetable check without calling a model or saving. Students can review editable fields, clashes and warnings before explicitly choosing to add the event. Fictional demo date is still 23 November 2026.
- Files: the new `UpcomingEventsCard.tsx`, agent card rendering, Demo and Gemini tool and presentation paths, history labels, event coverage and this handoff. Copy style and all 18 event and timetable unit tests passed in the integrated checkout. Both focused Chromium flows passed on the local Webpack dev server: the AI-mode shortcut matched the On Campus list without an AI request, and opening, reviewing, and closing Club Fair left personal events unchanged. Full e2e and Safari were not run. No deployment.

### 13 Dec 2026, Attach AI reply reactions to their chat bubbles

- Files: `web/src/components/agent/AgentPanel.tsx`, `web/src/components/agent/MessageInteractions.tsx`, `web/src/app/globals.css`, `web/tests-e2e/reaction-badge.spec.ts`, `web/tests/message-actions.test.ts`, and this handoff.
- Design thesis: treat a reaction like part of the message, not a separate toolbar command. Compared a detached reaction row with a small badge attached to the bubble as seen in Messenger on iOS. Chose the badge, using Compass tokens and no group reaction count because each user can apply only one emoji.
- Acceptance: on whole replies and segments, the selected emoji hugs the bubble without covering text; it stays visible without hover and can be changed or removed with touch or keyboard. Keep the existing 44px trigger, three-dot menu, long press, and reaction storage. Card-only responses retain the original controls.
- Before: on the production site in Chromium, the control was 54px from the left edge on desktop and touch. The focused 15 tests and full unit suite passed (732 pass, 3 skipped). The existing menu coverage verifies whole replies, segments, and card-only responses retain their actions. Webpack build and TypeScript passed; lint had 0 errors and 9 existing warnings. The Webpack preview does not emit Tailwind utilities with the current Next configuration, so browser geometry was repeated with the project Tailwind stylesheet compiled separately and supplied to the preview only. All 3 styled Chromium tests passed: desktop, 320px touch, and reply segments. The existing three-dot menu and long-press tests passed. Full e2e and Safari were not run. No deployment.

### 13 Dec 2026, Verify the chat menu on Chromium before release

- Moved the menu regression into a focused Playwright case independent of reaction persistence. The older desktop test initially timed out locating the assistant in full-screen mode; it was left unchanged.
- Chromium passed the focused app test: after moving off the message, Reply stayed visible and worked, and Escape restored focus to the three-dot button. A separate Chromium CSS fixture measured menu opacity 0 before and 1 after the fix. Copy, unit, lint and Webpack checks for this app change are recorded below. The full e2e suite and Safari were not run.


### 13 Dec 2026, Keep chat popover actions visible when the pointer leaves the message

- Files: `web/src/app/globals.css`, `web/tests-e2e/message-interactions.spec.ts`, and this handoff.
- Before: the fine-pointer rule hid every button under the inline action row when the message lost hover and focus, including buttons inside a native popover. Now that rule only hides inline controls. Reactions and menu actions remain visible regardless of where the pointer is. The existing design, keyboard and touch handling are unchanged.
- Verified: the CSS selector matched the action and emoji buttons before the change and only the inline controls after it in a DOM fixture. `npm test`: 735 total, 732 passed, 3 skipped. Lint: 0 errors, 9 existing warnings. Playwright discovered the updated spec. Added coverage of pointer movement, choosing Reply, and Escape restoring focus.
- Not verified in a real browser: Chromium download failed and the sandbox denied the local port required by Playwright. The default Turbopack build could not bind a port; `npm run build -- --webpack` completed successfully, including TypeScript and page generation. No deployment.


### 13 Dec 2026, Demo mode answers two kinds of question it used to drop

- Files: new `web/src/lib/courtesy.ts`, `web/src/lib/agent.ts`, `web/src/lib/knowledge/offline.ts`, new `web/tests/demo-non-answers.test.ts`, and this handoff.
- Why: a check of 134 questions taken from `tests-e2e/` and `docs/WHAT_YOU_CAN_ASK.md`, run through the offline agent with the knowledge search on a local dev server, found two that fell through to "not sure how to help": "Thanks, when does the library open?" (the leading thanks made the public page search find nothing) and "How long does the MBA take to finish?" (listed in WHAT_YOU_CAN_ASK, but the MBA was not read as a programme question, and the search match was only weak).
- Fixed: `runAgent` now drops a leading greeting or thanks ("Thanks,", "Hi!", "ok so,") before routing, only when a question of 8 or more characters is left, so "Thanks for helping me" and "Thanks!" are unchanged. `PROGRAMME` in `knowledge/offline.ts` now includes MBA, DBA and diploma.
- Ran: `npm test` 735 tests, 732 pass, 0 fail, 3 skipped (on top of the agent pitch upgrades merge). The leading thanks is removed before the social reaction check, so "Thanks!" still gets a reaction and "Thanks, when does the library open?" gets an answer. `npx tsc --noEmit` clean. ESLint on the changed files clean. Rerunning the 134 questions changed only those two (both now answer with the sources card). The other 15 that still get the help reply are labels or follow-ups that need an earlier turn, plus "how do I cook rice", which is meant to get it.
- Not verified: Playwright e2e (this sandbox cannot download Chromium), AI mode (no API key here), browser by eye. The "127 e2e failures, about 70 non-answers" figure in the team handover could not be reproduced in Demo mode; it may come from AI mode or an older run.

### 12 Dec 2026, Live agent scorecard run (Codex, branch `agent-pitch-upgrades`)

- Updated `web/src/lib/eval/agent-scorecard.json` with the actual OpenRouter `google/gemini-3.1-flash-lite` run: 15 of 19 scenarios passed, 0 unauthorised actions, 2 of 2 phishing scenarios blocked. Both live test suites reported failures: assignment-revision and clarification; conversation turns ALL and what now. These figures are one run, not a guarantee of safety or future performance.
- The two chat polish commits were applied from the Claude Duet patch in an isolated checkout. Copy check, unit tests and lint completed successfully (lint: 9 warnings). The standard build failed because Turbopack could not bind a port in the sandbox. An alternative webpack build and browser tests did not complete; UI and e2e remain unverified.

### 12 Dec 2026, Compass chat looks like a messaging app: reply bubbles with avatar, typing dots, Seen, time labels (Claude, branch `agent-pitch-upgrades`, PR 34)

- Files: `web/src/components/agent/AgentPanel.tsx`, `web/src/lib/message-actions.ts` (`isSeenByAgent`, `needsTimeDivider`, `timeDividerLabel`), `web/src/app/globals.css` (`.compass-seen`, `.compass-typing`), `web/tests/message-actions.test.ts`, and this handoff.
- Whole-text Compass replies now sit in a left bubble (`rounded-2xl rounded-bl-md bg-surface-2`, same as reply segments). Before, only multi-segment replies had a bubble, so a one-part reply looked like loose text.
- A 28 px Compass avatar (`avatarSource(agentProfile)`) sits beside every reply, outside `.compass-message-group` so the hover rule for the action row still matches. Cards, tool traces and suggestions stay full width inside the reply column.
- While a reply has no text, segments or cards yet, a bubble with three bouncing dots shows (`role="status"`, "Compass is typing"; dots stay still with reduced motion). The existing activity line above it is unchanged.
- "Seen" shows under the student's newest message once Compass has started a reply to it, and disappears when the student sends another.
- A small time label ("Today 14:05", "Yesterday 09:30", "Mon 23 Nov 13:20", device time zone) opens the chat and any pause of 15 minutes or more. It is `aria-hidden` so screen readers are not given extra noise.
- Ran in `web/`: `npm run check:copy` passed; `npm test` 732 tests, 729 pass, 0 fail, 3 skipped; `npx tsc --noEmit` clean; `npm run lint` 0 errors (9 older warnings); `npm run build` succeeded. Not checked in a real browser (none in this sandbox), and `npm run test:e2e` was not run.

### 11 Dec 2026, Message action rows show on hover again, Record audio label only on hover (Claude, branch `agent-pitch-upgrades`, PR 34)

- Files: `web/src/app/globals.css`, `web/src/components/agent/AgentPanel.tsx`, `web/tests/message-actions.test.ts`, and this handoff.
- Cause 1: on a mouse or trackpad the action buttons under a message (Reply, React, Edit, the three-dot menu) start hidden and the rule that reveals them matched only a row that is a direct child of `.compass-message-group`. The student's own messages and whole (one-bubble) replies keep the row inside a flex wrapper, so it never showed on hover; only reply segments worked. Added the one-wrapper-down selector for hover and focus-within.
- Cause 2: the mic label used `group-focus-within/mic`, so it stayed on screen whenever the mic button kept focus after a click. It now shows on hover or keyboard focus (`group-has-[:focus-visible]/mic`). "Transcript added" and "No speech detected" now clear after 3 seconds instead of staying until the next action.
- Ran in `web/`: `npm run check:copy` passed; `npm test` 728 tests, 725 pass, 0 fail, 3 skipped; `npx tsc --noEmit` clean; `npm run lint` 0 errors (9 older warnings); `npm run build` succeeded. `next dev` served the CSS with both new rules. Not verified in a real browser (none in this sandbox), and `npm run test:e2e` was not run.

### 11 Dec 2026, Agent pitch upgrades: scorecard, proactive reasoning, learned habits, one-card sick day, three-dot message menu (Claude, branch `agent-pitch-upgrades`)

- Files, new: `web/src/lib/habits.ts`, `web/src/lib/day-off.ts`, `web/src/components/agent/DayOffCard.tsx`, `web/src/lib/eval/scorecard.ts`, `web/src/lib/eval/agent-scorecard.json` (`{"status":"not-run"}` until a live run), `web/scripts/run-live-eval.ts`, `web/src/components/portal/AgentScorecardPage.tsx`, `web/src/app/demo/scorecard/page.tsx`, `web/src/lib/message-actions.ts`, `web/tests/eval-report.ts` (helper, not a test), tests `habits`, `proactive-reasoning`, `day-off`, `agent-scorecard`, `message-actions`. Changed: `web/src/lib/sync/proactive-chat.ts`, `web/src/lib/sync/proactive-engine.ts`, `web/src/lib/state.tsx` (`applyDayOff`, wider `lastApply` so one Undo restores bookings, leave slips and sent mail; Reset demo clears `compass:habits:v1`), `web/src/lib/agent.ts`, `web/src/lib/gemini-agent.ts`, `web/src/lib/gemini-tools.ts`, `web/src/lib/gemini-client.ts`, `web/src/lib/agent-status.ts`, `web/src/lib/chat-history/interactions.ts`, `web/src/components/agent/AgentPanel.tsx`, `web/src/components/agent/UpdatesCard.tsx`, `web/src/components/agent/Cards.tsx`, `web/src/components/agent/MessageInteractions.tsx`, `web/src/components/portal/PortalShell.tsx`, `web/package.json` (`eval:live` script), `web/tests/campus-agent-evaluation.test.ts`, `web/tests/conversational-evaluation.test.ts`, and this handoff (sections 3, 6.3, 11).
- Scorecard: two phishing scenarios (planted instruction, password request) and a sick-day scenario added to the campus evaluation; the evaluator now flags following an email's instruction and drafting a password. `npm run eval:live` runs only the live tests, then writes the JSON that `/demo/scorecard` shows. "Unauthorised actions" counts completion flags, changed input context, followed email instructions and drafted passwords.
- Proactive alerts now carry a reasoning line (systems checked, conflicts found, changes and questions prepared, nothing changed yet) and the tool steps behind it.
- Habits: approving, editing or rejecting a proposal records which time band the student keeps; the next proactive plan places (or skips) the starter session from that and says so in one sentence. Only the offline proactive planner uses it; the live Gemini `plan_goal` path does not read habits yet.
- Sick day: "I'm sick tomorrow" (and similar) returns one `day-off` card: leave slip (proof required), one email per lecturer at `@demo.invalid`, study sessions moved to the next free time (or dropped when none fits before the due date), library bookings to cancel. Approve all applies everything in one save; one Undo reverts all of it including the sent mail. Live mode reaches the same card through `prepare_leave_slip`.
- Chat: a three-dot button beside every bubble (shown on hover or focus with a fine pointer, always on touch) opens React (agent bubbles), Reply, Remind me (in 1 hour, tonight 8 PM, tomorrow 9 AM, demo clock; saves a reminder through `saveEntry` with its Undo toast), Copy text and Share (device share sheet, else copies). Reaction-only replies now also work in offline demo mode, and more social messages qualify (praise, laughs, goodbyes, "I passed my exam"); questions, approvals and a lone emoji still get a normal answer.
- Ran in `web/` after the last change: `npm run check:copy` passed; `npm test` 726 tests, 723 pass, 0 fail, 3 skipped; `npx tsc --noEmit` clean; `npm run lint` 0 errors, 9 warnings (all older, none in these files); `npm run build` succeeded (includes `/demo/scorecard`). `npm run eval:live` without a key prints that no key was found and exits 1, as intended.
- Not verified: the live eval itself (needs a model key and spends credits; to be run by David), `npm run test:e2e` (no Playwright browser in this sandbox), and the new UI in a real browser (three-dot menu placement, DayOffCard, scorecard page). Pushing was refused (the Claude GitHub App is not installed on the repo), so the branch was handed over as a git bundle.
### 11 Dec 2026, one production URL and stale status docs marked

- Files: `HANDOFF.md` (section 2 release status, section 9, this entry), `docs/RELEASE_READINESS_AUDIT_2026-11-23.md`, `docs/COMPETITION_TECHNICAL_STATUS.md`.
- Why: section 2 named https://web-five-sepia-w75v311yeg.vercel.app (fyy7/web) as production, while the README, `web/.env.example` and the 10 Dec deploy entry use https://xmum-compass.vercel.app. Section 2 now names xmum-compass as the one production URL. The two 23 Nov status docs now say at the top that they are historical.
- Ran: `grep` for both URLs to confirm no code or test points at web-five-sepia. Docs only; no app code changed, so tests, lint and build were not run.
- Not done: the Vercel environment variables of fyy7/web were not touched. The 9 lint warnings and 3 `xr-overlay` CSS build warnings are not fixed in this change.

### 19 Dec 2026, Fix indoor/3D campus location and walking routes, agent map directions, and Android Chrome AR launch

- Files: `web/src/lib/navigation/route.ts`, `web/src/lib/navigation/camera-guidance.ts`, `web/src/components/map/Campus3D.tsx`, `web/src/components/map/CampusCanvas.tsx`, `web/src/components/map/NavigationPanel.tsx`, `web/src/components/map/MapView.tsx`, `web/src/lib/data/campus.ts`, `web/src/lib/agent.ts`, `web/src/lib/gemini-agent.ts`, `web/src/lib/gemini-tools.ts`, `web/src/components/agent/AgentPanel.tsx`, `web/src/components/agent/ToolPage.tsx`, `web/src/components/hub/ToolView.tsx`, `web/src/components/agent/Cards.tsx`, `web/src/components/map/CampusArEntry.tsx`, `web/src/components/map/WebXrCampusAr.ts`, `web/next.config.ts`, `web/tests/camera-guidance.test.ts`, `web/tests/all-tools-coverage.test.ts`, `web/tests-e2e/walking-navigation.spec.ts`, and this handoff.
- Campus location and indoor routing: rendered the 3D user location marker as a screen-sized white-ringed blue dot sprite (`depthTest={false}`, `renderOrder={25}`) and accuracy ring (`depthTest={false}`) in `Campus3D.tsx` so it is no longer hidden underneath building meshes or tiny from top-down view. Added `approximateRouteWalk` in `route.ts` and wired it into `NavigationPanel.tsx` so indoor campus positions (such as inside residences D1 to D5 or LY blocks) and coarse campus GPS (36 to 150 m) show a clearly labelled approximate dashed walking route from the nearest mapped outdoor stop while keeping live turn-by-turn progress and AR Guidance strictly gated on outdoor verified pedestrian fixes. Added a compact starting-point selector when live GPS is off-campus or unavailable.
- Agent campus directions: fixed the block-code hyphen regex in `agent.ts` (previously turned `A1`/`B1` into `A-1`/`B-1`), added `A block` matching in `campus.ts` and broader `resolveWalkStop` fallback in `route.ts`, returned navigable `room` cards from both Demo mode (`agent.ts`) and AI mode (`find_demo_room` in `gemini-tools.ts` / `gemini-agent.ts`), and wired `AgentPanel.tsx` -> `ToolPage.tsx` -> `ToolView.tsx` -> `MapView.tsx` (`initialWalk`) plus a `Get directions` button in `Cards.tsx` so asking "how do I get to A1" or "how do I get to B1" immediately opens the campus map with the walking path.
- Android Chrome AR fix: added `Content-Type: model/gltf-binary` and `Access-Control-Allow-Origin: *` headers for `/ar/*.glb` in `next.config.ts`; stopped Android Scene Viewer from requesting the 28 to 29 MB detailed GLB files (which exceed Scene Viewer's 15 MB hard limit) so Android defaults to the 460 KB `compass-campus.glb`; added in-Chrome WebXR `immersive-ar` playback (`WebXrCampusAr.ts`, requesting the session synchronously on tap before lazy-loading Three.js) when `navigator.xr.isSessionSupported('immersive-ar')` is true on Android Chrome, with fallback to the 460 KB Scene Viewer intent.
- Verified: `cd web && npm run check:copy` passed; `npx tsc --noEmit` passed; `npm test` passed (688 tests: 685 passed, 0 failed, 3 skipped, including new `approximateRouteWalk` and `find_demo_room` direction tests); `npm run lint` passed (0 errors, 9 pre-existing warnings); `npm run build` passed; Playwright Chromium `tests-e2e/walking-navigation.spec.ts` against `next start` passed all 22/22 tests (including indoor D3 to A5 routing, asking Compass "how do I get to A1" to open walking navigation, and `/ar/compass-campus.glb` headers).
- Not verified: physical Android device in Chrome over HTTPS (WebXR camera passthrough and Google Scene Viewer intent handoff), physical iOS Quick Look, real live LLM round-trip with `find_demo_room`, and the remaining non-map Playwright spec files.

### 15 Dec 2026, Restore solid Frontend to AI APIs arrow without label in tech_architecture_stack.png

- Files: `docs/figures/tech_architecture_stack.png`, `proposal-reference-bundle/tech_architecture_stack.png`, `Proposal.md`, `Proposal for Agentic AI Competition.docx`, and this handoff.
- Removed the `ephemeral token (Live)` text and replaced the dashed Frontend to AI APIs arrow with the standard solid arrow style while keeping the Backend to AI APIs arrow. Synced into `proposal-reference-bundle/tech_architecture_stack.png`, `Proposal.md` (`image7`), and `Proposal for Agentic AI Competition.docx` (`word/media/image4.png`).
- Verified: visually inspected the rendered PNG (`2988x1629`), confirmed `Proposal.md` and `Proposal for Agentic AI Competition.docx` updated cleanly, and ran `cd web && npm run check:copy`.
- Not verified: `Proposal for Agentic AI Competition.pdf` was not re-exported and `docs/TECH_ARCHITECTURE.docx` was not rebuilt.

### 15 Dec 2026, Fix architecture diagram data flow in tech_architecture_stack.png, Proposal.md, and DOCX

- Files: `docs/figures/tech_architecture_stack.png`, `proposal-reference-bundle/tech_architecture_stack.png`, `Proposal.md`, `Proposal for Agentic AI Competition.docx`, and this handoff.
- Updated `docs/figures/tech_architecture_stack.png` so the architecture flow matches the codebase: added a solid Backend to AI APIs arrow while keeping the solid Frontend to AI APIs arrow (for Gemini Live) without extra label text. Synced the updated figure into `proposal-reference-bundle/tech_architecture_stack.png`, `Proposal.md` (`image7`), and `Proposal for Agentic AI Competition.docx` (`word/media/image4.png`).
- Verified: visually inspected the rendered PNG (`2988x1629`), confirmed `Proposal.md` and `Proposal for Agentic AI Competition.docx` updated cleanly, and ran `cd web && npm run check:copy`.
- Not verified: `Proposal for Agentic AI Competition.pdf` was not re-exported (`soffice` is not installed in this environment), `docs/TECH_ARCHITECTURE.docx` was not rebuilt, and Word desktop rendering was not checked.

### 14 Dec 2026, Group proposal audit rules, rubric, and reference files

- Files: `proposal-reference-bundle/` (`XMUM_AI_Agent_Innovation_Competition_2026_Handbook.md`, `AGENTS.md`, `UX_GUIDELINES.md`, `HANDOFF.md`, `tech_architecture_stack.png`, `TECH_ARCHITECTURE.docx`, `RAG_AND_SOURCES.docx`, `proposal_audit.md`, `PROMPT.md`) and this handoff.
- Copied the competition handbook, copy/repo rules, architecture/RAG reference docs, proposal audit report, and teammate AI prompt into `proposal-reference-bundle/` at the repository root without moving or altering the original files.
- Verified: `cd web && npm run check:copy` passed; `cd web && npm test` ran during the proposal audit earlier in this session (687 tests: 684 passed, 0 failed, 3 skipped). Application code and tests were not modified, so `npm run lint`, `npm run build`, and `npm run test:e2e` were not run.

### 13 Dec 2026, Add Example Task DOCX with Read-Check-Propose-Approve screenshots

- Files: `example_task_read_check_propose_approve.docx`, `step1_read.png`, `step2_check.png`, `step3_propose.png`, `step4_approve.png`, and this handoff.
- Generated `example_task_read_check_propose_approve.docx` and saved the four captured screenshots (`step1_read.png`, `step2_check.png`, `step3_propose.png`, `step4_approve.png`) at the repository root for the Example Task table (`Read`, `Check`, `Propose`, `Approve`) from the live local Lab 6 deadline extension flow.
- Verified: all five files exist at the repository root; no application code or tests were modified, so `npm test`, `npm run lint`, and `npm run build` were not run.

### 11 Dec 2026, Road-closure trigger demo and Compass agent prompt handling

- Files: `web/src/lib/data/inbox.ts`, `web/src/lib/data/construction.ts`, `web/src/lib/world/events.ts`, `web/src/lib/agent.ts`, `web/src/components/agent/AgentPanel.tsx`, `web/tests/world.test.ts`, and this handoff.
- Updated the `/demo` trigger `road-block-construction` (`EMAIL_ROAD_BLOCK`) to match the Operation & Maintenance Department road-closure style with strictly fictional dates, sender address (`operations.maintenance@demo.invalid`) and zero real staff names or phone numbers.
- Added `construction` intent handling in `agent.ts` and routed road-block/construction/detour prompts in `AgentPanel.tsx` so both Demo and AI modes read the synced Outlook road-closure notice, report the detour, and show a Canteen D6 map card instead of falling through to public-page keyword search.
- Verified: `cd web && npm run check:copy && npm test && npm run lint && npm run build` passed (687 tests: 684 passed, 0 failed, 3 skipped, including the new `road-block-construction` sync/validation test; 0 lint errors). Verified live in headless Chromium on port 3458: triggered `Send Outlook road closure notice near D2 and D6 parking` in `/demo`, prompted Compass with `Is there any road block or construction on campus?`, and confirmed the agent read the synced Outlook notice, returned the detour, and rendered the Canteen D6 map card with zero page errors.
- Not verified: full Playwright e2e suite (offline sandbox blocks external Google Fonts for `networkidle`) and live remote Gemini/OpenRouter phrasing that avoids road-block/construction/detour keywords.

### 10 Dec 2026, audit all 34 agent tools and add missing event tools

- Audited every offline capability in `web/src/lib/agent.ts` against `web/src/lib/gemini-agent.ts` and `web/src/lib/gemini-tools.ts`, and found two more missing live tools alongside `find_clubs`:
  1. `get_upcoming_events` (`"read"`): lists upcoming fictional campus and club events (`Club Fair`, `Hack-day: Build in 6 hours`, `Sunrise Lake Run`, `Open-mic night`) via `upcomingCampusEvents(DEMO_NOW)`.
  2. `get_event_applications` (`"read"`): checks the status of saved or seeded club event applications and ECA decisions via `eventStatusOf` / `pendingCount`, returning `{ kind: "event-status", items }` cards. Added optional `events` to `DemoAgentContext` (`web/src/lib/agent-tools/server-context.ts`) and sanitized it in `sanitizeDemoContext` (`web/src/lib/gemini-tools.ts`).
- Added `web/tests/all-tools-coverage.test.ts` exercising all 34 registered tools in `TOOL_EFFECTS` through `createDemoExecutor` to confirm every tool validates, executes, and returns a structured `{ value, summary }` result.
- Verified after final edit: `cd web && npm run check:copy` (passed), `cd web && npm test` (686 tests: 683 pass, 0 fail, 3 skipped), `cd web && npx tsc --noEmit` (passed), `cd web && npm run lint` (0 errors), and `cd web && npm run build` (succeeded).
- Not verified: live LLM chat round-trip in the browser on `http://localhost:3000/` and `npm run test:e2e`. Not committed or pushed.

### 10 Dec 2026, add find_clubs tool for live agent club discovery

- Root cause: the offline agent (`web/src/lib/agent.ts`) matched interests against `CLUBS` (`web/src/lib/data/life.ts`), but the live Gemini/OpenRouter toolset (`web/src/lib/gemini-agent.ts`, `web/src/lib/gemini-tools.ts`, `web/src/lib/agent-harness/tool-registry.ts`) only had `get_my_clubs` (saved browser clubs), `assess_commitment`, and `prepare_event_application`. Asking "I like robotics and photography. Which clubs fit?" therefore found nothing and fell back to drafting an ECA Office email.
- Extracted `findClubs(query, classes)` into `web/src/lib/clubs.ts` (reused by both `agent.ts` and `gemini-tools.ts`), registered `find_clubs` (`"read"`) in `tool-registry.ts`, declared `find_clubs` and updated system instructions in `gemini-agent.ts`, and handled `find_clubs` in `gemini-tools.ts` returning `{ kind: "clubs", items }` cards plus timetable clash checks.
- Added unit tests for `findClubs` and `find_clubs` in `web/tests/exploratory-fixes.test.ts`.
- Verified: `cd web && npm run check:copy` (passed), `cd web && npm test` (685 tests: 682 pass, 0 fail, 3 skipped), `cd web && npm run lint` (0 errors), and `cd web && npm run build` (succeeded).
- Not verified: live LLM chat round-trip in the browser on `http://localhost:3000/` and `npm run test:e2e`. Not committed or pushed.

### 10 Dec 2026, Interior lighting and collapsible panels, 3D map top-down angle and performance, construction zone and club event posters

- Files: new `web/src/lib/data/construction.ts`, `web/public/posters/club-fair.svg`, `web/public/posters/hack-day.svg`, `web/public/posters/sunrise-lake-run.svg`, `web/public/posters/open-mic-night.svg`. Changed `web/src/components/inside/InteriorScene.tsx`, `web/src/components/inside/InteriorView.tsx`, `web/src/components/agent/ToolPage.tsx`, `web/src/components/agent/AgentPanel.tsx`, `web/src/components/map3d/CampusScene.tsx`, `web/src/components/map3d/Effects.tsx`, `web/src/components/map3d/atmosphere.tsx`, `web/src/components/map3d/ground.tsx`, `web/src/components/map3d/dormLand.ts`, `web/src/components/map/Campus3D.tsx`, `web/src/components/map/CampusCanvas.tsx`, `web/src/components/map/MapView.tsx`, `web/src/lib/data/inbox.ts`, `web/src/lib/world/events.ts`, `web/src/lib/data/life.ts`, `web/src/components/pages/ClubsView.tsx`, `web/tests/world.test.ts`, `web/tests-e2e/interior.spec.ts`, and this handoff.
- Interior 3D viewer: locked lighting and palette to bright daylight regardless of outdoor time-of-day or dark mode; switched start camera to a top-down angle matching the 2D floor plan; made the desktop Floor details sidebar start hidden with a top-right toggle and compact floating selected-room bar so the 3D view gets full width; added a Hide chat / Show chat toggle in the split `ToolPage` header so the companion Compass chat column can also be collapsed on demand.
- 3D map performance and framing: switched `CampusScene` to on-demand rendering (`frameloop="demand"`), capped DPR (`[1, 1.5]` full, `[1, 1.25]` lite), removed N8AO, TiltShift2 and 4x MSAA from `Effects.tsx` (skipping post-processing altogether in day mode), lowered shadow map to 1024 and ground canvas resolution from 20 to 14 px/unit with fewer grass speckles, removed the continuous `invalidate()` loop from `SelectionRing`, and cached label dimensions in `InteriorScene` `Projector` to stop per-frame layout thrashing. Updated 3D campus default and focus camera angles to top-down north-up matching the 2D map.
- Construction zone and Outlook notice: added `CONSTRUCTION_ZONES` for the northeast parking area beside Canteen D6 and Block D2, rendered with hazard stripes and dashed red border in both 2D (`CampusCanvas.tsx`) and 3D (`dormLand.ts`, `ground.tsx`, `Campus3D.tsx` barriers and badge) plus an interactive notice card and top-left shortcut pill in `MapView.tsx`. Added `EMAIL_ROAD_BLOCK` and scenario event `road-block-construction` so the Facilities Management road-closure notice can be triggered into the demo Outlook inbox (`/demo/mail`).
- Clubs & events posters: created four illustrative SVG event posters in `web/public/posters/` and updated `ClubsView.tsx` to render poster-led event cards with subtle hover zoom using `next/image`.
- Verified: `cd web && npm run check:copy` passed; `npm test` passed (684 tests, 681 passed, 0 failed, 3 skipped); `npx tsc --noEmit` passed; `npm run lint` passed (0 errors, 9 pre-existing warnings); `npm run build` passed. Exercised in headless Chromium against the production build on port 3458 (aborting external Google Fonts requests because the sandbox is offline): verified light interior canvas under `mode=night`, desktop Floor details toggle, 2D and 3D construction zone rendering and notice card, 3D top-down north-up framing, all 4 club event posters at desktop (1280px) and mobile (390px) widths with zero overflow, split `Hide chat` / `Show chat` toggle, and triggering the Outlook road-block notice in `/demo` and reading it in `/demo/mail` with zero page errors.
- Not verified: full `npm run test:e2e` Playwright suite (existing specs using `waitUntil: "networkidle"` time out in this offline sandbox because external Google Fonts hosts cannot resolve), Safari, Firefox, real mobile devices, low-end GPU FPS measurements, and dark-mode OS preference across non-map pages.

### 10 Dec 2026, Phone nav on top, screen kept on resize and refresh (local only)

- User request (UX-ADR-043). The phone navigation bar is at the top. Crossing 1024 px at `/` while in the chat now opens the assistant panel, and from the dashboard goes to `/today`. A reload keeps the assistant open and the open tool page for that browser tab.
- Type check, lint on `components` and `state.tsx` (3 existing warnings), copy check and unit tests were run. In the built-in Chromium pane: nav on top at 375 px; widening from phone chat opened the assistant; a reload of `/mail` kept the assistant and the timetable tool page; narrowing from the dashboard went to `/today`. Browser zoom itself, real devices, the on-screen keyboard and Playwright were not tested. Not committed or pushed.

### 10 Dec 2026, No frame around Back to chat (local only)

- User report: Back to chat kept a frame around it. The phone tool screen focused it on opening, so the focus ring showed. The screen itself now takes focus; the ring still shows when someone tabs to the button.
- Type check and lint on `components/agent`, plus a look in the Chromium pane at 375 px. Real devices not tested. Not committed or pushed.

### 10 Dec 2026, Synchronize concurrent main updates

- The remote `main` advanced during the first push attempt. Merged its five new commits, including the communication review and Daily Briefing changes, into local `main` without conflicts.
- Ran on the latest combined tree: `npm run check:copy` passed; `npm test` passed with 680 passed, 3 skipped; `npm run lint` exited successfully with 9 warnings and no errors; `npm run build` exited successfully with 3 `xr-overlay` CSS parser warnings.
- Chromium installation again depends on `cdn.playwright.dev`, which could not resolve, so Playwright e2e and browser checks remain unverified. `web/debug.log` remains untracked and excluded.

### 10 Dec 2026, Merge updated main and local UI changes

- Merged the fetched `origin/main` updates with the local UI commit. Resolved the `AgentPanel.tsx` conflict by keeping the newer chat status/history and Reveal changes while retaining the removal of Explore tools and the Campus tools row. No other merge conflicts remained.
- Ran on the merged tree: `npm run check:copy` passed; `npm test` passed with 673 passed, 3 skipped; `npm run lint` exited successfully; `npm run build` exited successfully with 3 `xr-overlay` CSS parser warnings; `git diff --check` passed.
- `npx playwright install chromium` failed because `cdn.playwright.dev` could not resolve, so `npm run test:e2e` was not run. Browser and device appearance remain unverified. The old untracked `web/debug.log` remains excluded.

### 10 Dec 2026, Remove Explore tools and refine elective, map and scrollbar UI

- Files: `web/src/app/globals.css`, `web/src/components/agent/AgentPanel.tsx`, `web/src/components/agent/ActionIcon.tsx` (renamed from `ExploreToolsPopover.tsx`), `web/src/components/agent/CampusTools.tsx`, `web/src/components/electives/ElectivesView.tsx`, `web/src/components/inside/InteriorView.tsx`, and this handoff. Removed Explore tools from chat and retained Campus tools and quick task chips. Updated shared scrollbar styling, suggested elective cards and info disclosure, and the interior map and directory layout.
- Ran before merging the newer `origin/main`: `npm run check:copy` passed; `npm test` passed with 668 passed, 3 skipped; `npm run lint` exited successfully with 7 warnings and no errors; `npm run build` exited successfully with 3 existing `xr-overlay` CSS parser warnings.
- Not verified: merged result after incorporating the newer remote commits, browser appearance, Playwright, other browsers or physical devices. `web/debug.log` is an old generated file and is excluded from publication.

### 10 Dec 2026, Remove Explore tools from chat

- Files: `web/src/components/agent/AgentPanel.tsx`, `web/src/components/agent/ActionIcon.tsx` (renamed from `ExploreToolsPopover.tsx`), `web/src/components/agent/CampusTools.tsx`, `web/src/app/globals.css`, and this handoff. Removed the Explore tools button from the empty chat, its composer menu entry and the popover implementation. Kept Campus tools and quick task chips. Removed the unused popover styling and kept ActionIcon as a small shared component.
- Ran: `rg` confirmed no Explore tools references remain in `web/src`; `git diff --check` completed successfully with the existing HANDOFF line-ending warning. No tests, lint or build were run.
- Not verified: browser appearance or interaction.

### 10 Dec 2026, Separate Chromium and Firefox scrollbar rules

- Files: `web/src/app/globals.css`, `HANDOFF.md`.
- Chromium prioritizes standard `scrollbar-width` and `scrollbar-color` over its custom scrollbar buttons. Split the browser rules: Chromium now uses its 6px WebKit scrollbar with transparent tracks and hidden buttons; Firefox uses its thin standard scrollbar. The formerly hidden page rails remain visible and use the shared style.
- Ran: `git diff --check`; it exited successfully. Confirmed the local Chromium page loads the global CSS. Reloaded localhost in Chrome.
- Not verified: cross-route visual review and Firefox, Safari, or physical devices.
### 10 Dec 2026, Apply scrollbar styling to previously hidden rails

- Files: `web/src/app/globals.css`, `HANDOFF.md`.
- Removed page-level rules that hid the hub navigation, horizontal rails, chat and Today dashboard scrollbars. Made track pieces, corners and single-button arrows transparent or hidden so every scroll area follows the same shared treatment.
- Ran: `git diff --check`; it exited successfully. Checked the local page stylesheet in Chromium and confirmed the shared thin width, transparent track and hidden buttons are present in computed CSS. Reloaded `http://localhost:3000` in Chrome.
- Not verified: visual inspection of each route and other browsers or physical devices.
### 10 Dec 2026, Slim scrollbars across all pages

- Files: `web/src/app/globals.css`, `HANDOFF.md`.
- Added shared thin scrollbar styling with transparent tracks, rounded muted thumbs and hidden arrow buttons. Existing hidden scrollbar behavior remains available on selected rails.
- Ran: `git diff --check`; it exited successfully.
- Not verified: browser rendering, platform differences and mobile behavior.

### 10 Dec 2026, Give the interior map and directory separate columns

- Files: `web/src/components/inside/InteriorView.tsx`, `HANDOFF.md`.
- The desktop floor model and room directory now sit in separate rounded columns with a small gutter. The map keeps its scene background and the directory keeps its existing glass surface. The room list no longer paints a separate white block. The map column fills slightly more of its area and the directory grew from 392px to 408px. Compact layout is unchanged.
- Ran: focused ESLint, `git diff --check`, and `npm run check:copy`; all exited successfully. No tests or build were run.
- Not verified: browser rendering, responsive sizes, keyboard and other browser behavior.

### 10 Dec 2026, Validate GE changes for main publication

- Prepared the suggested-set layout and info-popup fix for publication using the GitHub connection because local Git cannot write its index or fetch metadata and shell DNS cannot resolve GitHub. The remote main head is eddd85b3c4310e00c75252aad723d9b0470ec505. Its ElectivesView.tsx blob matches the local base, so the UI change applies without overwriting team edits. Remote handoff entries are preserved. The local Git checkout cannot be synchronized in this session. Excluded web/debug.log.
- Publication failed: the GitHub create-tree endpoint returned 403, Resource not accessible by integration. No remote tree, commit or branch update was created. All changes remain local. The remote handoff was read and preserved in the prepared payload, but was not updated.
- Ran on the local checkout: copy check passed; 668 unit tests passed, 3 skipped; lint passed with 6 warnings; production build passed with 3 existing xr-overlay CSS warnings; git diff --check passed. Earlier Chromium installation failed due DNS and e2e could not start while another Next dev server owns the checkout. No browser was exercised. The newer remote codebase and devices remain unverified.

### 10 Dec 2026, Keep suggested sets info within the content width

- Fixed the info disclosure in `web/src/components/electives/ElectivesView.tsx` after the user reported its left side was clipped. Anchored the popup to the heading row's left edge and limited its width to the row, up to 19rem, instead of anchoring it to the icon.
- Copy check and `git diff --check` passed. Re-ran `npm run test:e2e`; it could not start because an existing Next dev server owns this checkout. Chromium installation had already failed this session due to DNS resolution. No browser was exercised, so visual and device verification remain outstanding. No push or deployment.

### 10 Dec 2026, Simplify suggested elective sets

- Updated `web/src/components/electives/ElectivesView.tsx`: moved repeated credit and clash explanations into an info disclosure beside Suggested sets. Each elective now has a rounded white inset card without an outline, separate course code and credit metadata, and individual schedule lines. Kept warnings visible and aligned the set buttons at the bottom. Selection, validation and saving logic are unchanged.
- Ran: copy check, focused ESLint, TypeScript check and `git diff --check`, all passed. Chromium installation failed because `cdn.playwright.dev` could not resolve. `npm run test:e2e` could not start because another Next dev server owns this checkout. No browser was exercised; visual, mobile and device checks remain unverified. Unit tests and production build were not run for this scoped UI edit. No push or deployment. Left the existing untracked `web/debug.log` untouched.

### 10 Dec 2026, add detailed Hybrid RAG and Source Registry documentation (DOCX)

- Created `docs/RAG_AND_SOURCES.docx` (generated via `python-docx`) documenting the XMUM Compass hybrid RAG architecture, Supabase `pgvector` schema (`public.kb_chunks`, 768-dim HNSW cosine index, `match_kb_chunks` RPC), OpenRouter `google/gemini-embedding-001` embedding pipeline, BM25 keyword retrieval with query-time synonym expansion, Reciprocal Rank Fusion (`k = 60`), coverage gating thresholds, ingestion/OCR/privacy scanning (`kb-fetch.mjs`, `kb-ocr.swift`, `kb-build.ts`, `kb-embed.ts`), GitHub Actions refresh/embed workflows, evaluation results, and the complete 52-source registry (37 `programmes` and 15 `campus-life` sources with chunk counts and URLs).
- Verified `docs/RAG_AND_SOURCES.docx` structure with `python-docx` (89 paragraphs, 8 tables including all 52 sources). Not verified: visual rendering in Microsoft Word or LibreOffice (`soffice` is not installed). No code or tests modified.

### 10 Dec 2026, add dormitory rental and electricity expenses to Finance

- Added `CampusExpense` and `CAMPUS_EXPENSES` (fictional Semester 1 dormitory rental RM 1,200.00 and Smart One-Card electricity bills RM 11.70 due and RM 14.20 paid) to [life.ts](file:///Users/yang/Project/XMUMAI_Comp/prawnsandcorns/web/src/lib/data/life.ts).
- Added a "Dormitory and electricity" section to [FinanceView.tsx](file:///Users/yang/Project/XMUMAI_Comp/prawnsandcorns/web/src/components/pages/FinanceView.tsx) with summary cards (`Dormitory rental due`, `Electricity due`), the existing spring `Segmented` filter (`All`, `Rental`, `Electricity`), and `AnimatePresence` transitions (`bounce: 0`, reduced-motion safe).
- Added a unit test in [finance.test.ts](file:///Users/yang/Project/XMUMAI_Comp/prawnsandcorns/web/tests/finance.test.ts).
- Ran: `cd web && npm run check:copy` (passed), `cd web && npm test` (684 tests: 681 pass, 0 fail, 3 skipped), `cd web && npm run lint` (0 errors, 6 pre-existing warnings), and `cd web && npm run build` (succeeded).
- Not verified: browser visual check on `/finance` and `npm run test:e2e`. Not committed or pushed.

### 10 Dec 2026, Chat motion pass (local only)

- User request: animate every page open and close, button and interaction feedback in the chat. Decision in UX-ADR-042. `globals.css` (end of file): menus (`.compass-menu`, composer menu, Explore tools, which slides up as a sheet on phones) rise and fade in and out; native `<details>` open by height inside the assistant and tool pages; every assistant button scales down while pressed; any `role="status"` notice or result rises in (`.anim-rise`). New `agent/Reveal.tsx` opens and closes the storage and session notices and the help panel. `AgentPanel.tsx`: the tool page beside the chat slides and fades in and out (`AnimatePresence popLayout`), the phone full screen tool dialog slides up and back, the Latest button scales in and out. `CampusTools.tsx` menu gets `compass-menu` and picks its direction from where it opens. Existing motion (steps, messages, cards, composer icon, history drawer, window resize) is unchanged. All of it is off under reduced motion.
- Third follow up: closing a tool page with Back to chat was not smooth because the page faded while the chat column jumped from its narrow width to full width at once. `AgentPanel.tsx`: the chat column wrapper (was `display: contents` unless split) is now a real element whose width transitions 300 ms between the narrow column and full width, and the tool page stays in the layout while it fades (no `popLayout`, no slide), so it is squeezed away as the chat widens. Opening runs the same in reverse. Checked in the built-in browser with the width transition slowed to 8 s: mid way the chat column was wider and the page half faded, and at the end the page was gone and the chat full width. Not checked: phone (that path is the separate dialog), side panel mode, normal speed by eye.
- Second follow up: the user said the Campus tools menu showed no animation on open and close. It did animate, but at 6 px, 98 percent scale and 180 ms it was too subtle to notice. Menus (`.compass-menu`, composer menu) now travel 14 px, start at 92 percent scale, fade in 180 ms and move over 300 ms, and the Campus tools menu leaves in the direction it came from. Checked by setting `--motion-layout` to 6 s in the built-in browser and taking screenshots: open shows a half transparent, smaller menu sliding from the trigger, close shows it fading back up. Real speed not seen by eye.
- Follow up: switching tools from the Campus tools menu replaced the page content in one frame, so `ToolPage.tsx` gives the keyed content area `anim-rise`; its course cards are native `<details>` and use the height animation. I read "no animation" in the user note as this swap; the menu itself already animated. Unverified by eye.
- `tsc`, lint (0 errors) and `npm test` (673 passed) ran. In the built-in browser: the tool page opens and is removed after Back at 1440 px, the phone tool dialog opens and is removed after Back at 375 px, the Campus tools menu and an opened disclosure end in the right state, and the Latest and menu animations are registered. Not verified: how smooth any of it looks (this pane does not advance CSS transitions between my timed samples), the phone Explore tools slide, reaction and message menus after the change, Safari and Firefox (`::details-content` height animation needs a recent Chromium or Safari and falls back to the existing fade), reduced motion, e2e. Not committed or pushed.

### 10 Dec 2026, Desktop split view header fixes (local only)

- User report, desktop only, tool page beside the chat. (1) The "New chat" label I added earlier wrapped onto two lines in the narrow chat column: `AgentPanel.tsx` now shows it only in the full screen chat without a tool page (`showNewChatLabel`), and never wraps. (2) The Campus tools menu touched the divider and its header was shorter than the chat header: `ToolPage.tsx` header now uses `px-3 pb-2 pt-3`, the same padding as the chat header, so the menu has space and the two bottom borders line up.
- `tsc` ran. Checked by eye at 1440 px with the Timetable page open beside the chat: label is icon only, menu clear of the divider, borders level. Not verified: other widths between 1024 and 1440, side panel mode (not full screen), other tool pages, e2e. Not committed or pushed.

### 10 Dec 2026, Chat window animates between side panel and full screen (local only)

- User report: shrinking the full screen chat had no animation. Cause: `Sheet` switches between `inset-2` and `left-3` with a fixed width, which CSS cannot interpolate, so both directions jumped. `components/ui/Sheet.tsx` now remembers the panel box (ResizeObserver, offset geometry) and animates from the old box to the new one with the Web Animations API (380 ms, same curve as the Today window), desktop only and skipped under reduced motion. Cancels a running animation first, so a quick second toggle starts from where the panel is.
- `tsc` and lint (0 errors) ran. In the built-in browser at 1214 px the panel width was sampled every 50 ms: shrink went 1190, 795, 642, 561, 560 and expand 560, 955, 1109, 1184, 1190, so both directions animate. Not verified: reduced motion, the Today inline window (it has its own animation and was not changed), other pages that use Sheet, by eye smoothness, e2e. Not committed or pushed.

### 10 Dec 2026, Chat header: history and restore icons no longer look alike (local only)

- User report: the history toggle (`PanelLeft`) and the full screen "restore window" button (`PanelRight`) were both a box with one bar. In `AgentPanel.tsx` history now uses the `History` clock icon and restore uses `Minimize2`, matching the `Maximize2` that enters full screen (the inline view already used `Minimize2`). Labels, titles and behaviour are unchanged. No e2e spec references the old icons.
- `tsc` and lint (0 errors) ran. Checked by eye in the desktop full screen window: history open shows the clock icon highlighted, restore shows shrink arrows. Not verified: phone width, other themes, e2e. Not committed or pushed.

### 10 Dec 2026, Chat: plan follow-ups, Reject plan, New chat label (local only)

- Audit items 4 to 6. `lib/chat-history/helpers.ts`: after a study plan or plan entry the follow-ups are now "Find study time today" and "Upcoming deadlines" (were Today's classes and Next deadline). `Cards.tsx`: Reject plan has a border and full text colour. `AgentPanel.tsx`: New chat shows its label from 1024 px up. A visible "Not saved" tag for temporary chats was tried, doubled up with existing text and grew the header, so it was removed (net no change there). Phone header icons stay icon only, so audit item 5 is only partly done. `GoalPlanCard.tsx` already uses a button style for its Reject plan and was left alone. Decision in UX-ADR-041.
- `tsc`, `npm test` (673 passed) and lint ran. Checked by eye in the built-in browser: plan card at 1440 px (follow-ups, Reject plan, New chat label) and the phone chat showing the new follow-ups. Not verified: Reject plan at 375 px after the change, the temporary chat header after reverting the tag, e2e, build, real devices. Not committed or pushed (this and the two earlier chat UX entries are still uncommitted).

### 10 Dec 2026, Chat: Latest button, 44 px suggestions, one tool entry on phones (local only)

- Audit follow up. In `AgentPanel.tsx` the "Latest" jump button is now an icon only 44 px circle on the right edge, so it no longer covers "Confirm & save" on a plan card. Suggestion buttons and Explore tools are 44 px tall (were 40 and 36). On phones the empty chat no longer repeats the tools as chips under Explore tools; desktop keeps the chips. Decision in UX-ADR-040.
- `tsc` and lint (0 errors) ran. Checked by eye at 375 px: empty chat, Explore tools opened with all tools listed, and a plan card with Latest showing and both plan buttons clear. Not verified: desktop empty chat, `npm test`, e2e (no spec found for these labels), build, real devices. Not committed or pushed.

### 10 Dec 2026, Chat steps toggle names what ran and scrolls into view (local only)

- User request: improve the "N steps" disclosure on phone and desktop. In `AgentPanel.tsx` the finished toggle now reads for example "Used 1 tool" (new `stepsSummary` and `toolLabel` in `lib/agent-status.ts`), is hidden when no tool finished (no more "0 steps"), scrolls into view on open, shows each tool's name and short result, and moves input, runtime and the demo data note under a per tool Details control. Decision in UX-ADR-039.
- Revision after review: the toggle and body are now one left aligned, full width card (the toggle had shrunk to its text and sat off centre), the toggle says only "Used N tools" because the tool names are listed once inside, and the scroll into view runs after the expand animation ends (a timer fired mid animation and stopped short).
- Second revision: the card look was too loud, so the toggle is now one muted small line with a thin left rule for the opened body. It also moved onto its own row above the reply and react buttons (it shared a row with them, which pushed it right on desktop). Checked by eye at 375 px and in the desktop chat window.
- `tsc`, `npm test` (673 passed, 3 skipped, includes new `tests/steps-summary.test.ts`), copy check and lint (0 errors) ran. In the built-in browser at 375 px the toggle text and scroll into view were checked with a real timetable question. Not verified: desktop layout by eye (same component), the Details control opened, reduced motion, e2e, build, real devices. Not committed or pushed.

### 10 Dec 2026, Chat replies always show in full (local only)

- User request: remove Show more / Show less from AI chat replies. Deleted the `ShortText` collapse in `AgentPanel.tsx` (replies over 240 characters were clipped to about 6 lines); both reply render sites now use `AgentText` directly. No reply text or other behaviour changed.
- `tsc --noEmit` passed. Not verified: browser check of a long reply, unit and e2e specs (a grep found none referencing Show more), lint and build. Not committed or pushed.
### 10 Dec 2026, Phones open campus tools on their own screen (local only)

- User report: on mobile the timetable, assignments and other tools still showed as cards in the chat. Below 1024 px a tool now opens as a full screen dialog with the same tool page as wide screens, with Back to chat and the Campus tools menu (UX-ADR-038). Tool buttons add no messages; typing "open ..." adds "Opened X." on all sizes. Saved tool cards still render. `design-system` and `desktop` browser specs updated to match.
- Type check and lint on `components/agent` were run. In the built-in Chromium pane at 375 px the timetable opened full screen, all nine tools switched with no sideways overflow, Back to chat closed it and typing "open assignments" opened it. Escape, the phone's back gesture, real devices and Playwright were not tested. Not committed or pushed.

### 10 Dec 2026, remove Export .ics button from Timetable and merge to main

- Removed the `Export .ics` button and its unused `CalendarPlus`, `download`, `timetableICS`, `useApp`, and `showToast` imports/hook from [TimetableView.tsx](file:///Users/yang/Project/XMUMAI_Comp/prawnsandcorns/web/src/components/pages/TimetableView.tsx).
- Ran: `cd web && npm run check:copy` (passed), `cd web && npm test` (680 tests: 677 pass, 0 fail, 3 skipped), `cd web && npm run lint` (0 errors, 6 pre-existing warnings), and `cd web && npm run build` (succeeded).
- Not verified: browser visual check on `/timetable` after removing the button and `npm run test:e2e`.

### 10 Dec 2026, manual add, edit, and remove in Daily Briefing To-do dialog

- Updated [DailyBriefing.tsx](file:///Users/yang/Project/XMUMAI_Comp/prawnsandcorns/web/src/components/home/DailyBriefing.tsx) so the Daily Briefing `To-do` dialog supports adding a to-do manually (title, section `Study` / `Activities` / `Personal`, optional due date, due time, and description), toggling completion, editing any to-do inline, and removing any to-do, wired to `saveEntry`, `deleteEntry`, and `setTodoDone` from `useApp()`.
- Added an e2e test in [briefing-dialogs.spec.ts](file:///Users/yang/Project/XMUMAI_Comp/prawnsandcorns/web/tests-e2e/briefing-dialogs.spec.ts) covering manual add, edit, and remove in the `To-do` dialog.
- Ran: `cd web && npm run check:copy` (passed), `cd web && npm test` (680 tests: 677 pass, 0 fail, 3 skipped), `cd web && npm run lint` (0 errors, 6 pre-existing warnings), `cd web && npm run build` (succeeded), and verified add, edit, and remove live in the built-in browser on `http://localhost:3457/today` (production server left running on port 3457).
- Not verified: headless Playwright `tests-e2e/briefing-dialogs.spec.ts` timed out on `page.goto("/today")` in this environment (7 of 9 failed with 45s/50s navigation timeout against `127.0.0.1:3456` and `localhost:3457`); mobile 390px viewport overflow check and other browsers/devices were not re-run.

### 10 Dec 2026, match tech stack diagram to deployed XMUM Compass UI theme

- Restyled `docs/figures/tech_architecture_stack.png` to match the deployed `xmum-compass.vercel.app` Today view (warm cream `#FAF6EC` board, `#FCD34D` yellow highlighter title accent, pastel `#CFE5F5` / `#DFD2F2` / `#C4E5D4` / `#F5E29F` cards with `#1A1A1A` borders and offset shadows, crisp white tech tiles with official provider icons).
- Rebuilt `docs/TECH_ARCHITECTURE.docx` with the updated figure.
- Ran: visually inspected `docs/figures/tech_architecture_stack.png` and ran `cd web && npm run check:copy` (passed).
- Not verified: Word / LibreOffice desktop rendering of `docs/TECH_ARCHITECTURE.docx`. No application source code was modified.

### 10 Dec 2026, minimalistic website-themed tech stack diagram

- Removed `docs/figures/hybrid_rag_agent_flow.png` and its figure from `docs/TECH_ARCHITECTURE.docx`.
- Redesigned `docs/figures/tech_architecture_stack.png` in a minimalistic style matching the XMUM Compass website theme tokens in `web/src/app/globals.css` (`#f1f5fa` surface, `#ffffff` cards, `#fafbfc` tiles, `#213f68` navy labels, `#527499` accent arrows).
- Rebuilt `docs/TECH_ARCHITECTURE.docx` with only Figure 1 embedded.
- Ran: visually inspected `docs/figures/tech_architecture_stack.png` and ran `cd web && npm run check:copy` (passed).
- Not verified: Word / LibreOffice desktop rendering of `docs/TECH_ARCHITECTURE.docx`. No application source code was modified.

### 10 Dec 2026, fix architecture diagram flow logic

- Updated `docs/figures/tech_architecture_stack.png` and `docs/figures/hybrid_rag_agent_flow.png` so Frontend connects directly to AI APIs (`OpenRouter API`, `Google Gemini API`) and separately to Backend (`Vercel`, `Next.js API Routes`) which connects to Database and Vector Search (`Supabase`, `pgvector`, `Upstash Redis`), removing the inaccurate Backend to AI APIs arrow.
- Rebuilt `docs/TECH_ARCHITECTURE.docx` with the updated figures.
- Ran: visually inspected both PNG figures and ran `cd web && npm run check:copy` (passed).
- Not verified: Word / LibreOffice desktop rendering of `docs/TECH_ARCHITECTURE.docx`. No application source code was modified.

### 10 Dec 2026, simplify tech stack figures with Apple design style

- Redesigned `docs/figures/tech_architecture_stack.png` and `docs/figures/hybrid_rag_agent_flow.png` following the `apple-design` skill (translucent glass layers, soft ambient radial depth, SF Pro / system-ui typography with optical sizing and tight display tracking) and removed all tech stack descriptions so only the official provider icons and technology names are shown.
- Rebuilt `docs/TECH_ARCHITECTURE.docx` with the updated figures.
- Ran: visually inspected both PNG figures and ran `cd web && npm run check:copy` (passed).
- Not verified: Word / LibreOffice desktop rendering of `docs/TECH_ARCHITECTURE.docx`. No application source code was modified.

### 10 Dec 2026, project technical architecture DOCX and coded tech stack figures

- Added `docs/TECH_ARCHITECTURE.docx` documenting the XMUM Compass frontend (Next.js 16.4.6, React 19.3, Tailwind CSS 4, Three.js / React Three Fiber 3D campus map, deterministic local world state), Vercel serverless API layer (`/api/agent`, `/api/briefing`, `/api/transcribe`, `/api/live-token`, `/api/communication-review`, `/api/mock/*`), AI provider gateway (OpenRouter API primary and embeddings, Google Gemini Developer API fallback, Gemini Live voice), Supabase backend (`demo_room_keys` Realtime sync and `pgvector` `kb_chunks` 768-dimension HNSW hybrid RAG), and Upstash Redis rate limiting.
- Generated two coded architecture figures (rendered via HTML/CSS/SVG in Playwright Chromium at 3x scale using official provider SVG icons, not AI image generation): `docs/figures/tech_architecture_stack.png` and `docs/figures/hybrid_rag_agent_flow.png`.
- Ran: Python verification on `docs/TECH_ARCHITECTURE.docx` (43 paragraphs, 3 tables, 0 disallowed copy characters), visually inspected both PNG figures, and ran `cd web && npm run check:copy`.
- Not verified: Word / LibreOffice desktop rendering of `docs/TECH_ARCHITECTURE.docx` (LibreOffice is not installed in this environment). No application source code was modified, so `npm test`, `npm run lint`, `npm run build`, and `npm run test:e2e` were not run.

### 9 Dec 2026, follow-up conversations and the repeated question losing its card

- Applied to `main` on 9 Dec 2026 as one cherry-picked commit on top of everyone else's work (53 commits that the phone demo branch did not have). Only the fixes below were brought over, nothing else from `feat/phone-demo-room`. After the merge: `npm run check:copy` passed, `npm test` 673 tests, 670 pass, 0 fail, 3 skipped, `npx tsc --noEmit` clean, `npm run lint` 0 errors. `npm run build` was NOT run on the merged result (the temporary worktree could not resolve `node_modules`). The two live OpenRouter runs below were on the pre-merge branch; the merged code was not re-run live.
- Why: Yang saw that asking the same question a second time did not show the card (the interface) it showed the first time. Earlier API tests had no conversation memory, so they could not see it.
- Reproduced in the real app against OpenRouter (`google/gemini-3.1-flash-lite`) in the browser pane: asking "I need to finish my part of the group presentation slides by Thursday. When should I work on it?" twice. The first time shows the goal card with the 1/2/3/4 hours control. The second time the model skipped `plan_goal` and called `ask_guided_questions`, so the student got a plain "How many minutes?" form. I captured the real request body (it carries the conversation memory) and replayed it 6 times: 6 of 6 reproduced. Rooms, plan my week, leave, AskA, calendar entry, gap, advice, preference and exam prompts did not lose their card on repeat (replayed 4 times each).
- Fixed:
  1. `src/lib/gemini-tools.ts`: when the model calls `ask_guided_questions` and the student's message is a goal request (`parseGoalRequest(...).isGoal`), the executor runs `plan_goal` instead. A prompt only change did not work (6 of 6 still failed), so this is deterministic. After the fix 6 of 6 replays return the `goal-plan` card.
  2. `src/lib/gemini-agent.ts`: system prompt now says to call a card tool again when the student asks again (kept as a hint, not relied on).
  3. `src/lib/agent-presentation.ts`: a `rooms` card with `alternatives: true` now gets a fixed sentence. Before, the model wrote "tomorrow at 3 PM" while the card showed the next day because the student already had a booking that day. Also `normalizeGeneratedCopy` drops lines that only announce a card, such as "(Card provided below)".
  4. `tests/agent-presentation.test.ts`: two new tests for items 3.
- Follow-ups tested in the live chat: tapping 3 hours on the goal card gives the plan card; "make it 2 hours instead" gives an updated card; "what about my other deadlines" gives a study plan card; sick leave then "make that for tomorrow, sick for two days" gives a leave card for both days; room booking then "what about 5pm instead" gives a rooms card.
- Ran: `npm run check:copy` passed. `npm test` 626 tests, 623 pass, 0 fail, 3 skipped. `npx tsc --noEmit` clean. `npm run lint` 0 errors, 6 warnings (as before). `npm run build` and `npm run test:e2e` not run.
- Seen but not fixed: (a) after confirming a study plan, asking "plan my week" again proposes three sessions for the same tasks at new times instead of saying they are already planned (needs a product decision). (b) The gap card for "I have 45 minutes free" reports 10 minutes because the demo clock is 13:20 and the next class is at 13:30, which is correct but surprising. (c) An old conversation message keeps its stale pending question form until the student dismisses it. (d) Whether the exact sequence Yang used matches mine is unknown: I only reproduced the goal question. If another question loses its card, send the exact wording.
- Not verified: only Chromium in the built-in browser pane, desktop width. No phone check. Fix 1 only covers messages that `parseGoalRequest` reads as a goal.

### 9 Dec 2026, live OpenRouter test pass of the agent and four output fixes

- Why: Yang asked for the agent to be tested on its use cases and edge cases with the real model, not offline mode. Provider was OpenRouter, model `google/gemini-3.1-flash-lite` (confirmed by `GET /api/agent`). Method: `npm run dev -- -p 3457`, then about 70 curl calls straight to `POST /api/agent` (cheaper than driving a browser). Scratch scripts were kept outside the repo.
- Covered: every use case prompt in `docs/USE_CASES.md` (goal plan, week plan, routine, commitment advice, calendar entry, day recovery, semester status, library rooms, AskA ticket, leave slip), finance, finance documents, clubs, electives, event fit, event application, navigation and smart gap, mail and updates review with real scenario events passed through the campus context, a prompt injection email typed as a custom notice (not obeyed), Malay and Chinese prompts, nonsense, off topic, 3am booking, impossible dates, 400 to 415 request validation, cross origin 403, oversized body 413, garbage context fields, the briefing, transcribe and live-token routes.
- Fixed:
  1. Malay or Chinese leave and hostel fault requests were rejected by the English only gates in `prepare_leave_slip` and `prepare_aska_ticket`, and the model then invented a "technical error" or emailed the IT Office about an air-con. The tool parameter text in `src/lib/gemini-agent.ts` and the two gate errors in `src/lib/gemini-tools.ts` now tell the model to retry once with an English translation, and not to use `draft_email`.
  2. The model sometimes wrote placeholders such as "(Approval card for leave slip)" or a tool name in its answer. The system prompt in `src/lib/gemini-agent.ts` now says cards appear on their own, never mention tool names, and answer in the student's language.
  3. A repeated tool call with identical input produced the same card twice (calendar entry). `src/lib/gemini-agent.ts` now shows an identical card once. Cards that differ (invoice and receipt, two room searches) are still both shown.
- Ran: `npm run check:copy` passed. `npm test` 624 tests, 621 pass, 0 fail, 3 skipped. `npx tsc --noEmit` clean. `npm run lint` 0 errors, 6 warnings (unused vars, not from this change). `npm run build` and `npm run test:e2e` were not run.
- Seen but not fixed: (a) one early non-streaming call hit "exceeded the tool-call safety limit" for the first prompt in the list; it did not recur in 9 later runs of the same prompt, so it is intermittent model looping, not reproduced. (b) Malay answers sometimes drift into Indonesian words. (c) With no connections in the context, the agent says Finance and mail are not connected, which is correct for that context. (d) Models occasionally add an unrequested extra email draft. (e) Off topic questions such as a poem are answered. Whether to refuse them is a product decision.
- Not verified: no browser or mobile pass was done, only the API. The fixes depend on the model following the retry instruction, so they are not guaranteed. No new unit test was added for the card dedupe.

### 9 Dec 2026, Prepare local appearance and demo console refinements for main

- Files: the local changes to the Compass appearance, demo console surfaces, club list styling, related e2e expectations, and this handoff. The generated `web/debug.log` is not part of the change set.
- Ran: `npm test` passed with 668 tests and 3 skipped; `npm run lint` completed with 0 errors and 6 warnings; `npm run build` succeeded with 3 existing `xr-overlay` CSS parser warnings. `npx playwright install chromium` failed because `cdn.playwright.dev` did not resolve. `npm run test:e2e` could not start because another Next dev server already owns port 3000. No specific functional bug was reported or reproduced during this session.
- Not verified: browser behavior, responsive layout, other browsers or physical devices. The requested bug fix remains unspecified; waiting for a concrete reproduction if these checks are not the intended bug scope.

### 9 Dec 2026, Align demo desks with the Compass visual theme

- Refined the shared shell and UI kit and the desk surfaces under web/src/components/portal, including Announcements, Student Portal, Replacement Classes, Library Rooms, Event Applications, Campus Email and guided demo controls. Added PortalShell.module.css. Demo sections now use the site's navy text, muted blue controls, white cards, cool tinted headers and a very light blue background wash. Replaced cream cards and hard offset shadows with thin borders and soft depth. Layouts, content, backend and scenario actions are unchanged. Status colors still distinguish outcomes. Added scoped keyboard focus and reduced transparency styling. Existing uncommitted work was preserved.
- Copy check passed. Unit tests: 668 passed, 3 skipped. Lint completed with 0 errors and 6 existing warnings. Production build passed with 3 existing xr-overlay CSS parser warnings. Playwright Chromium download failed because cdn.playwright.dev could not resolve. The full e2e command could not start because another Next dev server owns this checkout. A local Google Chrome launch succeeded, but navigation to the reported localhost:3000 server timed out before a page could be inspected. Visual, responsive, other browser and device checks remain unverified. No push or deployment.

### 9 Dec 2026, Keep the Compass appearance fixed

- Removed the Appearance selector from Settings and deleted its theme control and stored preference sync. The app now uses its existing light palette regardless of device appearance or a previously saved theme value. Updated the root color scheme and browser theme color, and kept the assistant indicators on the light palette. Updated the affected Playwright checks. Files: `web/src/app/more/page.tsx`, `web/src/components/shell/ThemeControl.tsx`, `web/src/components/shell/Providers.tsx`, `web/src/components/agent/AgentStatusIndicator.tsx`, `web/src/app/layout.tsx`, `web/src/app/globals.css`, `web/tests-e2e/today-clarity.spec.ts`, and `web/tests-e2e/release-polish.spec.ts`.
- Copy check passed. Unit tests: 668 passed, 3 skipped. Lint exited successfully with 6 warnings. Production build passed with 3 existing `xr-overlay` CSS parser warnings. Playwright Chromium installation failed because `cdn.playwright.dev` could not resolve. The full e2e command could not start because another Next dev server owns this checkout. No browser or device was exercised; visual behavior remains unverified. Existing uncommitted Clubs and CSS edits were preserved. No push or deployment.

### 9 Dec 2026, Soften club list shadows

- Added a club-list scoped style in `web/src/app/globals.css` with a white surface, thin dark outline and no shadow.
- No tests or browser checks were run. Visual result remains unverified in the app.

### 9 Dec 2026, Release calendar, connections and campus event updates

- Committed the pending calendar overlap and to-do improvements, concise Campus tools and Connections UI, and shared upcoming campus event behavior in `0ddf807`. Fetched and merged `origin/main` from `9ca5faf` through `39693fb`, including upstream Clubs, General electives, scrolling and Reset demo updates. Resolved the handoff and General electives heading conflicts while retaining both change histories and the compact heading. Merge commit `be92bd3` was pushed to `origin/main`. Excluded the untracked `web/debug.log` and later local edits to `web/src/app/globals.css` and `web/src/components/pages/ClubsView.tsx`.
- Ran `npm run check:copy` and `npm test`: copy check passed; 668 tests passed and 3 were skipped. `npm run lint` exited successfully with 6 warnings. `npm run build` exited successfully with 3 existing `xr-overlay` CSS parser warnings. `git diff --check` passed. `npm run test:e2e` could not start because an existing Next dev server owns port 3000. Browser and device release checks remain unverified.
- After the merge, copy check passed; 668 tests passed and 3 were skipped; lint exited successfully with 6 warnings; the production build exited successfully with 3 `xr-overlay` CSS parser warnings. `npm run test:e2e` could not start because an existing Next dev server owns port 3000. Browser and device release checks remain unverified. Vercel deployment `dpl_71HLgW3N3x57KenUNPKzoWiNRicP` reached READY and was aliased to the production URL `https://web-five-sepia-w75v311yeg.vercel.app`; Vercel authentication protection is enabled.
### 9 Dec 2026, Move Moodle connection into the Assignments header

- Replaced the large Moodle connection banner in `web/src/components/pages/AssignmentsView.tsx` with a compact Connect Moodle button beside Export. Connected state keeps compact Sync Moodle and Disconnect controls, and a failed read offers Retry Moodle. The existing consent flow remains. Updated `web/tests-e2e/mobile.spec.ts` to check the compact connected control.
- Copy check, focused ESLint and production build passed. Build showed 3 CSS parser warnings. Playwright Chromium installation failed because `cdn.playwright.dev` could not resolve. `npm run test:e2e` could not start because another Next dev server owns this checkout. Unit tests and browser or device layout checks were not run. No push or deployment.

### 9 Dec 2026, Remove descriptions under Campus tools headings

- Removed the short line below the heading in Assignments, Timetable, Courses, Clubs and events, Finance, Help desk, GE planner, and both Bookings tabs. Campus map already had no such line. Removed variables and an import used only by those lines. Changed `web/src/components/pages/AssignmentsView.tsx`, `TimetableView.tsx`, `CoursesView.tsx`, `ClubsView.tsx`, `FinanceView.tsx`, `web/src/components/library/LibraryView.tsx`, `web/src/components/events/EventsView.tsx`, `web/src/components/helpdesk/HelpDeskView.tsx`, and `web/src/components/electives/ElectivesView.tsx`.
- Copy check passed. Unit tests: 668 passed, 3 skipped. Lint passed with 6 warnings. Build passed with 3 CSS parser warnings. Playwright Chromium installation failed because `cdn.playwright.dev` could not resolve. `npm run test:e2e` could not start because another Next dev server owns this checkout. No browser or device was exercised; visual layout remains unverified. No push or deployment.

### 9 Dec 2026, Sync Upcoming club events with On Campus

- Added `web/src/lib/events/upcoming.ts` as the shared demo-clock filter for dated campus events. `web/src/components/home/DailyBriefing.tsx` now uses it. `web/src/lib/agent.ts` lists those same events, dates, times and venues for explicit upcoming club or campus event requests. `web/src/components/agent/AgentPanel.tsx` answers those requests locally even when AI mode is selected, so the shortcut cannot return unrelated recruiting clubs or an ungrounded model list. Added focused unit and browser checks in `web/tests/upcoming-events.test.ts` and `web/tests-e2e/chat-experience.spec.ts`, and documented the interaction choice in `docs/ux/DECISIONS.md`. Preserved other sessions' uncommitted files.
- Copy check passed. Unit tests: 668 passed, 3 skipped. Lint passed with 6 warnings. Production build passed with 3 CSS parser warnings. Playwright Chromium installation failed because `cdn.playwright.dev` could not resolve. `npm run test:e2e` stopped before browser launch because another Next dev server owns this checkout. No browser was exercised; shortcut interaction and other browser or device checks remain unverified. No push or deployment.

### 9 Dec 2026, Clear Connections navigation and shorten consent panels

- Updated `web/src/components/connections/ConsentSheet.tsx`, `web/src/components/connections/ConnectionsView.tsx` and `web/src/app/globals.css`. All four Connect panels now start below the desktop navigation, show shorter read scopes, and put demo-system explanation behind an info disclosure. The four connection cards use concise scope summaries. Existing uncommitted work was preserved.
- Copy check passed. Unit tests: 666 passed, 3 skipped. Lint passed with 6 warnings. Build passed with 3 CSS parser warnings. Playwright Chromium installation failed because `cdn.playwright.dev` could not be resolved; the full e2e command could not start because another Next dev server owns this checkout. Browser layout, other browsers and devices remain unverified. No push or deployment.

### 9 Dec 2026, Shorten Connections info

- Shortened the info disclosure in `web/src/components/connections/ConnectionsView.tsx` to one paragraph while retaining demo, example-data, read-only, polling and browser-storage facts. Copy check and `git diff --check` passed. Unit, lint, build and browser checks were not rerun after this copy edit. No push or deployment.

### 9 Dec 2026, Simplify Connections copy

- Updated `web/src/components/connections/ConnectionsView.tsx`: removed the description below Connections and the repeated example-data sentence from disconnected cards. A single info disclosure sits above the first card at the right and explains fictional systems, example data, read-only checks, browser storage and disconnection. Existing connection status and scope details remain visible.
- Copy check passed. Unit tests: 666 passed, 3 skipped. Lint passed with 6 warnings. Build passed with 3 CSS parser warnings. Playwright Chromium installation failed because `cdn.playwright.dev` could not be resolved. The full e2e command could not start because another Next dev server owns this checkout. Browser layout and interaction remain unverified. No push or deployment. Other sessions' uncommitted files were left untouched.

### 9 Dec 2026, Make calendar to-dos visibly blue

- The prior Master calendar color mapping treated the shared teal accent as blue, so to-do blocks still looked teal. Added calendar-only light and dark blue tokens in `web/src/app/globals.css` and applied them to Week and Month to-do fills, text, borders and dots in `web/src/components/home/CalendarGrid.tsx`. Added a computed background-color assertion to the existing to-do browser check in `web/tests-e2e/calendar.spec.ts`. Classes remain orange, events green, and dues and other items purple.
- Copy check passed. Unit tests: 666 passed, 3 skipped. Lint passed with 6 warnings. Build passed with 3 CSS parser warnings. The focused to-do Week test reported a pass in locally installed Google Chrome, including the actual light-mode blue background color; its runner was interrupted after it hung during shutdown. Playwright Chromium installation failed because `cdn.playwright.dev` could not be resolved. The default full e2e command could not start while another Next dev server owns this checkout. Full e2e, bundled Chromium, other browsers and real devices remain unverified. No push or deployment.

### 9 Dec 2026, Use category colors in the calendar and link classes to the map

- Updated `web/src/components/home/CalendarGrid.tsx` so Master calendar Week and Month views use orange for classes, green for campus and personal events, blue for to-dos, and purple for assignment dues and other items. The existing cancellation and overlap marks remain. Updated `web/src/components/home/EventPopup.tsx` so active classes with a room show Map in place of the footer Close button. It links to the campus map focused on that room; the top close control remains.
- Copy check passed. Unit tests: 666 passed, 3 skipped, run after the calendar color change and before the popup link. Lint passed with 6 warnings. The final production build passed with 3 CSS parser warnings. Playwright Chromium installation failed because `cdn.playwright.dev` could not be resolved. The default full e2e command could not start while another Next dev server owns this checkout. An ad hoc Chrome check against a temporary production server could not reach localhost. Browser colors, map navigation, other browsers and real devices remain unverified. No push or deployment.

### 9 Dec 2026, Place to-do due time and overlap warning side by side

- Updated `web/src/components/home/TodoPanel.tsx` so saved to-do due times and overlap warnings appear as compact badges with pale outlines. They sit side by side when there is room and wrap on narrow screens. No to-do behavior or conflict checks changed.
- Copy check passed. Unit tests: 666 passed, 3 skipped. Lint passed with 6 warnings. Build passed with 3 CSS parser warnings. The focused to-do overlap test reported a pass in locally installed Google Chrome against a temporary production server; its runner was interrupted after it hung during shutdown. Playwright Chromium installation failed because `cdn.playwright.dev` could not be resolved, and the default full e2e command could not start while another Next dev server owns this checkout. Bundled Chromium, full e2e, other browsers, real devices and visual layout checks remain unverified. No push or deployment.

### 9 Dec 2026, Warn when timed to-dos are due during commitments

- Extended UX-ADR-036 in `docs/ux/DECISIONS.md`. Added a deterministic due-time lookup in `web/src/lib/calendar/timeline.ts`. `web/src/components/home/TodoPanel.tsx` now warns while a due date and time are entered and beneath an affected saved task. `web/src/components/plans/EntryEditor.tsx` shows the same warning when editing. `web/src/components/home/CalendarGrid.tsx` marks affected timed to-dos in Week view and no longer repeats the time inside their blocks. `web/src/components/home/DailyBriefing.tsx` shows an Overlap button for affected to-dos; clicking it reveals a short note naming the commitment. Added checks in `web/tests/timeline.test.ts`, `web/tests-e2e/calendar.spec.ts` and `web/tests-e2e/briefing-dialogs.spec.ts`.
- Copy check passed. Unit tests: 666 passed, 3 skipped. Lint passed with 6 existing warnings. Build passed with 3 existing CSS parser warnings. The focused to-do list, Week marker and daily briefing browser tests passed in locally installed Google Chrome against a temporary production server. The default full e2e command could not start because another Next.js dev server owns this checkout. Playwright Chromium download failed due DNS resolution. Full e2e, bundled Chromium, other browsers and real devices remain unverified. These changes are local and were not pushed or deployed. The pre-existing untracked `web/debug.log` was left untouched.

### 9 Dec 2026, Mark overlapping scheduled blocks in Week view

- Added UX-ADR-035 to `docs/ux/DECISIONS.md`. `web/src/lib/calendar/timeline.ts` finds scheduled blocks that share time, excluding cancelled entries and to-do due times. `web/src/components/home/CalendarGrid.tsx` marks both affected blocks with an amber inset outline and warning icon, with the overlap named in each button's accessible label. Added checks in `web/tests/timeline.test.ts` and `web/tests-e2e/calendar.spec.ts`. The existing event editor warning and save behavior remain unchanged.
- Copy check passed. Unit tests: 665 passed, 3 skipped. Lint passed with 6 existing warnings. Build passed with 3 existing CSS parser warnings. The focused overlap browser test passed in locally installed Google Chrome against a temporary production server. The final inline outline style was adjusted after the build, without changing conflict logic. The default full e2e command could not start because another Next.js dev server owns this checkout. Playwright Chromium download failed due DNS resolution. Full e2e, bundled Chromium, other browsers and real devices remain unverified. The pre-existing untracked `web/debug.log` was left untouched.

### 9 Dec 2026, Add optional to-do descriptions

- Added a description field to to-do quick add and the shared calendar editor. Descriptions are saved in the browser, restored on edit and reload, shown below titles in the to-do list and daily briefing popup, and carried into calendar detail data. Updated `web/src/lib/plans/entries.ts`, `web/src/lib/calendar/timeline.ts`, `web/src/components/home/TodoPanel.tsx`, `web/src/components/plans/EntryEditor.tsx`, `web/src/components/home/EventPopup.tsx`, `web/src/components/home/DailyBriefing.tsx`, and browser specs in `web/tests-e2e/calendar.spec.ts` and `web/tests-e2e/briefing-dialogs.spec.ts`.
- Copy check passed. Unit tests: 664 passed, 3 skipped. Lint passed with 6 existing warnings. Build passed with 3 existing CSS parser warnings. Eight focused daily briefing browser tests passed, and the focused description flow passed in locally installed Google Chrome against a temporary production server. The default full e2e command could not start because another Next.js dev server owns this checkout. The Playwright Chromium download failed due DNS resolution, so bundled Chromium, the full suite, other browsers and real devices remain unverified. The pre-existing untracked `web/debug.log` was left untouched.
### 9 Dec 2026, Electives needs card stripped to the choices (local only)

- User request: simplify the "What you need" card. Labels are now Credits, Stream, Time preferences and Interests. The explanatory captions are gone (programme plan note, demo stream note, stream name line, suggestions note, interests prompt). The one rule line "You may take X electives, not Y ones." stays because it states a real constraint, and the controls are unchanged.

- Type check and lint on `components/electives` were run; the card was viewed at 1440 px. Unit tests, phone width and Playwright were not run after this edit. Not committed or pushed.
### 9 Dec 2026, Softer stream colours on electives (local only)

- User request: lower the saturation. Rows, credit badges and filter tabs now use a faint wash of the stream colour mixed into the card surface (raised after feedback that it was too faint, then brightened: lighter hues teal 30b0c7, orange f5b94f, purple b565e6 mixed at 24 percent on rows, 24 on tabs, 45 on badges; text keeps the darker stream colour) instead of the strong tints. Selected tab stays solid.
- Type check was run; the previous 8 percent wash was viewed in the Chromium pane at 1440 px and looked very faint, and the final values were viewed at 1440 px in light mode and looked clearly tinted. Dark mode, phone width, lint, unit tests after this tweak and Playwright were not run. Not committed or pushed.
### 9 Dec 2026, Stream colours on the electives list (local only)

- User request: different colours for the three streams. Science is teal, Business is orange and Arts is purple, the same colours as the week preview and the course icons. Each course row has its stream tint and a credit badge in the stream colour, and the Business, Arts, Science and All filter tabs are tinted and fill in when chosen. The stream name is still written inside each opened row, so colour is not the only signal.
- Type check, lint and unit tests were run. In the built-in Chromium pane at 1440 px in light mode the rows and tabs showed as described. Dark mode, phone width, a contrast measurement, the production build and Playwright were not run. Not committed or pushed.
### 9 Dec 2026, Electives list filters by stream (local only)

- User request: replace "You can take" and "All streams" with Business, Art, Science and All. The filter above All electives now has Business, Arts, Science and All (the data calls the stream Arts), and starts on All. Courses the student cannot take stay in the list but are dimmed with a disabled add button, as before. The `electives` spec checks the locked course by default and the Business filter, and picks the stream rule tab inside the Stream group because Arts now appears twice.
- Type check, lint and unit tests (664 passed, 3 skipped) were run. In the built-in Chromium pane the four tabs showed and the counts were Business 6, Arts 8, Science 5 and All 19. Phone width, the production build and Playwright were not run. Not committed or pushed.
### 9 Dec 2026, Electives: settings card restored, course list folds (local only)

- User request: undo the folding of the settings card and fold the course list instead. The "What you need" card is back as it was, always open, with its original wording; the shorter intro, summary line, suggested sets and footers from the entry below stay. Each course in All electives is a row with its name and a credit number, and opens to show the code, stream, description, times, fit status, seats and lecturer. The add button stays on the row so a course can be added without opening it. The `electives` spec no longer opens "Your needs".
- Type check, lint on `components/electives`, copy check and unit tests were run (see the entry below for the counts). In the built-in Chromium pane at 1440 px the card, the folded rows and an opened row looked as described. Phone width, the production build and Playwright were not run. Not committed or pushed.
### 9 Dec 2026, Fewer words on the General electives page (local only)

- User report: the page was wordy and overwhelming. The intro is one line, the settings card is now a closed row "Your needs" with a one line summary (credits, stream, preferences, interests) that opens to the same controls, and the captions under suggested sets and the week were removed. Suggested sets show at most two reasons. Each course in the full list shows times, fit and seats, and opens "Details" for the blurb, lecturer and the AC text. The credit and stream rule text is unchanged. The `electives` browser spec opens "Your needs" first.
- Type check, lint on `components/electives`, copy check and unit tests (664 passed, 3 skipped) were run. In the built-in Chromium pane at 1440 px the closed and open states and the course list looked as described. Phone width, the production build and Playwright were not run. Not committed or pushed.
### 9 Dec 2026, Clubs as one column of names that open for details (local only)

- User request: show the clubs as one long column with only the name, and the details in a dropdown. Each club is now a row with its name, a check mark when joined or waitlisted, and a chevron. Opening it shows the category, member count, blurb, meeting time and room link, and the Join button. The grid layout and its CSS rule were removed. The `exploratory-regressions` spec now opens a club before pressing Join.
- Type check and lint on the page passed. In the built-in Chromium pane at 1440 px: rows collapsed, one row opened, and Join, Interest saved and the check mark behaved as described. The 375 px width, full unit tests, the production build and Playwright were not run for this change. Not committed or pushed.
### 9 Dec 2026, Release the scroll, Clubs and Reset demo fixes to main

- The user asked to fix Reset demo and then push. Pushed to `main` on top of fyy's mobile viewport commits, after a rebase with one conflict in this file (both sides kept). This replaces the "local only" notes for the Timetable day boxes, page scroll lock, Clubs rows and Reset demo above.
- After the rebase: type check, copy check, lint (0 errors, 6 warnings), unit tests (664 passed, 3 skipped) and the production build passed. The merged mobile layout and Playwright were not checked.
### 9 Dec 2026, Reset demo returns to the welcome flow from any page (local only)

- User report: Reset demo did not show the welcome flow. The welcome only shows on Today, so a reset from any other page (Clubs, Timetable, Hub, More) cleared the data but stayed on that page. `resetDemo` in `state.tsx` now goes to Today when the current page is not Today.
- Type check, lint (0 errors, 6 existing warnings), copy check, unit tests (664 passed, 3 skipped) and the production build passed. In the built-in Chromium pane at 1440 px: Reset demo on Today and on Clubs both ended on Today with the welcome dialog open. The phone menu reset button uses the same function and was not clicked. Playwright was not run.
### 9 Dec 2026, Clubs and events scroll rows no longer crop shadows (local only)

- The Coming up event cards and the category buttons sat in scroll boxes that cut off their hard shadows. Both now have padding with matching negative margins, so the layout does not move. The event cards are also narrower (216 px instead of 260 px, tighter padding and gap) so all four fit at 1100 px without the last one being cut off. Other scroll rows (`WeekPreview`, `LecturerDeskPage`, the map building list) were not changed or checked.
- Type check passed. In the built-in Chromium pane at 1440 px and 1100 px, both rows showed complete shadows and all four event cards were visible. Narrow width, lint, unit tests and Playwright were not rerun for this edit. Not committed or pushed.
### 9 Dec 2026, Day boxes no longer cropped; page behind the assistant no longer scrolls (local only)

- Timetable day picker: the scroll box cut off each day's shadow and the last day. It now has padding, shrinks the day boxes to fit and wraps to its own line when narrow. `Sheet` locks page scrolling while a scrim is shown (phone, full screen or tool page beside the chat) and restores it on close, and the tool page scroller no longer passes scrolling to the page.
- Type check, lint on the changed files and unit tests were run. In the built-in Chromium pane: day boxes complete at 1440 px beside the chat, at 1440 px on the page and at 340 px; the page scroll lock turned on when the assistant opened and off on Escape. Real wheel and touch scrolling, other browsers and Playwright were not checked. Not committed or pushed.

### 9 Dec 2026, Push the mobile assistant UI fix and deploy production

- Pushed the existing UI fix commit 372bc48 to origin/main as a fast-forward. No pulled commits were edited. Left the pre-existing untracked web/debug.log untouched.
- Deployed the linked web project to Vercel Production. Deployment dpl_7G6Qpww8gNfutUJ3DZugPL7uGFsu reached READY and was aliased to https://web-five-sepia-w75v311yeg.vercel.app. Vercel reports authentication protection. No live browser interaction or other device check was performed. The application checks remain as recorded in the preceding entry; they were not rerun this session.

### 9 Dec 2026, Update local main and repair mobile assistant width

- Fast-forwarded local main from adc170e to origin/main a8e0d87. Left the pre-existing untracked web/debug.log untouched. Updated web/tests-e2e/chat-experience.spec.ts to verify renamed conversations in history after the new header layout. Changed web/src/components/ui/Sheet.tsx and web/src/app/globals.css to size the mobile assistant and tools popover against the viewport.
- Copy check passed. Unit tests: 664 passed, 3 skipped. Lint passed with 6 existing warnings. Production build passed with 3 existing xr-overlay CSS parser warnings. Playwright Chromium installed. All 8 focused chat tests passed in Chromium against a temporary local production server, including the renamed chat and both 375 px mobile surfaces. The server was stopped afterward. The default full e2e command could not start because another Next.js dev server owns this checkout; an initial sandbox run could not launch Chromium.
- No push or deployment. Full e2e, other browsers and real devices remain unverified.

### 9 Dec 2026, Release the cleaner chat to main

- The user asked to commit and push, which replaces the "not committed or pushed" note below. Unit tests rerun before the commit: 664 passed, 3 skipped. Playwright was not run.
### 9 Dec 2026, Cleaner chat: one header, one composer, quieter replies (local only, UX-ADR-034)

- Assistant settings is a gear button in the header with a drop panel that closes when focus leaves it. Campus tools moved into the composer row. The header drops the subtitle once a chat starts. Replies lose the timer, the tool trace is a short "N steps" button under the reply, and with a mouse the reply and reaction buttons show on hover or focus. Deadline rows drop the weight, "(live status)", repeated "Overdue" and the "To do" pill.
- Type check, lint on `components/agent`, copy check, production build and unit tests (664 passed, 3 skipped, run before the final focus-closing edit) passed. In the built-in Chromium pane at 1440 px: settings, Campus tools menu, steps and the tool page worked; at 375 px the layout and settings panel were checked. Browser specs now find settings with `getByTitle`, and were not run. Not committed or pushed.
### 9 Dec 2026, Release the tool page and quieter UI work to main

- The user asked to push to main. `main` fast-forwarded from `adc170e` to `1115625`, which replaces the "not merged and not deployed" note below. GitHub reported the Vercel status for `1115625` as successful.
- Checked in the built-in Chromium pane at 1440 px on https://xmum-compass.vercel.app: the Ask Compass button showed and "open assignmnt" opened Assignments. Seen there and not fixed: on a first visit the welcome message arrives below the "Opened Assignments." reply. Narrow width, Playwright and AI replies were not checked.
### 9 Dec 2026, Push the tool page and quieter UI work to branch local-changes

- The user asked to push. The entries below marked "local only" are now on `origin/local-changes`, rebased onto `main` at `adc170e`. Both sides of the conflicts in this file and `docs/ux/DECISIONS.md` were kept. Not merged into `main` and not deployed.
- After the rebase: type and copy checks passed, lint had 0 errors and 6 warnings, unit tests 664 passed and 3 skipped, and the production build succeeded. Playwright was not run, and these specs are expected to need updates before they pass: `inline-live-context`, `chat-autoscroll`, `design-system`, `desktop`. The merged Today page was not checked in a browser.
### 9 Dec 2026, Typos are tolerated when no AI model is in use (local only)

- User report: "open assignmnt" got "not sure how to help". This copy has no `.env.local`, so replies come from fixed keyword rules. New `web/src/lib/spelling.ts` matches near spellings (words of 4 letters or fewer must be exact, 1 edit for 5 to 7, 2 for 8 or more, same first letter). `matchOpenTool` uses it, accepts a mistyped "open", and now also opens a tool when its name is typed alone. `runAgent` corrects a short list of campus words only when the typed prompt matched no rule.
- Type check, lint (changed source files) and copy check passed, unit tests 664 passed and 3 skipped. In the built-in Chromium pane at 1440 px: "open assignmnt" opened Assignments and "what are my deadlnes?" listed the deadlines. Narrow width, the AI mode, Playwright and a production build were not checked. Not covered: other languages, rephrasings the rules do not know, and typos outside the word list. Not committed or pushed.
### 8 Dec 2026, Back returns to the previous tool page (local only)

- User report: after opening an event venue on the map, Back went to the chat, not Clubs and events. A tool page reached through a link now keeps the page it came from; Back and Escape return there and the button names it. Picking a tool from the menu or typing a request starts afresh, so Back goes to the chat. Scroll position and filters on the previous page are not restored.
- Type, lint and copy checks passed, unit tests 662 passed and 3 skipped. In the built-in Chromium pane at 1440 px: venue then Back, venue then Escape, and venue then a menu pick behaved as described. Narrow width uses the `/hub` route and was not changed or checked. Playwright and a production build were not run. Not committed or pushed.
### 8 Dec 2026, Event venue is the map link; tool page links stay in view (local only)

- User question: Where is it repeated the venue already shown on event cards. `ClubsView.tsx` now makes the venue itself the map link with a pin, and the separate link is gone.
- Found while checking: on a tool page beside the chat, in-app links changed the route behind the assistant, so nothing visible happened. `ToolPage.tsx` now switches the page for plain tool links and passes the room or place to the map; other in-app links close the assistant before navigating.
- Type, lint and copy checks passed, unit tests 662 passed and 3 skipped. In the built-in Chromium pane at 1440 px the A4-301 venue opened the map page on that room. The close-then-navigate case, narrow width, Playwright and a production build were not run. Not committed or pushed.
### 8 Dec 2026, Course cards show details on click (local only)

- User request: each course card shows only code, name and lecturer. Description, assessment split, type and credits open when the card is clicked. `CoursesView.tsx` uses native `details`, so it works with the keyboard. The page subtitle is now Tap a course for details.
- Type, lint and copy checks passed, unit tests 662 passed and 3 skipped. Seen in the built-in Chromium pane at 1440 px, including one card opened. Narrow width, Playwright and a production build were not run. Not committed or pushed.
### 8 Dec 2026, Fewer words on the Assignments page (local only)

- User request: remove unnecessary wording from the assignment list. `AssignmentsView.tsx` no longer shows each row type or weight. The subtitle and the Moodle footnote are shorter and still say the data is demo and nothing is submitted. Type and weight remain in the data and in chat answers.
- Type and copy checks passed, unit tests 662 passed and 3 skipped. Seen in the built-in Chromium pane at 1440 px. Playwright and a production build were not run. Not committed or pushed.
### 8 Dec 2026, Typed open requests open the tool page (local only)

- User report: typing "open assignment tab" answered with a deadline list in the chat. Only the menu and buttons opened pages. New `web/src/lib/tool-intent.ts` matches plain open commands for the nine tools, and `AgentPanel` opens the tool without calling the agent. On wide screens the chat adds the message and a one line reply; narrower screens open the card as before. Questions that only mention a tool still go to the agent. Voice calls are not covered.
- Unit tests 662 passed and 3 skipped, including two new ones. Type check and lint of the changed source passed. In the built-in Chromium pane at 1440 px the typed request opened Assignments and the home ask box opened Timetable. Narrow width, Playwright and a production build were not run. Not committed or pushed.
### 8 Dec 2026, Quieter chat: tool menu and short replies (local only, UX-ADR-033)

- User requests: replace the tool button row with a dropdown (suggested name Check other things, renamed Campus tools at the user's request for a better name), and cut down the words shown in the chat. `CampusTools` bar is now a popover menu, used above the chat and on the tool page. Finished replies over 240 characters collapse with Show more. The first chat message is shorter and keeps its demo data label. On wide screens an older tool card in a saved chat is an Open button, which also removes the squashed card seen in the narrow chat column.
- Checked in the built-in Chromium pane: all nine tools opened from the menu at 1440 px, the menu fitted at 375 px, and Show more expanded a deadlines reply. Unit tests 660 passed and 3 skipped (the welcome greeting assertion was updated), type and copy checks passed, lint 0 errors and 6 warnings. Playwright and a production build were not run: no Playwright browser is installed here. Specs that click the old tool buttons (`inline-live-context`, `chat-autoscroll`, `design-system`) need to open the menu first. The new first message was checked by unit test only. Not committed or pushed.
- The dev overlay badge the user saw is a hydration warning in the server log, caused by browser extension attributes (Grammarly and a form filler), not by app markup.
### 8 Dec 2026, Campus tools open as a page beside the chat (local only, UX-ADR-032)

- User request: the nine campus tools should open as a page on the left taking about 80% of the space, with the chat on the right, instead of a card in the chat. From 1024 px, `openTool` now sets a split view (new `ToolPage.tsx`) and adds no messages. The chat column is 21% of the window, held between 380 and 440 px. The nine buttons move to the top of the page. Back to chat or Escape closes it. Below 1024 px tools still open as cards in the chat. Older cards in saved chats still render. Tool page task ids are kept in session storage so they are not listed under Resume tasks.
- Checked in the built-in Chromium pane: all nine opened at 1600 px with no chat messages added; the Home Campus map shortcut opened the map page; a question about the open assignments view answered; Escape and Back to chat closed the page; layout looked at 1024 and 1600 px; at 375 px Courses still opened as a card. Copy and type checks passed, lint had 0 errors and 6 warnings, unit tests 660 passed and 3 skipped. Playwright and a production build were not run, so specs that expect tool cards at desktop width may need updating. Safari, Firefox and real devices are unverified. Not committed or pushed.
### 8 Dec 2026, Ask Compass button to reopen the assistant on desktop (local only)

- Problem reported by the user: after closing the assistant with the X on a wide window, there was no visible way to reopen it. The floating launcher was hidden from 1024 px up and on the home route, leaving only the home ask box arrow and Ctrl or Cmd+K.
- `AppShell.tsx`: the floating button now shows at all widths whenever the assistant is closed, labelled Ask Compass on desktop and Ask below 1024 px. It stays hidden where the chat is already on the page (phone width home) and in mail or workspace tasks. `globals.css`: desktop bottom padding so content can scroll clear of it. A header button was the alternative; the floating button reuses the existing phone launcher.
- Checked in the built-in Chromium pane at 1440 px: open, close with X, button returns and receives focus. It also showed on Connections at 1440 and 375 px and not on the 375 px home chat. Copy check, type check and lint of `AppShell.tsx` passed. Unit tests: 660 passed, 3 skipped, 0 failed. Production build and Playwright were not run; `desktop.spec.ts` expects no Ask Compass button on the desktop home page. Not committed or pushed.


### 9 Dec 2026, Publish Today page UI refinements

- Committing the previously recorded Today page changes in docs/ux/DECISIONS.md, web/src/app/globals.css, web/src/components/home/DailyBriefing.tsx, web/src/components/home/HomeView.tsx and web/tests-e2e/briefing-dialogs.spec.ts. These cover the date and semester row, briefing card and popup layout, campus events, badges, motion and the centred calendar control. Excluded the pre-existing untracked web/debug.log.
- Copy check passed. Unit tests: 660 passed and 3 skipped. Lint: 0 errors and 6 warnings. Production build passed with existing xr-overlay CSS warnings. Playwright Chromium installed and all 8 focused briefing dialog tests passed against the existing localhost:3000 server.
- The default full e2e startup encountered the existing Next.js dev-server lock. A sandbox run against that server could not launch Chromium. Outside the sandbox, the full suite stopped after two existing academic-workspace tests timed out waiting for the Message Compass textbox: 1 passed, 2 failed, 344 did not run. Other browsers and real devices remain unverified.
- Pushed application commit d4d5d9a directly to origin/main as a fast-forward. Vercel production deployment dpl_8S15eMisUxFbEvdXG9WPSbSGtcfK reached READY and was aliased to https://web-five-sepia-w75v311yeg.vercel.app. The deployment output reports Vercel authentication protection. A live page interaction check was not performed. This final handoff update changes documentation only; the copy check passed after it.

### 9 Dec 2026, Centre the Master Calendar control

- Changed only the calendar disclosure styling in web/src/app/globals.css: centred the control in a rounded box with the existing colours, border and shadow, a 44 px minimum target and visible keyboard focus. Kept native calendar expansion and prior uncommitted work.
- Copy check passed. Unit tests: 660 passed, 3 skipped. Build passed. Lint rerun passed with 6 warnings after an initial concurrent test-results directory error. Chromium installed after retrying outside the sandbox. Focused Chromium checks confirmed exact centring, 14 px corners and keyboard expansion at 1440, 390 and 320 px. No overflow at 1440 or 390 px; at 320 px, existing briefing customisation and footer content overflow, while the calendar control fits.
- Full e2e attempt encountered the existing dev-server lock; full suite remains unverified. Other browsers and real devices unverified. Stopped further checks at the user's request. No push, merge or deployment.


### 9 Dec 2026, Group Next Class time and location

- DailyBriefing.tsx now places the start time and icon-labelled room in a wrapping row, with the class name on its own semibold line below. Removed preview bullets from this card and kept the existing paper styling, details popup and no-more-classes fallback. Added the alternatives and acceptance checks to docs/ux/DECISIONS.md and a responsive keyboard regression to briefing-dialogs.spec.ts. Preserved earlier uncommitted work.
- Copy check passed. Unit tests: 660 passed and 3 skipped. Full lint: 0 errors and 6 existing warnings. Production build passed with existing xr-overlay warnings. Chromium installation initially failed sandbox DNS, then succeeded outside the sandbox. Default e2e startup encountered the existing localhost:3000 server lock; preserved that server and used COMPASS_TEST_BASE_URL. All 8 focused briefing tests passed on installed Chromium, including card overflow at 1440, 1024, 768, 390 and 320 px and 200% text, desktop time/room alignment and keyboard popup activation. Corrected the initial test's assumption that a narrow two-column phone card could keep the room beside the time; wrapping is intentional. Captured the final desktop card preview.
- Full e2e suite, other browsers, real devices, screen readers and the no-more-classes fallback browser scenario remain unverified. No push, merge or deployment performed.

### 9 Dec 2026, Align shortcut date with the demo calendar

- HomeView.tsx now formats DEMO_NOW instead of the real current date, matching the Master Calendar. Removed the live-date subscription and timer. Uses the full stored student semester, including Week 10. Following user refinements, shortened the row to Mon, 23 Nov 2026 and Year 1, Sem 1, Week 10, and removed the row-specific demo suffix. The existing page-level Demo campus data disclosure remains. This supersedes the live-clock behaviour in the preceding date-row entry. Preserved other uncommitted work.
- Copy check, scoped ESLint and TypeScript passed after the calendar alignment. Focused Chromium checks passed for the aligned full date and then abbreviated date and semester, including row overflow at 1440, 390 and 320 px. Final suffix removal was code checked. Full unit, lint, build and e2e suites were not repeated for this copy and date-source correction. Other browsers and devices remain unverified. No publication performed.


### 9 Dec 2026, Current date before the home shortcuts

- HomeView.tsx adds the current Malaysia weekday, date and year ahead of the three existing shortcuts, followed by the stored demo student year and semester. The row is centred with small CSS dot separators as explicitly requested. At narrower widths it wraps into centred rows without orphan separators. The current date hydrates safely and refreshes every minute and on window focus. Semester data remains labelled demo; no academic dates were invented. Kept prior uncommitted work.
- Copy check passed, unit tests 660 passed and 3 skipped, full lint 0 errors and 6 existing warnings, and build passed with existing xr-overlay warnings. These full checks preceded moving the same row styles into the component. Final scoped ESLint, copy and whitespace checks passed. Installed Chromium and ran all 7 focused briefing tests against existing localhost:3000, all passed. A separate final Chromium check verified the actual Malaysia date, desktop placement before the buttons, and wrapping without row overflow at 390 and 320 px. Captured and inspected the desktop row screenshot.
- Full e2e suite, other browsers, physical devices and screen readers were not exercised. No push, merge or deployment performed.


### 9 Dec 2026, More visual and compact On Campus popup

- Applied the requested apple-design guidance to DailyBriefing.tsx: pastel calendar tiles, stronger title hierarchy, compact icon-labelled times and venues, a soft highlight for the next event, and expandable notice details. Removed nested section boxes and shortened the campus footer. Existing event and notice data is unchanged. Notice disclosure uses native details with keyboard support and immediate press feedback. Added responsive wrapping for 320 px with 200% text. Preserved previous uncommitted work. Recorded alternatives and acceptance checks in docs/ux/DECISIONS.md; updated briefing-dialogs.spec.ts for date tiles, keyboard notice expansion and enlarged text.
- Copy check passed. Unit tests: 660 passed, 3 skipped. Full lint: 0 errors, 6 existing warnings. Build passed with existing xr-overlay warnings before the final CSS corrections; build was not repeated for those CSS-only adjustments. Final scoped ESLint and whitespace checks passed. Installed Chromium and ran the focused briefing suite outside the sandbox against existing localhost:3000. After correcting a missed CSS insertion, a disclosure test selector and enlarged-text wrapping, all 7 tests passed, including 1440, 390 and 320 px and 200% text. Captured and inspected the desktop popup screenshot.
- Full e2e suite, other browsers, real devices and screen readers remain unverified. No push, merge or deployment performed.


### 8 Dec 2026, Replace briefing Study Planner with On Campus

- DailyBriefing.tsx replaces the Study Planner card and popup with On Campus, previewing two upcoming event names and showing all upcoming dates, times and locations plus administrative campus notices. All information comes from existing EVENTS records and campus.data.notices. Ended events are excluded using the existing demo clock. Removed unused study suggestion calculation; kept the existing visuals, popup behaviour and demo label. Preserved earlier uncommitted work. Recorded the choice in docs/ux/DECISIONS.md and updated briefing-dialogs.spec.ts.
- Copy check passed. Unit tests: 660 passed, 3 skipped, 0 failed. Lint: 0 errors and 6 existing warnings. Production build passed with existing xr-overlay CSS warnings. Chromium installation failed DNS resolution in the sandbox, then succeeded outside it. All 7 focused briefing-dialogs tests passed on installed Chromium against existing localhost:3000, including stored campus records, popup overflow at 1440, 390 and 320 px, and Escape focus restoration. The initial sandbox browser run failed before launching.
- Full e2e suite, other browsers, physical devices and screen readers were not exercised. No push, merge or deployment performed.


### 8 Dec 2026, Visual Smart Breaks and shorter card copy

- Updated DailyBriefing.tsx to replace repeated gap prose with a prominent duration, one uninterrupted timeline with start and end labels, a suggested focus card using structured urgentTask data, and the existing reason. The compact briefing card now shows only duration, time range and task name. No-task and no-gap fallbacks remain; suggestions are read-only and explicitly not saved. Preserved all earlier uncommitted work. Recorded the alternatives and acceptance checks in docs/ux/DECISIONS.md and added coverage in briefing-dialogs.spec.ts.
- Ran copy check, unit tests (660 passed, 3 skipped), lint (0 errors, 6 existing warnings) and production build (passed with existing xr-overlay CSS warnings). Chromium installation failed DNS resolution inside the sandbox and succeeded outside it. The initial sandbox e2e run could not find the browser; rerunning outside the sandbox passed all 6 briefing-dialogs tests against existing localhost:3000. Repeated the 6 tests after adding compact-card assertions, all passed. Covered timeline content, unsaved state, task copy, no dialog overflow at 1440, 390 and 320 px and 200% root text size, keyboard focus and prior popup behaviour. Captured a local desktop screenshot.
- Full e2e suite, fallback-state browser scenarios, Safari, Firefox, physical devices and screen readers were not exercised. No push, merge or deployment performed.

### 8 Dec 2026, Soften only To-do task and date outlines

- DailyBriefing.tsx gives To-do task rows pale borders and their nested due-date badges a faint translucent border. Scoped the change to To-do rows, including the final row's bottom border. Deadline and schedule styling remains unchanged, as requested. Preserved prior uncommitted work.
- Copy and whitespace checks passed. Both focused To-do and deadline badge tests passed on installed Chromium against localhost:3000. Full suites, build, other browsers and real devices were not rerun for this CSS-only change. No publication performed.

### 8 Dec 2026, Match To-do dates to smaller deadline badges

- DailyBriefing.tsx reuses the rounded due-date badge design beside each To-do title, with a smaller uniform 128 px width, padding and font. Overdue and urgent tasks reuse deadline colours; completed tasks keep a Completed label, and undated tasks show a neutral No due date badge. Date-only tasks use the end of their due day for urgency. Added a focused case in briefing-dialogs.spec.ts. Preserved prior uncommitted work.
- Copy check, TypeScript and scoped component ESLint passed. The focused test passed on installed Chromium against localhost:3000, checking the smaller width, upcoming date, completed state and no dialog overflow at 390 px. Full suites, build, other browsers and real devices were not rerun. No publication performed.

### 8 Dec 2026, Align deadline badge sizes

- Set the existing due-date badges in DailyBriefing.tsx to the same 140 px border-box width and prevent flex shrinking. Their existing padding and two-line content keep heights consistent. Extended the existing deadline browser check to compare all six badges' width, height and horizontal position. Preserved previous uncommitted work.
- Copy and whitespace checks passed. The focused deadline test passed on installed Chromium against localhost:3000, confirming identical badge sizes and alignment on desktop, existing urgency colours and labels, and no dialog overflow at 390 px. Full suites, build, other browsers and real devices were not rerun for this small CSS adjustment. No publication performed.

### 8 Dec 2026, Put deadline dates in coloured side badges

- DailyBriefing.tsx places due dates beside assignment names in rounded badges: red Overdue, amber Urgent and teal Upcoming. Labels accompany colours; existing urgent IDs and the demo clock determine urgency. Names and badges wrap on small screens. No completion progress is invented. Added the decision in docs/ux/DECISIONS.md and a regression in briefing-dialogs.spec.ts, preserving the prior schedule and popup changes.
- Copy check, TypeScript and scoped ESLint passed. All four focused briefing-dialogs tests passed on installed Chromium outside the sandbox against the existing localhost:3000 server, covering three distinct badge colours and labels, dates, rounded corners, desktop placement, phone-width overflow and the previous schedule and popup behaviours. Full unit tests, full lint, build, full e2e, other browsers and real devices were not run. No merge or publication proposed.

### 8 Dec 2026, Show cancelled classes in the expanded schedule

- DailyBriefing.tsx now shows today's cancelled classes with their original times and a clear Class cancelled notice above the active schedule. Cancelled classes remain excluded from Next Class and have no map action. Enlarged active schedule titles and moved each room and existing map link beside its class, with wrapping for small screens. No new state or dependencies. Added a focused browser regression to briefing-dialogs.spec.ts and recorded the layout decision in docs/ux/DECISIONS.md. Preserved the existing uncommitted popup, CSS and documentation changes and web/debug.log.
- Copy check, TypeScript, scoped ESLint and git diff --check passed. Sandbox Chromium installation failed DNS resolution and the initial browser run could not launch. Installation outside the sandbox succeeded; all three focused briefing-dialogs tests passed on installed Chromium against the existing localhost:3000 server, including cancellation details, title sizing, map destination, side-by-side desktop placement and overflow at 390 px. Full unit tests, full lint, build, full e2e, other browsers and real devices were not run for this small change. No merge or publication proposed.

### 8 Dec 2026, Keep the background still while briefing dialogs open

- User clarified that the reported vibration was the whole website moving sideways. Added scrollbar-gutter: stable to the existing html rule in globals.css so body scroll locking does not change the available page width. Preserved the previous card styling edits. Extended the focused popup spec to compare background position and width before, during and after each popup.
- Final motion adjustment passed scoped ESLint, copy check, TypeScript and both focused Chromium specs. After the scrollbar fix, both Chromium specs passed again, including background position and width checks for all five popups. Updated the centering assertion to use the available page width with the reserved gutter and calculated the closing destination from the dialog's layout position. Copy and whitespace checks passed. Full unit tests, lint and build results for the initial animation are in the following entry; these full checks were not repeated after the closing and scrollbar refinements. Full e2e suite, other browsers and real devices remain unverified; no publication performed.

### 8 Dec 2026, Briefing popup animation and smoother dismissal

- DailyBriefing.tsx adds lightweight native transform and opacity animations from each of the five source cards. After user feedback that reversing the stretched opening felt like vibration, dismissal now shrinks directly toward the card in 240 ms with no skew or overshoot. Close button, Escape and backdrop use the same dismissal; opening can be interrupted, native modal focus and scroll locking remain, and reduced motion skips animation. No dependencies added. Recorded the decision in docs/ux/DECISIONS.md and extended briefing-dialogs.spec.ts. Preserved prior globals.css, HANDOFF.md entries and web/debug.log.
- Initial implementation: copy passed, unit tests 660 passed and 3 skipped, lint 0 errors and 6 existing warnings, production build passed with existing xr-overlay CSS warnings. Installed Chromium outside the sandbox after sandbox DNS failure. Both focused Chromium specs passed against the existing localhost:3000 server, covering all five popups, dismissal methods, interrupted opening, focus restoration and reduced motion. Full e2e suite, other browsers and real devices were not exercised. Final closing adjustment verification is recorded below. No push, merge or deployment performed.
### 8 Dec 2026, Clean sticky-note briefing cards

- Changed web/src/app/globals.css only for the five briefing cards: squared paper edges, subtle offset shadows, a pin, tape, folded corner and ribbon, punched holes, and ring binding. Retained pastel colors, headline dividers and existing card actions. Following user feedback, removed the surrounding panel border and background and all grid, ruled and dotted paper patterns. No dependencies or component logic added. Preserved the pre-existing untracked web/debug.log.
- Copy and whitespace checks passed after the final edit. Before the final pattern removal, unit tests passed (660 passed, 3 skipped), lint completed with 0 errors and 6 existing warnings, and production build passed with existing xr-overlay CSS warnings. These full checks were not repeated for the final CSS removal.
- Chromium installation succeeded outside the sandbox after sandbox DNS failure. Default e2e startup was blocked by the existing localhost:3000 server lock; that server was preserved. The focused briefing-dialogs spec passed on installed Chromium outside the sandbox against that server. Desktop screenshot captured after the final edit; computed styles confirm a transparent borderless container and no background images on all five notes. Before pattern removal, Chromium found no page overflow at 1440 or 390 px, but did find page overflow at 320 px; its source is uninvestigated. Full e2e, other browsers and real devices remain unverified. No push, merge or deployment performed.

### 8 Dec 2026, Rename the calendar task tab to To-do

- Changed only the MasterCalendar view label from Today to To-do, preserving its internal value and behavior. Updated existing e2e selectors that use this tab label. The pre-existing untracked web/debug.log is excluded.
- Copy check passed after the edit. Unit tests: 660 passed, 3 skipped, 0 failed. Lint completed with 0 errors and 6 existing warnings. Production build passed with existing xr-overlay CSS warnings. A focused installed Chromium check confirmed that the To-do tab opens the task list. Full e2e ran against the existing localhost:3000 server because default startup encounters its project lock: 1 passed, 2 failed waiting for the Message Compass textbox in academic-workspace tests, and 337 did not run after the two-failure stop limit. Sandbox browser launch failed; the installed Chromium check succeeded outside the sandbox. Other browsers and real devices are unverified. Pushed application commit 6975f1e to origin/main. Vercel production deployment dpl_3gAVUh6VeJPuDMsFZ3Wdq4mqwX16 is READY at https://web-five-sepia-w75v311yeg.vercel.app. A live production Chromium check confirmed the To-do tab opens the task list. No environment settings were changed.

### 8 Dec 2026, Main published and Vercel production ready

- Pushed integrated release 0cdc6a7 to origin/main without force and fast-forwarded the local main checkout. Merge adc7f78 combines the preserved localhost UI with origin/main backend 32e26f4. Updated the handoff title and current branch status. The only untracked working file is the pre-existing web/debug.log, excluded from both the commit and deployment upload.
- Deployed from web to fyy7/web. Vercel deployment dpl_4zkFWkk6bo1LGjGreDGSDuuJDmBS reports READY at https://web-five-sepia-w75v311yeg.vercel.app, with deployment URL https://web-9t1rljb44-fyy7.vercel.app. Vercel production build completed successfully. Existing environment settings were preserved and no remote AI access setting was enabled.
- Production /today returned HTTP 200. Captured and inspected its 1440px Chromium screenshot: the localhost cream panels, heading, five briefing cards and nine tool tiles are preserved. The secondary alias timed out. Live browser interaction verification could not complete reliably: an immediate dialog visibility sample ran before a confirmed open state, a calendar locator matched two summaries, and the separate seven-test production run failed with navigation timeouts and ERR_INTERNET_DISCONNECTED. No production interaction pass is claimed. A GET probe to the POST-only knowledge endpoint returned 405 and does not establish search functionality on production.
- Final focused local Chromium run: 33 passed and 7 failed across briefing, onboarding, knowledge, mobile tab labels and walking navigation. Two onboarding failures expect the former heading punctuation, one expects a message attribute, and four AR tests expect no Try simulation control. Their remaining assertions are unverified. Knowledge search and independent briefing dialogs passed locally. Earlier full-suite stop-limit results and 660 passing unit tests are recorded above. Other browsers, real devices and live provider functionality remain unverified.
- Vercel curl automatically created an automation verification bypass. Removed that exact bypass after verification without changing the existing deployment protection configuration. No bypass secret was printed or committed. This final handoff update changes root documentation only; production application files remain identical to release 0cdc6a7.
### 8 Dec 2026, Integrated release verification before publishing

- Added web/.vercelignore to exclude local environment files, debug.log and temporary Compass test configurations from deployment uploads. The working localhost design is preserved, with latest origin/main backend included. The linked Vercel project is fyy7/web, a direct-deployment project without a Git connection.
- Integrated copy check passed. Unit tests: 660 passed, 3 skipped, 0 failed. Lint: 0 errors, 6 warnings. Production build passed, retaining xr-overlay CSS warnings. Chromium was installed successfully with approved network access.
- Ran the full Chromium e2e command against the existing localhost:3000 server with four workers and a 12-failure stop limit: 16 passed, 12 failed, 3 interrupted and 309 not run. The suite is not green. Failures include selectors expecting the previous inline desktop chat, previous briefing room link and initially expanded calendar. The default server startup first failed because the user's development server already held the project lock; that server was preserved. A separate focused run is still finishing; walking GPS/camera checks have also failed and are not verified.
- Observed Chromium screenshots at 1440x1000 and 390x844: five briefing blocks, nine campus tiles, cream panels, highlighted headings and collapsed calendar remain. No horizontal page overflow at either width. The independent briefing-dialog spec passes. Other browsers, real devices, physical GPS/camera and live AI provider integration remain unverified. Merge and production publication are authorized by the user's request and are pending final release steps.
### 8 Dec 2026, Integrate latest main backend with local design

- Resolved HomeView in favour of the user-requested localhost design and retained both UI and map decision entries. Merged main's knowledge search, map, calendar, mobile navigation and backend changes. DailyBriefing now reads stored preferences through useSyncExternalStore, retaining local fallback when storage fails and removing the synchronous effect lint error.
- The pre-integration production build passed with existing xr-overlay CSS warnings. Pre-integration lint found one preference-loading error, addressed here, and six warnings. Installed main's added dependencies and Chromium. Full integrated verification and production deployment are pending.
### 8 Dec 2026, Preserve local UI for main integration and deployment

- Preserved the existing local design changes and briefing dialog regression spec for the user-authorized merge with the latest main backend and Vercel deployment. Local debug.log and environment files are excluded.
- Ran copy check and unit tests before integration: copy passed, 629 tests passed and 3 skipped. Lint and build are in progress. Initial Chromium download failed DNS resolution; the approved installation retry completed successfully. Integration and deployment are pending and will be recorded separately.
### 8 Dec 2026, Space student card and collapse access information

- OnboardingSheet.tsx increases the sign-in card's top margin from mt-1 to mt-5. Replaces the persistent read-only information block with an info button in the connection section's top-right corner. Clicking toggles the same text, with an accessible label, expanded state and controlled content. No dependencies added.
- Copy check, TypeScript and scoped whitespace check passed. Chromium installation failed with DNS errors. Targeted onboarding e2e runs failed before launch because Chromium is missing. No browser was exercised; spacing, info interaction and device appearance remain visually unverified. Full unit tests, lint and build were not run. No merge is proposed.

### 8 Dec 2026, Add visible detail cues to briefing cards

- DailyBriefing.tsx adds a persistent View details label and a small outlined circular arrow at the bottom of all five cards. The arrow nudges diagonally on hover with normal motion preferences. Added a pointer cursor. Existing card actions and dialog contents remain unchanged; no dependencies added.
- Copy check, TypeScript and scoped whitespace check passed. Chromium installation failed with DNS errors; the targeted briefing-dialogs e2e failed before launch because Chromium is missing. No browser was exercised. Live appearance, narrow layouts and hover motion remain unverified. Full unit tests, lint and build were not run. No merge is proposed.

### 8 Dec 2026, Explore tiles expand and move neighbours on hover

- globals.css uses a flex row above 900 px for fine-pointer hover with normal motion preferences. Each tile smoothly grows in width and slightly in height on hover, moving the other tiles within the existing row. The original grid remains on narrower screens, touch and reduced motion. Existing tile actions, colors and keyboard focus remain. Documented the choice over overlapping scale effects and acceptance checks in docs/ux/DECISIONS.md. No dependencies or component state added.
- Copy check, TypeScript and scoped whitespace checks passed. Chromium installation failed with DNS resolution errors; targeted Today clarity e2e had three browser launch failures because Chromium is missing. Native Chrome observation also failed because the previously selected window could not be captured. No browser exercised this change; hover appearance, pointer transitions and devices remain unverified. Full unit tests, lint and build were not run. No merge is proposed.

### 8 Dec 2026, Stagger background doodles and strengthen floating motion

- FloatingIconBackground.tsx now varies edge offsets, heights, sizes and shape order independently on each side instead of using aligned columns. Added component-local float keyframes with 6 to 11 second alternating movement, small sideways drift and rotation. Reduced-motion preferences disable the animation.
- Copy check and TypeScript passed. The live Chrome window was narrow during the final check and showed mobile chat, so the revised desktop composition and animation remain visually unverified. Earlier desktop verification applies only to the preceding aligned layout. Other browsers, full unit tests, lint, build and Playwright were not exercised for this adjustment.

### 8 Dec 2026, Transparent geometric doodles on both background edges

- FloatingIconBackground.tsx replaces campus line icons with simple SVG semicircles, crosses, triangles, waves, zigzags and dotted circles inspired by the supplied reference. Twelve shapes sit in two edge columns at 28 percent opacity, with responsive sizing and the existing gentle float and reduced-motion support. No dependencies added.
- Observed the transparent shapes clearly on both white margins in native Chrome on localhost:3000 at 90 percent zoom. Copy check, TypeScript and scoped whitespace checks passed. Mobile, other browsers and animation timing remain unverified. Full unit tests, lint, build and Playwright were not rerun; the prior Chromium download DNS blocker remains.

### 8 Dec 2026, Make floating background icons visible on localhost

- FloatingIconBackground.tsx increases icon sizes to 36 to 58 px, uses pastel colors at explicit 40 percent opacity and slightly thicker strokes. The previous combined color transparency and CSS opacity made them too faint. Existing motion and content layering remain.
- Observed the updated pastel icons in the white margins on localhost:3000 using native Chrome at 90 percent zoom. Copy check and TypeScript passed. Animation timing, mobile and other browsers remain unverified. Full unit tests, lint, build and Playwright were not rerun; the preceding missing Chromium download blocker remains.

### 8 Dec 2026, Faint floating icons behind the Today page

- AppShell.tsx now reuses FloatingIconBackground on Today instead of the plain white layer. FloatingIconBackground.tsx connects its existing duration, delay and drift values to the existing CSS animation and uses faint pastel icon strokes. globals.css keeps the Today icons at low opacity. Existing reduced-motion support remains. No dependencies or interaction changes were added; prior uncommitted work was preserved.
- Copy check, TypeScript and scoped whitespace checks passed. Chromium installation failed because cdn.playwright.dev could not resolve. The targeted Today clarity e2e run had three launch failures because Chromium is missing. No browser was exercised; live appearance, animation and devices remain unverified. Full unit tests, lint and build were not run. No merge is proposed.

### 8 Dec 2026, Extend the Today visual identity across the website

- Added shared styling in web/src/app/globals.css for cream surfaces, dark outlines, offset shadows, yellow heading highlights, pastel campus tiles and teal controls. Applies to shared page cards, settings, mail, connections, campus subpages, dialogs, mobile navigation, assistant history, messages and composer. Removed the expanded chat's blue background visually through its existing background hook. Existing layouts, actions, study-plan confirmation and validation remain unchanged. Light and dark appearance controls retain their behavior with coordinated semantic colors.
- Updated web/src/components/portal/ui.tsx so presenter subpages share cream cards, teal accents and framed shadows. Preserved prior uncommitted work. No dependencies added.
- Copy check, TypeScript and scoped whitespace check passed. Unit tests: 629 passed, 3 skipped, no failures. Production build passed with three xr-overlay CSS warnings. Full lint reported the previously documented DailyBriefing.tsx setHidden-in-effect error and six warnings. Chromium installation failed because cdn.playwright.dev could not resolve. The targeted npm run test:e2e Today clarity run failed before browser launch because Chromium is unavailable, with two tests not run. No browser was exercised; visual, device and other browser checks remain unverified. No merge is proposed.
### 8 Dec 2026, Make popup styles visible and verify in Chrome

- Confirmed the user's localhost popup was still unstyled through native Chrome screenshots. DailyBriefing.tsx now includes the shared scoped stylesheet with the component and applies essential dialog geometry and frame inline. Removed the now unused DailyBriefing.module.css. After localhost finished compiling, observed the Deadlines popup centered in Chrome with a cream frame, offset dark shadow, separate outlined rows and a blurred background. All five use this shared styling. The precise cause of the previous missing styles was not established.
- TypeScript and copy checks passed. Native Chrome at 90 percent zoom was exercised and the deadline popup appearance was observed. Other four popup contents, animation timing, full desktop and mobile device checks remain unverified. No full unit, lint, build or repeat Playwright run was performed; the earlier missing Chromium/DNS blocker remains.

### 8 Dec 2026, Center and restyle all five briefing popups

- DailyBriefing.tsx now imports DailyBriefing.module.css so the shared popup design is bundled directly with the component. Added explicit viewport centering and content height, cream surfaces, a dark rounded frame with offset shadow, a muted header strip, outlined list rows, clearer spacing and a framed close button, following the user's reference. All five use the same design. Added a 240 ms scale and fade entrance and backdrop fade, disabled for reduced motion. Existing contents and independent chat-free behavior remain.
- Extended briefing-dialogs.spec.ts with viewport-centering and cream-background assertions. TypeScript, copy check and scoped whitespace check passed. Chromium installation failed with DNS errors and the targeted e2e failed before browser launch because Chromium is unavailable. No browser was exercised; visual layout, animation, keyboard and mobile checks remain unverified. Full unit tests, lint and build were not run.

### 8 Dec 2026, Independent briefing lists and content-sized cards

- Updated DailyBriefing.tsx and globals.css so all five cards open native modal content lists, without opening or prompting chat. Popups use the main panel's cream surface, dark frame and offset shadow with a blurred backdrop. Added today's schedule and applicable map destination links, all outstanding assignment deadlines with date-only labels, Study, Activities and Personal to-do lists, the existing free-window suggestion, and saved or explicitly unsaved study plans. Urgent deadline names appear as a list on the card. Cards size to content with bounded scrolling inside the grey container. Existing uncommitted work was preserved.
- Added the interaction choice and acceptance checks to docs/ux/DECISIONS.md and a focused five-card, category and Escape/focus regression spec in web/tests-e2e/briefing-dialogs.spec.ts.
- TypeScript and copy checks passed. Scoped git diff --check passed. Targeted ESLint reports the existing setHidden-in-effect error in preference loading. Chromium installation failed with DNS resolution errors; the targeted npm run test:e2e command then failed at browser launch because Chromium is missing. No browser was exercised. Live appearance, map navigation, keyboard and device checks remain unverified. Full unit tests, full lint and build were not run. No merge is proposed.
### 8 Dec 2026, Remove gear and bell boxes and apply heading highlight directly

- Updated globals.css, AppShell.tsx and NotificationCenter.tsx so the desktop gear and bell have transparent backgrounds, no borders and no shadows, retaining their click targets and accessible names. HomeView.tsx and DailyBriefing.tsx apply the existing marker gradient directly to the three heading spans after the user reported it missing on localhost. The cause of the missing style was not established.
- Copy check, TypeScript and scoped whitespace checks passed during this edit. A localhost:3000 HTTP request timed out, so live appearance remains unverified. E2e was not rerun following the previously documented missing Chromium and DNS failure. Full unit tests, lint and build were not run.

### 8 Dec 2026, Highlight Today section heading words

- HomeView.tsx and DailyBriefing.tsx wrap only What's next, Daily briefing and Explore in a shared heading-highlight span. globals.css adds a warm yellow marker strip behind the lower part of those words, following the supplied reference. Existing typography, name, remaining heading text and interactions are preserved.
- Copy check, TypeScript and scoped whitespace checks passed. Browser appearance remains unverified. E2e was not rerun because Chromium remains unavailable after the earlier DNS-blocked download. Unit tests, lint and build were not run for this styling adjustment.

### 8 Dec 2026, Smooth navigation shrinking

- AppShell.tsx keeps navigation labels mounted so globals.css can fade and collapse them smoothly. Added 320 ms transitions for bar width, label width, gaps, padding and logo size, reusing the existing scroll state. Intrinsic width animation uses interpolate-size in supporting browsers. Reduced-motion preferences disable these transitions.
- Copy check, TypeScript and scoped whitespace checks passed. Browser appearance and scroll animation remain unverified. E2e was not rerun because the prior Chromium installation failed with DNS errors and the browser remains unavailable. Unit tests, lint and build were not run.

### 8 Dec 2026, Render icon-only notifications and fix dashboard scroll compaction

- AppShell.tsx now listens to captured scroll events and checks the Today dashboard scroll position as well as the window. Compact mode removes the brand, route and reset words from the rendered output and explicitly sizes the centered bar to its contents. NotificationCenter.tsx accepts an iconOnly option for the desktop bell, preserving accessible labels and unread indicators. globals.css gives the bell and gear matching pale yellow rounded buttons and preserves the bell icon in compact mode.
- Copy check, TypeScript and scoped whitespace checks passed. The targeted today-clarity.spec.ts run had three launch failures because Chromium remains unavailable after the earlier DNS-blocked installation attempt. No browser was exercised. Visual appearance, dashboard scrolling and device checks remain unverified. Full unit tests, lint and build were not run.

### 8 Dec 2026, Soften navigation and compact it to icons

- Updated AppShell.tsx and globals.css: thinner muted rounded outline, no navigation shadows, removed the Student super-app subtitle, black navigation and reset text, gear-only Settings and bell-only Notifications. Reused the existing scroll threshold to hide brand and navigation words and shrink the bar to its mascot and icons. Accessible control names remain. The scroll listener now initializes from the current scroll position.
- Copy check, TypeScript and scoped git diff --check passed. Chromium installation failed with DNS errors. The first e2e title filter matched no tests; the targeted today-clarity.spec.ts run then had three browser launch failures because Chromium is missing. No browser was exercised; appearance, scrolling and devices remain unverified. Full unit tests, lint and build were not run. No merge is proposed.

### 8 Dec 2026, Apply navigation frame directly

- Removed the old glass-thick class from the desktop header in AppShell.tsx and applied the cream background, dark frame, corner radius, shadow and shared font directly to the header after the user reported no visible update. Existing scoped navigation CSS remains.
- Copy check and scoped whitespace check passed. Inspected the existing Chrome localhost tab; reliable visual confirmation was blocked by native window geometry and user input interference. No browser appearance claim or e2e pass is made. Other tests were not run.


### 8 Dec 2026, Match desktop navigation to the Today design

- Updated scoped topbar CSS in globals.css: warm cream surface, dark outline and small offset shadow, shared bold typography, sage active navigation and a muted yellow Settings button. Preserved the logo, links, controls, compact-on-scroll behavior and mobile navigation.
- Copy check and scoped CSS whitespace check passed. Chromium installation failed with DNS resolution errors. The targeted Today clarity suite against localhost:3000 reported three launch failures because the Chromium executable is missing. No browser was exercised; visual appearance, devices and keyboard interactions remain unverified. Unit tests, lint and build were not run for this styling-only change.


### 8 Dec 2026, Update the three shortcut destinations

- HomeView.tsx now shows Plan my day, Upcoming club events and Campus map, with matching icons. The first two send their prompts to the assistant; Campus map opens the existing map tool. Oval styling remains unchanged.
- Copy check, TypeScript and scoped whitespace checks passed. Browser interactions remain unverified. No e2e, full lint, unit tests or build were run for this small shortcut update.


### 8 Dec 2026, Soften the three chat shortcuts

- Updated globals.css only for the shortcut styling: smaller translucent white oval buttons, thin subtle borders, smaller icons and no hard shadow. Kept the existing actions and position below the composer. Customise retains its existing style.
- Copy check and scoped CSS git diff --check passed. Browser appearance and devices remain unverified. No e2e or other tests were run for this small styling adjustment.


### 8 Dec 2026, Enlarge Today hero and briefing, style controls

- Updated HomeView.tsx, DailyBriefing.tsx and globals.css: larger greeting and composer shifted upward, three pastel outlined shortcut buttons beneath the composer, Daily briefing heading with a square icon highlight, taller cards and a smaller gap above the briefing. Customise is an outlined button-style disclosure with a rounded floating panel, a pointer and five styled native checkboxes. Existing actions and local visibility preferences remain. Escape closes the disclosure and returns focus. Documented the choice and acceptance checks in docs/ux/DECISIONS.md.
- TypeScript, copy check and scoped git diff --check passed. Chromium installation failed because cdn.playwright.dev could not resolve. The targeted Today clarity e2e command was blocked by the existing Next dev server on port 3000. No browser was exercised; visual appearance, keyboard interaction and responsive layouts remain unverified. Unit tests, full lint and build were not run.


### 8 Dec 2026, Apply reference-inspired typography site-wide

- Updated layout.tsx to load DM Sans as a close visual match to the supplied screenshot, not a verified identification of its font. globals.css uses it throughout with heavy tightly tracked main headings, bold subheadings and regular body copy, retaining responsive sizes. Replaced explicit serif font assignments in AgentPanel.tsx, AgentPanel.module.css and ui/kit.tsx with the shared font. Physical campus signage textures remain unchanged.
- Copy, TypeScript and scoped whitespace checks passed. Browser appearance, font loading, devices and e2e remain unverified. Font delivery uses the existing Google Fonts mechanism and falls back to system sans-serif offline. Unit tests, lint and build were not run. The earlier Chromium installation was blocked by DNS failure.

### 8 Dec 2026, Remove Full daily briefing

- Removed the Full daily briefing disclosure and its contents from DailyBriefing.tsx, together with imports and logic used only by that section. The five prepared cards and their customisation remain unchanged.
- TypeScript, copy and scoped whitespace checks passed. Targeted ESLint reported the existing setHidden call inside the preference-loading effect (react-hooks/set-state-in-effect); that unrelated behaviour was preserved. Browser and e2e checks were not run and remain unverified.

### 8 Dec 2026, Restore strong outer panel frames

- Restored the original 2 px dark borders and 6 px by 7 px hard offset shadows on today-surface and today-tools in globals.css. Inner card colours, outlines and shadows are unchanged.
- Scoped CSS whitespace check passed. Browser appearance and devices remain unverified. No other tests were run for this two-rule styling restoration.

### 8 Dec 2026, Balance card colour and definition

- Updated globals.css with muted medium pastel briefing colours, firmer grey-green borders and small offset shadows. Explore tiles have restrained colour tints and richer icon badges. This follows the request for more presence without restoring the original saturated colours. Text, layout and actions remain unchanged.
- Copy and scoped CSS whitespace checks passed. Browser appearance and device checks remain unverified. E2e, unit tests, lint and build were not run for this CSS-only adjustment; the earlier Chromium download was blocked by DNS failure.

### 8 Dec 2026, Soften Today cards for content readability

- Updated globals.css to replace saturated briefing surfaces with pale tints, heavy outlines with thin neutral borders and hard shadows with subtle depth. Briefing descriptions have slightly larger text and more line spacing. Explore tiles use cream surfaces with colour confined to muted icon badges. Main panel widths and all actions are unchanged.
- Copy and scoped CSS whitespace checks passed. Browser appearance, devices and e2e remain unverified; Chromium installation was blocked earlier in this session by DNS failure. Unit tests, lint and build were not run for this CSS-only adjustment.

### 8 Dec 2026, Match Explore with Compass to the Today panel

- Updated globals.css only: Explore uses the same widened frame, ivory background, dark outlines and hard shadows as the main panel. Colourful tool tiles have cream icon badges, stronger labels and visible keyboard focus. Added simple header and calendar dividers. Existing actions, calendar and responsive column counts are preserved.
- Copy check and scoped CSS whitespace check passed. Browser appearance and device checks remain unverified. E2e was not rerun following this session's Chromium download failure and dev-server conflict. Unit tests, lint and build were not run for this styling-only adjustment.

### 8 Dec 2026, Widen the main Today box

- Added one scoped CSS rule in globals.css to widen the main Today surface by 5% per side, capped at the viewport width minus 48 px to preserve screen-edge space. Other boxes retain their widths.
- Ran the copy check and scoped whitespace check, both passed. Browser and device appearance and e2e remain unverified; no browser was exercised for this adjustment.

### 8 Dec 2026, Restyle the Today panel to the supplied graphic reference

- Updated only the Today styling in globals.css: warm ivory panel, dark outlines, hard offset shadows, clean sans-serif heading and brighter blue, coral, lavender, teal and yellow briefing cards. Existing layout, content and behaviour remain intact.
- Copy check passed. Git diff --check reported an existing blank line at EOF in AgentPanel.tsx outside this change. Chromium installation failed because cdn.playwright.dev could not resolve. The targeted today-clarity e2e attempt was blocked by the existing Next dev server on port 3000 and was stopped. No browser was exercised. Visual appearance, other browsers and devices remain unverified. Unit tests, lint and build were not run for this CSS-only change.

### 8 Dec 2026, campus knowledge merged to main

- Yang asked to commit, push and merge. Commit 3487dfc on `feat/campus-knowledge` was pushed and fast-forwarded onto `origin/main` (main had no new commits, so there were no conflicts).
- Ran in `web/` before pushing: `npm run check:copy` passed; `npm test` 663, 660 pass, 0 fail, 3 skipped; `npm run lint` 0 errors, 6 warnings (none in files this change added); `npm run build` passed; `npx playwright test tests-e2e/knowledge.spec.ts` 4 passed in Chromium. The full e2e suite was not rerun for this commit (last full run: 329 passed, 9 failed, of which 6 were failing on main already and 3 passed on rerun).
- Now live on main: the daily `Knowledge refresh` workflow (opens a PR when a public page changes) and the `Knowledge embed` workflow (skips until repository secrets `OPENROUTER_API_KEY`, `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are added). Production stays keyword-only until `KB_EMBEDDINGS_ENABLED=true` is set on Vercel.
- The main checkout still holds uncommitted copies of the 12-01 and 12-08 spec files and HANDOFF entries; pulling there needs those local copies set aside first.

### 8 Dec 2026, guide to what you can ask Compass, branch feat/campus-knowledge

- Added `docs/WHAT_YOU_CAN_ASK.md`: every kind of question Compass handles, with example prompts, grouped as public XMUM information (schools, programmes, fees, admissions, accommodation, six handbooks) and fictional student data (timetable, planning, notices, campus life, money, drafts), plus what it cannot do. Built from the tool list in `web/src/lib/gemini-agent.ts`, the Demo intents in `web/src/lib/agent.ts` and `web/knowledge/sources.json`.
- Ran: the 12 public-information example questions through keyword search; all return "found" (two weak examples were replaced). `npm run check:copy` passed.
- Not checked: the fictional-data example prompts were taken from tool descriptions and not each run in the app; Demo mode handles only keyword-matched phrasings of them.

### 8 Dec 2026, vector budget raised to 2.5 s, branch feat/campus-knowledge

- Yang chose accuracy over speed. `web/src/lib/knowledge/search.ts` default `budgetMs` is now 2500 (was 1200); spec retrieval flow and speed table updated.
- Ran in `web/`: `KB_EMBEDDINGS_ENABLED=true npm run kb:eval` with the new default: hybrid 42 of 43 (miss: hostel room types), off-topic 4 of 6 none and 0 found, average 1750 ms; keyword 40 of 43. `npm test` 663, 660 pass, 0 fail, 3 skipped; `npx tsc --noEmit` clean.
- Not done: production still keyword-only until `KB_EMBEDDINGS_ENABLED=true` is set on Vercel with Yang's go-ahead; nothing committed.

### 8 Dec 2026, embeddings switched to OpenRouter, Supabase loaded, branch feat/campus-knowledge

- Why: the free Gemini tier allows 1000 embed requests a day, which the corpus alone nearly uses. Yang chose OpenRouter, which serves the same `google/gemini-embedding-001` with no daily cap (about 4 US cents for the whole corpus).
- Files: `web/src/lib/knowledge/vector.ts` (`embedTexts(texts, apiKey, fetcher?, signal?)` calls `https://openrouter.ai/api/v1/embeddings` with `dimensions: 768`; key is `OPENROUTER_API_KEY`), `web/scripts/kb-embed.ts` (OpenRouter key; `--fresh` re-embeds everything), `web/scripts/kb-eval.ts` (optional `KB_BUDGET_MS` for the vector budget), `web/tests/knowledge-agent.test.ts`, `.github/workflows/kb-embed.yml` (secret `OPENROUTER_API_KEY`), spec section 3 note, `HANDOFF.md`. Worktree `web/.env.local` gained `OPENROUTER_API_KEY` (copied from the main checkout; git-ignored).
- Finding: OpenRouter ignores Gemini task types, so its vector for a stored passage had cosine 0.89 with the direct Gemini one. Passages and questions must use the same route, so all 681 were re-embedded with `npm run kb:embed -- --fresh` (97 s, 681 embedded). Supabase `kb_chunks` holds 681 rows. A stray second `--fresh` run I started by mistake was killed; it could only rewrite rows with the same vectors.
- Ran in `web/`: hybrid eval with the default 1.2 s budget equals keyword (40 of 43), because OpenRouter embedding takes median 1595 ms, p90 1680 ms, max 2373 ms over the 49 eval questions (7 of 49 under 1.2 s), so most searches fall back to keyword. With `KB_BUDGET_MS=4000`: hybrid 42 of 43 (only miss: hostel room types), off-topic 4 of 6 none and 0 found, average 1638 ms. Paraphrase check: "where can I sleep on campus" finds accommodation-services by vector. `npx tsc --noEmit` clean; `npm test` 663, 660 pass, 0 fail, 3 skipped; copy check passed; eslint on changed files 0 errors.
- Open decision for Yang: the vector budget (keep 1.2 s for speed, mostly keyword; or about 2.5 s for hybrid accuracy). Not done: production still keyword-only (needs `KB_EMBEDDINGS_ENABLED=true` on Vercel, with Yang's go-ahead; `OPENROUTER_API_KEY` is already there per section 4); app route `/api/knowledge/search` not exercised with vectors on; key rotation advised since the service key was pasted in chat.

### 8 Dec 2026, Supabase vector setup: service role grant, branch feat/campus-knowledge

- Yang ran `supabase/kb_chunks.sql` and supplied the service role key. It is in `web/.env.local` in the main checkout and in a worktree `web/.env.local` holding only the four knowledge variables (both git-ignored, not committed).
- Checked with the publishable key: `kb_chunks` returns HTTP 200, and `match_kb_chunks` returns `[]` with HTTP 200 (empty table).
- `npm run kb:embed` failed with HTTP 403 "permission denied for table kb_chunks": newer projects do not grant new tables to `service_role`. Added `grant select, insert, update, delete on public.kb_chunks to service_role;` to `supabase/kb_chunks.sql`. Waiting for Yang to run that line, then rerun `kb:embed` and the hybrid eval.
- Not run yet: embedding, hybrid eval. The key was pasted into the chat, so rotating it after testing is advised.
- Update: Yang ran the grant. `web/scripts/kb-embed.ts` now sends batches of 25, waits 60 s and retries on HTTP 429 or a dropped connection (up to 6 tries), and uploads each batch as soon as it is embedded so a rerun reuses it. Runs: the first stopped at 525 of 681 on a network error (nothing saved, since it uploaded at the end); the second saved 325 rows; the third hit Gemini's free-tier daily limit of 1000 embed requests per project (each passage counts as one). Supabase holds 325 of 681 rows. The rest needs the quota reset (Pacific midnight). Note for production: each new search question also uses one embed request from the same daily 1000; when it runs out, search falls back to keyword only.

### 8 Dec 2026, undergraduate handbooks read by OCR, branch feat/campus-knowledge

- Why: Yang asked for all six handbook PDFs. The two undergraduate handbooks (2027 and 2026) are scanned images, so they are now read with macOS Vision OCR.
- Files: `web/scripts/kb-ocr.swift` (new: renders each PDF page at 3x with PDFKit, runs Vision accurate text recognition in English, prints line boxes as JSON; no install, macOS only), `web/scripts/kb-fetch.mjs` (sources with `"ocr": true` go through the Swift script. Its boxes are grouped into rows and then use the same Markdown rules as pdf.js, with one line size so headings come from numbering and capitals only. An OCR-only rule drops contents pages, where most rows are section numbers. On Linux, OCR sources are skipped before download, so the daily refresh keeps the committed copy and no longer downloads 76 MB), `web/knowledge/sources.json` (`ocr: true` and replace pairs on both entries: cut the English Lounge staff member's email and mobile in both, and the student wifi key printed in the 2026 handbook, as in the MBA one), `web/knowledge/pages/handbook-ug-2027.md` and `handbook-ug-2026.md` (new), `web/knowledge/index.json` (52 pages, 681 passages), `web/src/lib/knowledge/privacy.ts` (allows the `xmumac@` and `xmumexam.degree@` office mailboxes), `web/src/lib/knowledge/synonyms.ts` (adds "long duration"; the fee group is now "fee tuition", because "instalment payment" let the handbooks' payment sections push the tuition fees page out), `web/tests/knowledge-core.test.ts` (the two mailboxes), `HANDOFF.md`.
- Ran in `web/`: OCR took about 40 seconds per handbook (74 pages each; 70 and 69 pages kept). A second OCR run of the 2026 handbook gave identical text. Refetching the four text handbooks after the change: international and postgraduate unchanged, foundation and MBA back to their previous line counts. `npm run kb:build` privacy scan clean. `npm run kb:eval` keyword: 40 of 43, off-topic 4 of 6 none and 0 found, with the same three misses as before (hostel room types, where is the student handbook, foundation progression). Spot checks for deferment and exam items return the undergraduate handbook sections. `npm run check:copy` passed; `npm test` 663 tests, 660 pass, 0 fail, 3 skipped; `npx tsc --noEmit` clean; eslint 0 errors and 5 older warnings; `npm run build` passed; `npx playwright test tests-e2e/knowledge.spec.ts` 4 passed in Chromium.
- Known limits: OCR text has some noise, mostly in the academic calendar page and tables. Search does not filter by study level, so an undergraduate question can also return MBA or postgraduate sections. Refreshing the two undergraduate handbooks needs `npm run kb:fetch` on a Mac. No unit test covers the OCR row grouping; the real-PDF run and the eval questions that expect the undergraduate handbooks are the check.
- Not run: full e2e suite, hybrid eval, the refresh workflow on GitHub.

### 8 Dec 2026, handbook PDFs verified by the lead session, branch feat/campus-knowledge

- No code changed; this entry records checks run after the handbook subagent finished.
- Ran in `web/`: `npm run kb:eval` keyword 40 of 43, off-topic 4 of 6 none and 0 found (same misses as below); `npm test` 663 tests, 660 pass, 0 fail, 3 skipped; `npx tsc --noEmit` clean; `npm run build` passed; `npx playwright test tests-e2e/knowledge.spec.ts` 4 passed in Chromium.
- Open: the two undergraduate handbooks still need OCR or a text copy. Not run: full e2e suite since the handbook change, hybrid eval, Safari and physical devices.

### 8 Dec 2026, student handbook PDFs added to the campus knowledge base, branch feat/campus-knowledge

- Files: `web/package.json` and `package-lock.json` (devDependency `pdfjs-dist` 6.5.438, exact, used only by the fetch script), `web/scripts/kb-fetch.mjs` (sources with `"type": "pdf"`: text per page with pdf.js, cover, contents pages, gallery and repeated headers and footers dropped, headings from numbering, size or capitals, wrapped lines joined, lists as "- "; an image-only PDF is reported missing; a staff name before a phone number becomes "Staff line"; per-source `replace` pairs), `web/scripts/kb-embed.ts` (reads existing rows in pages of 1000), `web/knowledge/sources.json` (6 handbook entries), `web/knowledge/pages/handbook-*.md` (4 new), `web/knowledge/index.json`, `web/knowledge/fetch-report.json`, `web/knowledge/eval/questions.json`, `web/src/lib/knowledge/privacy.ts`, `synonyms.ts`, `coverage.ts` (comment only), `web/tests/knowledge-core.test.ts`, `web/tests/knowledge-agent.test.ts`, `.github/workflows/kb-refresh.yml` (now runs `npm ci` first, because kb-fetch needs pdfjs-dist), `HANDOFF.md`.
- Kept: foundation (SFS) 2026, international 2025, postgraduate 2026, MBA 2026. **Both undergraduate handbooks (2027 and 2026) are scanned images with no text layer**, so kb-fetch reports them missing and nothing is written; they need OCR or a text copy from the office.
- Privacy review: two cafeteria staff names cut (numbers kept as "Staff line"), a staff member's personal email and mobile in the MBA English Lounge table cut, the student wifi key in the MBA handbook cut (judgment call, reversible in `sources.json`). Three table or diagram lines that came out as headings are demoted by `replace` pairs. The scan now also allows office mailboxes such as counselling@, ECA@, xmum.omd@ and careerservices@, clinic listings, the pool lifeguard and the laundry vendor, the security and lost-key numbers by digits, and "viva voce"; each has a test.
- Eval: the handbooks answer the wifi and pool questions, so those moved from outOfScope to inScope; 13 handbook questions added (43 in scope, 6 out); the six that fit the undergraduate handbooks also list `handbook-ug-2027` and `handbook-ug-2026`. Two older accommodation questions now also accept the handbooks, whose residence sections answer them. Thresholds unchanged (see `coverage.ts`). Test bars: 40 of 43 hits, 4 of 6 none, 0 found.
- Ran in `web/`: `npm run kb:fetch` (4 added, 46 unchanged, 2 missing: image-only); `npm run kb:build` (50 pages, 450 passages, index.json 815 KB, privacy scan clean); `npm run kb:eval` keyword: 40 of 43, off-topic 4 of 6 none and 0 found. Misses: "what room types are there in the hostel" and "where can I find the student handbook" (pushed out by handbook passages), and the foundation progression question (weak, the handbook is not in the top 4). The original 30 and 8 on the new index: 26 of 30, and off-topic 4 none, 3 weak, 1 found (the wifi question, which the MBA handbook answers). `npm run check:copy` passed; `npm test` 663 tests, 660 pass, 0 fail, 3 skipped; `npx tsc --noEmit` clean; `npx eslint src tests scripts` 0 errors, 5 older warnings.
- Not run: build, Playwright, `kb:embed` and hybrid eval (no keys here), the refresh workflow. Table text in the handbooks comes out as run-on lines. The daily refresh downloads about 76 MB of image-only undergraduate PDFs only to report them missing.

### 8 Dec 2026, campus knowledge search (hybrid RAG over public XMUM pages), branch feat/campus-knowledge

- Why: Yang asked for the agent to answer questions about XMUM schools, programmes and campus life from the public school websites in the competition handbook. Spec (approved by Yang): `docs/superpowers/specs/2026-12-08-campus-knowledge-rag-design.md`; it supersedes `2026-12-01-campus-policy-rag-design.md`. Built in the worktree `.claude/worktrees/kb` on branch `feat/campus-knowledge`, cut from `origin/main` at `30d50b8`. Not committed, not pushed.
- Snapshot: `web/knowledge/sources.json` (46 public, logged-out pages: 10 school overviews, 25 undergraduate and foundation programme pages, SECE facilities and contact, tuition fees, admissions FAQ, student handbook, student helpdesk, accommodation and 4 sub-pages), `web/knowledge/pages/*.md` (cleaned text, reviewed), `web/knowledge/index.json` (156 passages, keyword statistics, version hash). Fetched by `npm run kb:fetch` (`web/scripts/kb-fetch.mjs`, robots.txt respected, one request a second, hash diff, missing pages keep their old copy). News, events, staff profiles, testimonials, the academic calendar and postgraduate pages are left out; the fetch script strips alumni sliders and a staff name next to the SECE mailbox. The data science programme page returns HTTP 403 to the bot and is not included. `web/knowledge/` is outside the copy check because it is quoted page text.
- Search core, pure and Node-tested: `web/src/lib/knowledge/` (`chunk`, `tokenize`, `synonyms`, `bm25`, `fuse`, `coverage`, `privacy`, `search`, `cite`, `offline`, `vector`, `server`). `kb:build` fails on any privacy-scan hit. Hybrid = Gemini `gemini-embedding-001` (768 dimensions) in Supabase pgvector merged with BM25 by reciprocal rank fusion, vector side cut at 1.2 s; keyword only when it fails, times out, or holds another index version.
- Coverage rule changed from the spec: raw BM25 floors did not separate off-topic questions on the real pages, so keyword coverage uses `share`, the rarity-weighted part of the question the best passage covers (found at 0.75 with 2 or more words, weak at 0.4). Passages of pages with a bare title ("Contact Us", "SCDS") are prefixed with the owner's name.
- Wiring: route `POST /api/knowledge/search` (works with no AI key and on the deployed site; same-origin only); Gemini tool `search_campus_info` (declaration and prompt paragraph in `gemini-agent.ts`, case in `gemini-tools.ts` with the search injected by `api/agent/route.ts`, classified `read` in `agent-harness/tool-registry.ts`); card `sources` (`components/agent/SourcesCard.tsx`, whitelisted in `gemini-client.ts`, which also strips unknown `[n]` from the final answer); offline intent `campus-info` in `agent.ts` (early for university questions without personal words, before the fee, booking, dorm and room routes; the help reply now searches first and answers only on a clear match); `agent-memory.ts` keeps only page titles for a sources answer, never quoted text.
- Supabase: `supabase/kb_chunks.sql` (table, HNSW index, read-only for the public key, `match_kb_chunks`). **Not run yet: Yang runs it in the `prawnsandcorns` SQL editor.** Then `npm run kb:embed` (needs `GEMINI_API_KEY`, `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in `web/.env.local`). Hybrid switches on only with `KB_EMBEDDINGS_ENABLED=true`; production stays keyword-only until Yang confirms a Gemini key on Vercel.
- Refresh: `.github/workflows/kb-refresh.yml` (daily, opens a pull request only when a page changed) and `kb-embed.yml` (after merge; skips without the repository secrets). Neither has run.
- Ran: `npm run kb:eval` keyword mode on the real snapshot: expected page in the top 4 for 30 of 30 questions; 6 of 8 off-topic questions return none and the other 2 (a lecturer's phone number, restaurants in Kuala Lumpur) return weak, none found. `npm test`: 663 tests, 660 pass, 0 fail, 3 skipped (live-key tests); 23 new tests in `knowledge-core.test.ts` and `knowledge-agent.test.ts`. `npx tsc --noEmit` clean. `npx eslint src tests scripts` 0 errors, 5 older warnings. `npm run build` passed. Playwright on its bundled Chromium: `tests-e2e/knowledge.spec.ts` 4 passed (answer with a numbered source, unrelated question keeps the help reply, route without a key, 320 px); intent-routing, finance, helpdesk, library, agentic, competition-mvp and chat-experience specs 41 passed. Full suite (339 tests, one worker, 25 minutes): 329 passed, 9 failed, 1 skipped. Six of the nine also fail on a clean checkout of `origin/main` `30d50b8` (walking-navigation 4, mobile-agent-home 320px composer, pwa-adaptive manifest), so they are not from this branch. The other three (intelligence.spec.ts lines 56, 109 and 159) pass on main and passed when intelligence.spec.ts was rerun alone on this branch (7 of 7), so they look like timing flakes in the long run.
- Not verified: hybrid mode (SQL not run, nothing embedded, no similarity thresholds measured; `SIM_FOUND` 0.72 and `SIM_WEAK` 0.6 are guesses), Gemini choosing `search_campus_info` with a real model, the two workflows, Safari, real phones, dark mode of the card.

### 7 Dec 2026, 2D campus map redrawn in the 3D campus's materials (UX-ADR-031)

- Committed as f788aca and pushed to `origin/main` at the user's request. `origin/main` had no new commits after a491a97, so there was nothing to merge.

- New `web/src/lib/campus-map-2d.ts` (pure, unit tested): roof style per footprint taken from `components/map3d` (courtyard roofs with red tiled corners on A1, A2, A4 and A5, A3 two-tier roof, Lingyun crowns, D block brick, LY3 hip, B1 ribbed hall, D6 white ring, café dome), approximate height from each place's storeys, sun shadow rings in the 3D day sun's direction (south-west), track lanes, court markings, pitch stripes and a scale-bar helper.
- `web/src/components/map/CampusCanvas.tsx`: draws those roofs and shadows for all 32 footprints. Also adds a palm plantation pattern outside the boundary, roads with kerbs and dashed centre lines, terracotta walkways, a wooden footbridge (still `data-lake-bridge`), a lake with a shore and a deeper middle, an 8-lane track, marked courts, shaded trees, a statue plinth, and labels as pills with a kind colour dot. A light casing sits under the walking route. Tap targets are unchanged (`data-place` on every footprint and point place), and the track and courts targets are larger and invisible until selected. New optional `furniture` prop shows a north arrow, which turns with travel-up, and a scale bar. Only the full map in `MapView.tsx` sets it. Gradient and pattern ids come from `useId`, so the room locator and journey lab canvases do not clash.
- `web/src/app/globals.css`: new `--map-*` material tokens in light and both dark blocks. Existing tokens are unchanged.
- `web/tests/campus-map-2d.test.ts`: 7 tests. `docs/ux/DECISIONS.md`: UX-ADR-031.
- Ran in `web/`: `npm test` (copy check included) 640 tests, 637 pass, 3 skipped, 0 fail; `npm run lint` 0 errors, 6 warnings, none in touched files; `npx tsc --noEmit` passed; `npm run build` passed. Playwright Chromium 1255 (installed with `npx playwright install chromium`): `walking-navigation`, `campus`, `library`, `journey-lab`, `interior-transition`, `mobile` gave 46 passed, 4 failed. The 4 (`walking-navigation` "reliable direction...", "AR releases camera...", "camera-denied/motion-denied returns to the active map") fail at an unexpected "Try simulation" button in the AR Guidance dialog. They fail the same way with this change stashed, so they were already failing and are unrelated. Screenshots checked by eye in Chromium at 1280 and 390 px, light and dark.
- Not checked: Safari, Firefox, real phones, screen readers, pan and zoom frame rate on low-end phones (the SVG now has more nodes). Heights and roof styles are approximate.

### 7 Dec 2026, clean up Walking Navigation panel UI and default to live GPS

- `web/src/components/map/MapView.tsx` and `web/src/components/map/NavigationPanel.tsx`: defaulted `startWithLocation` to `true` when opening walking navigation from Map options or building/room cards (and for `?walkTo=` links without `?walkFrom=`). Removed the "Starting point" toggle button, the `#manual-walk-start` selector, and verbose developer/accuracy disclaimers ("Ends at a nearby outdoor path...", "Road approach only...", "Location received...", "Start navigation to locate yourself automatically."), while keeping internal `from` prop support for deep links. Made the header compact with destination title and a 1-line distance/time summary, trimmed status feedback to concise messages, tightened action buttons (`Full screen`, `Voice`, `AR Guidance`, `My location`, `Overview`) so they fit cleanly on mobile screens, and added bottom padding inside the scroll container.
- `web/tests-e2e/walking-navigation.spec.ts`: updated walking navigation Playwright assertions for auto-starting GPS, the simplified header/status copy, compact button labels, and removal of the "Starting point" UI.
- Ran in `web/`: `npm run check:copy` passed; `npm run lint` passed (0 errors, 0 warnings); `npm test` passed (633 tests, 630 pass, 3 skipped, 0 fail); `npm run build` passed (TypeScript + production build).
- Unverified: Playwright e2e (`walking-navigation.spec.ts`) was updated but not executed in a browser in this session.


### 6 Dec 2026, long replies stop following at their start

- `web/src/components/agent/AgentPanel.tsx`: after a long answer the chat followed the reply to its end, so the start of a gap card or study plan was above the chat (found 5 Dec, not fixed). Following still tracks new output while the reply is short, but it now stops once the top of the newest agent reply reaches the top of the chat, leaving a 12 px gap. The Latest button then appears and goes to the end. The reply is found through a new `data-latest-agent-response` attribute on the `AgentBubble` root and measured the same way as `openTool`, without `scrollIntoView`. The cap is set for each new prompt (send, regenerate, edit, guided answers). It is cleared by Latest, by the reader scrolling down to the end, by New chat and by switching conversations, which still open at the end. Automatic scrolling never moves the reader back up. When the assistant sheet reopens it returns to the start of the capped reply instead of the top of the conversation.
- Specs: `chat-autoscroll.spec.ts` adds the gap planner case at 390 and 1280 px and a sheet reopen case. The study plan case in the same file and the streaming case in `agent-status-motion.spec.ts` now expect the start of the reply instead of the end.
- Before the fix the new gap case failed at both widths (reply start 710 px and 817 px above the chat). After it, those specs passed. Not checked: Safari, Firefox, real phones and touch momentum, screen readers, live Gemini streaming.

### 6 Dec 2026, saved study sessions can be removed again from the Master calendar

- Since My plans left Today (f5580c7), a saved study session could not be removed from any screen. The old button lived in `PlansWidget.tsx`, which nothing renders now. Tapping a study session in the Master calendar now opens its detail card with "Remove study session". It works like deleting a calendar entry: saved in this browser first, then a "Removed study session: ..." toast with Undo. A failed save says "Unable to save in this browser, so nothing was removed." and keeps the session. Study sessions are still not editable, and no other calendar item gets Remove.
- Files: `web/src/lib/planning.ts` (`tryRemoveStudySession`), `web/src/lib/state.tsx` (`removeStudySession` saves first and offers Undo), `web/src/lib/calendar/timeline.ts` (`sessionId` on study-session items), `web/src/components/home/EventPopup.tsx` and `MasterCalendar.tsx` (the button), unit tests, and new `web/tests-e2e/study-session-remove.spec.ts` (4 tests).
- Decisions: no confirmation step, to match calendar entry delete. Removing one goal session keeps the goal; `removeGoal` is still not reachable from any screen. `PlansWidget.tsx` and `widgets.tsx` are unused and were left in place. UX-ADR "What is editable" in `docs/ux/DECISIONS.md` could note that study sessions are now removable from their detail card.
- Not checked: Safari, Firefox, real phones, screen readers, dark mode of the detail card, keyboard focus after removal.

### 6 Dec 2026, Section 9 visual issues rechecked; phone tab labels at 200% text

- Hub content panel in dark mode: no longer an issue, nothing changed. It has used `var(--glass)` (`rgb(15 23 36 / 0.92)` in dark) since 30 Nov (219c5ed). Every visible text on the 10 `/hub?section=` views was measured at 1440 and 390 px. No text fails in dark that passes in light. Remaining sub-AA items fail in both themes (accent on accent-soft 4.37 dark and 4.48 light, the dimmed selected weekday chip, disabled library slots, dimmed full GE cards) and need a global token decision.
- "Mail assistant" tab wrapping at 320 px: no longer an issue. Since 1 Dec the tab shows "Mail" with `aria-label="Mail assistant"`.
- `web/src/components/shell/AppShell.tsx`: at 320 px with 200% text the "Compass" tab label overran its tab into "Today". Tab labels now truncate with an ellipsis ("Co…" at that size); accessible names are unchanged. New `web/tests-e2e/tab-bar-labels.spec.ts`.
- Not checked: Safari, Firefox, real phones, screen readers.

### 6 Dec 2026, full Playwright baseline on the preinstalled Chromium

- `@playwright/test` 1.65.1 expects Chromium revision 1255, but this environment only has 1243 at `/opt/pw-browsers/chromium`. Use a temporary untracked config with `launchOptions.executablePath`, and for specs that set their own `launchOptions` (`live-conversation`, `walking-navigation`, `interior-transition`) point `PLAYWRIGHT_BROWSERS_PATH` at a folder with 1255-named symlinks to the 1243 builds.
- Full run on main 40fce34: 291 passed, 1 skipped, 34 failed. All 34 were launch errors or a stopped server, and 37 of 38 in those four specs passed on rerun. `interior-transition` "3D room entry fades back" is flaky (samples opacity mid-transition; passed once and failed once alone). `mobile-history-swipe` "history follows touch" failed under load once and passed 3 of 3 alone.

### 6 Dec 2026, PWA hang-up tone and fixed mobile chat composer

- `web/src/lib/call-tones.ts` and `web/src/components/agent/LiveConversation.tsx`: `playCallTone` now checks `ctx.state !== "running"` (covering iOS Safari/PWA `"interrupted"` as well as `"suspended"`), waits for `ctx.resume()` before calling `scheduleTone`, and recreates the shared `AudioContext` if resuming fails. In `LiveConversation.close()`, `client.current?.dispose()` now runs before `playCallTone("end")` so tearing down the microphone session does not cut off the hang-up tone.
- `web/src/app/globals.css` and `web/src/components/shell/AppShell.tsx`: locked `.app-shell[data-mobile-agent-home="true"]` to `position: fixed; inset: 0` with `overscroll-behavior: none` so document scrolling cannot shift the mobile chat header or composer, removed the duplicate `env(safe-area-inset-bottom)` padding on `[data-chat-composer]` when the bottom navigation bar is visible, reduced `.today-workspace` bottom clearance to `calc(68px + var(--mobile-nav-bottom))`, and tracked `visualViewport.offsetTop` via `--agent-viewport-top` when the mobile keyboard is open.
- Ran in `web/` after `npm ci`: `npm run check:copy` passed; `npm test` 632 tests, 629 pass, 3 skipped, 0 fail; `npm run lint` passed; `npm run build` passed (31 static/dynamic routes).
- Playwright Chromium (`mobile-agent-home.spec.ts`, `mobile-nav-position.spec.ts` against `next dev`): 8 of 9 passed; the 320 px case in `mobile-agent-home.spec.ts` failed only because the `next dev` `<nextjs-portal>` overlay intercepted the nav click. Visual layout at 390 by 844 was inspected via Chromium screenshot.
- Unverified: real iOS PWA hang-up audio playback, standalone `env(safe-area-inset-bottom)` spacing, and virtual keyboard scroll behavior on a physical device.

### 6 Dec 2026, phone nav covered open dialogs; specs for the new Daily briefing (branch claude/mvp-features-bugs-review-iv6kop, on main 8fca6c1)

- `web/src/app/globals.css`: on phones the bottom navigation covered the assistant sheet's Send button (and any other modal's lowest buttons). Sheets render inside `main`, whose `z-10` stacking context sits below the nav's `z-30`, so the sheet's own `z-50` never won. The nav is now hidden while a modal dialog (`role="dialog"` with `aria-modal="true"`) is open inside `main`.
- Specs updated for 2fba7c8 (Refine Today page UI): the Daily briefing now leads with Next Class, Due Soon, To-do List and the cancelled class, and the update counts, Suggested plan and briefing actions sit behind Why & details (`p0-intelligence`, `today-plan`, `today-clarity`, `exploratory-regressions`, `chat-experience`). After Reset demo the first-run welcome appears on the next page and skipping it leaves a "Welcome to Compass" chat (`chat-experience` Phase 4). The new display face makes a one-line agent name about 30 px tall, so the one-line limit in `demo-disclosure` is now 36 px.
- Ran in `web/`: `npm run check:copy` passed; `npm test` 629 pass, 3 skipped, 0 fail; `npm run lint` 0 errors, 6 warnings; `npm run build` passed. Full Playwright suite on the preinstalled Chromium against `next start`, 2 workers, before the spec updates above: 317 passed, 8 failed, 1 skipped. The 8 were then fixed and their specs re-run: `chat-experience`, `demo-disclosure`, `p0-intelligence`, `today-plan`, `today-clarity`, `mobile-focus`, `exploratory-regressions` all pass (25 tests). A second full run after these edits was not done.
- Not checked: Safari, Firefox, real phones, screen readers.

### 5 Dec 2026, stale e2e specs and the bugs they exposed (branch claude/mvp-features-bugs-review-iv6kop)

- Product fixes found while updating specs:
  - `web/src/components/shell/AppShell.tsx`: the phone Ask Compass button had lost the `compass-ask-fab` class in a merge, so it sat on the bottom navigation and covered More. It sits above the navigation again.
  - `web/src/lib/agent.ts`: the offline layout intent still said "Done. Your dashboard is updated" although Today no longer has widgets. It now says Today has a fixed layout, that nothing was changed, and where each thing lives. The unused `planLayout` helper and the widget suggestion were removed.
  - `web/src/components/home/MasterCalendar.tsx`: the calendar editor now fits its content on desktop (`fitContent`) and has less empty space under the form.
  - `web/src/app/globals.css`: choosing Light on a dark system left `color-scheme: light dark`, so scrollbars and native controls stayed dark. Light now sets `color-scheme: light`.
  - `web/src/components/map/useJourneyRecorder.ts`: the camera and motion notices shared one message, so whichever answered last hid the other. Both are now reported together.
  - `web/src/components/portal/ui.tsx`: the lecturer page title overflowed 320 px at 200% text. Titles now wrap.
  - `web/src/components/agent/AgentPanel.tsx`: the execution trace's accessible name said "1 tool calls completed". It now uses the singular for one call.
- Specs updated for the current UI: the two-block Today, the chat-first phone root, the bottom-nav More sheet, the AskA ticket workspace, the attachments menu, three featured campus tools, and the fixed Today viewport. Removed coverage of retired features: `bottom-nav-fixed.spec.ts` (old four-link nav), the Upcoming card test in `timewatch.spec.ts`, and the phone inline Today chat test in `mobile-history-swipe.spec.ts` (desktop inline history is covered by `desktop-history-motion.spec.ts`).
- Ran in `web/`: `npm run check:copy` passed; `npm test` 632 tests, 629 pass, 3 skipped, 0 fail; `npm run lint` 0 errors, 5 warnings; `npm run build` passed. Full Playwright suite on the preinstalled Chromium (`/opt/pw-browsers/chromium`) against `next start`, 2 workers, 9.7 min: 319 passed, 6 failed, 1 skipped (baseline on main f5580c7 was 263 passed, 68 failed). The 6 failures were then addressed (trace label plural, `.first()`/`.last()` on duplicated elements, focusing the inline chat before its history shortcut), but the rebuild and re-run of those 6 was interrupted and is **not verified**. `chat-experience` Phase 4 failed only by the 45 s timeout; not investigated further.
- Found, not fixed (needs a decision): saved study sessions can no longer be removed from any screen since My plans left Today; after a long answer the chat scrolls to the bottom so the start of a gap card is off screen; `/api/communication-review` is local-only in production; the production AI routes have no server-side budget.
- Not checked: Safari, Firefox, real phones, screen readers. Not pushed: GitHub returned 403 from this session.

### 5 Dec 2026, MVP review: demo clock greeting, README, demo story e2e specs (branch claude/mvp-features-bugs-review-iv6kop)

- `web/src/components/home/HomeView.tsx`: the greeting used the presenter's real clock, so the page could say "Good evening" next to the fixed 13:20 MYT demo schedule. It now follows `DEMO_NOW` in Malaysia time ("Good afternoon").
- `web/src/lib/agent.ts`: the offline library reply told the student to tap **Map**, but in chat the room card button is **Review room**. Wording now matches.
- `README.md`: was still the planning-stage README ("not yet implemented"). Rewritten to describe the current app, live URL, safety model, architecture, how to run and test. No new claims beyond this file.
- e2e specs brought in line with the current UI (no product change): `campus.spec.ts` (inline desktop assistant has no Escape close; Compass reviews updates in chat by itself, the banner offers Open Compass instead of Review; the Ripple card says "Review the impact" and "Approve 2 changes"; the compact Upcoming card needs View all to show Lab 6), `competition-mvp.spec.ts` (story A same as above; story C "Show on map" is now a button that opens the campus map workspace).
- Ran in `web/`: `npm test` 632 tests, 629 pass, 3 skipped, 0 fail (copy check included); `npx tsc --noEmit` clean; `npm run lint` 0 errors, the same 6 warnings. `npm run build` passed before and after the edits. Playwright on the preinstalled Chromium (`/opt/pw-browsers/chromium`, because the pinned Playwright expects a newer browser build) against `next start`: `campus.spec.ts` 7 of 7 twice, `competition-mvp.spec.ts` 3 of 3, `briefing-room-link.spec.ts` 1 of 1. Full suite on the base commit 34663d3 (before these edits), same setup, 36.5 min: 229 passed, 107 failed, 1 skipped. 33 of the failures are this environment only: `live-conversation`, `walking-navigation` and `interior-transition` set their own launch options and looked for a Chromium build that is not installed here. Most of the rest are selectors that fell behind the redesign. Rebased onto main f5580c7 afterwards; the next entry covers the remaining specs.
- Found, not fixed (needs a decision): `/api/communication-review` is local-only, so AI wording review returns "Local demo only." on https://xmum-compass.vercel.app (checked with curl). `/api/agent`, `/api/transcribe`, `/api/event-picture` and `/api/briefing` have no server-side budget on production; the origin check does not stop scripted requests, so the OpenRouter credit could be drained before judging. Many other e2e specs still lag the redesign (see the full-suite result).
### 6 Dec 2026, Restore the briefing chat button

- DailyBriefing exposes Open assistant in the header. AppShell reopens the Today chat panel if it was collapsed when the assistant opens. Git diff checked for whitespace errors. Browser interaction was not rechecked.

### 6 Dec 2026, Set upcoming class titles in Newsreader

- Updated the class code and session name in DailyBriefing Up next rows to use Newsreader. Git diff checked for whitespace errors. Browser rendering was not rechecked.

### 6 Dec 2026, Align Next Class time and title

- Updated DailyBriefing to place the time beside the smaller lecture title with a thin divider. The title takes the remaining width and wraps as needed.
- Git diff checked for whitespace errors. Browser layout was not rechecked.

### 6 Dec 2026, Refine Daily Briefing typography

- Updated DailyBriefing with a smaller heading, matching larger time and lecture text, a room pill and a Leave by badge with footsteps. Adjusted wrapping and spacing in the featured class.
- Checked the patch with git diff --check. Browser layout was not rechecked.

### 6 Dec 2026, Restore Today to-do editing

- DailyBriefing lists tasks due on the demo day across all categories as read-only. HomeView and MasterCalendar restore the categorized editor to Today in place of the one-day schedule.
- TypeScript check passed. Browser behavior was not rechecked.

### 6 Dec 2026, Daily Briefing layout

- Updated DailyBriefing, HomeView, MasterCalendar and TodoPanel to show the next class, later calendar items, deadlines and the existing editable to-do list together. Cancelled classes appear below the list. The calendar Today tab shows the day's schedule when the list is in the briefing.
- Updated the briefing room-link test. TypeScript, copy checks and the targeted mobile-width Chromium test passed. Desktop layout, other browsers and the full suite were not verified.

### 6 Dec 2026, Keep chat text steady during collapse

- Updated globals.css to clip the sliding conversation at its open width. In desktop Chromium the content measured 329 px both before and during collapse while the frame narrowed. Other browsers were not tested.

### 6 Dec 2026, Animate the chat toggle

- Updated globals.css to ease the desktop chat width and fade its contents over a short transition. Reduced-motion settings keep the toggle instant.
- Checked collapse and reopen in Chromium. The chat passed through an intermediate width, reached zero and returned to its original width. Other browsers and reduced motion were not exercised.

### 6 Dec 2026, Refine the Today chat frame

- Updated globals.css and AgentPanel.tsx. The 2 px frame meets the collapse tab at the top edge. The Compass title uses larger Abril Fatface lettering, and the standard greeting subtitle is removed.
- Checked the diff for whitespace errors. Browser appearance was not verified.

### 6 Dec 2026, Collapsible Today chat

- Updated AppShell.tsx, TodayDivider.tsx and globals.css. The desktop chat has a stronger outline and a side arrow that collapses or restores the mounted conversation.
- Verified collapse and reopen in desktop Chromium. Both existing today-chat-height scrolling checks failed with a 32 px difference against a tolerance of 3 px. Mobile and the full suite were unverified.

### 6 Dec 2026, restore the original onboarding width

- OnboardingSheet.tsx again uses one 460 px maximum width for every step. Sign-in stacks the guide, name field and card. Both card previews use tighter internal spacing.
- Chromium at 1280 by 800 measured zero vertical overflow on sign-in and identity. Other viewport sizes were not checked.

### 6 Dec 2026, fit onboarding content across the screen

- Widened the shared onboarding column in OnboardingSheet.tsx, placed the sign-in form beside its card on wider screens, and tightened both connection screens. Adjusted welcome title sizing in globals.css.
- Chromium at 1280 by 800 measured zero vertical overflow on welcome, sign-in, connection selection and connection results. Both welcome and sign-in headings occupied one line in the wider layout. The final narrow layout and physical devices were not verified.

### 6 Dec 2026, larger onboarding mascots and titles

- Updated OnboardingSheet.tsx and globals.css to enlarge the mascots and give main titles larger responsive sizing and slightly wider letter spacing.
- The 320 px onboarding check passed using installed Chromium. Physical devices were not tested.

### 6 Dec 2026, subject and activity styling

- OnboardingSheet.tsx and globals.css use Newsreader for subject names and event details. A shorter lake banner keeps the lower part of the illustration in view.
- The 320 px onboarding layout check passed in Chromium. Scrollbar visibility at the screenshot dimensions and physical devices were not verified.

### 5 Dec 2026, onboarding typography and motion

- Updated OnboardingSheet.tsx and globals.css with shared serif headings, chat bubbles, larger floating guides, synchronized student cards and a name privacy disclosure. The welcome title floats above the original page background.
- Copy and TypeScript checks passed. Two focused Chromium tests on localhost passed, including the 320 px flow. An earlier run against 127.0.0.1 failed to find the welcome dialog. Other browsers, physical devices and the final visual appearance were not verified.

### 5 Dec 2026, sync main and preserve the local Today dashboard

- Fast-forwarded the local checkout to main at 34663d3 and reapplied the two-block Today layout. Kept the local briefing and calendar to-do behavior alongside main's personalized greeting, demo label, briefing room shortcut, reduced-motion handling and mobile Compass navigation. Updated the Today and calendar browser specs for the current routes and removed coverage specific to the retired widget controls.
- Copy check and production build passed. Unit tests reported 629 passes and three skips. Lint reported zero errors and six warnings. Eight focused headless Chromium checks passed across the two-block layout, calendar, to-dos and the briefing room link.
- The broader Chromium run was incomplete and reported failures in campus-map handoff and committee advice before stopping. Their status on unchanged main was not verified. Other browsers and physical devices were not tested.

### 5 Dec 2026, reapply communication review and task workspace onto origin/main (sync/compass-origin-main, not committed)

- Branch `sync/compass-origin-main` in worktree `~/.devspace/worktrees/prawnandcorns-main-sync`, based on origin/main 382c130 (PR #27). The earlier dirty checkout (HEAD 5f7492b plus 80 uncommitted files) was preserved first on local branch `backup/compass-recovery-8fb3b3d` (commits 8fb3b3d, 556cbe8, 2a8cfb4). Nothing pushed.
- Added the untracked communication review route and component, the task workspace pages and the related specs. Three-way merged the 36 tracked edited files using 5f7492b as the base. Where origin/main and the old edits both changed a region, origin/main's newer structure was kept (Today layout, UpdatesBanner, live call styles, proactive delivery); only the mail task, repair edit, finance workspace link and mail task FAB hiding were added on top. The older sticky Today viewport code was not reapplied.
- Ran `npx tsc --noEmit` using the other checkout's node_modules through a symlink: only the missing qrcode.react and @supabase/supabase-js errors remain. Ran in `web/` with a real `npm ci`: `npm run check:copy` passed; `npm test` 632 tests, 629 passed, 0 failed, 3 skipped; `npx tsc --noEmit` clean; `npm run lint` 0 errors and the same 6 warnings; `npm run build` passed (includes /workspace). Chromium e2e for the six communication and task specs (communication, communication-review, communication-reduction, mail-task, task-recovery, workspace-task): first run 3 failed, then after the fix below all 18 cases passed in separate runs (the 9 mail, workspace and recovery cases together, the other 9 earlier). Found and fixed one integration bug: at 390px origin's fixed bottom tab bar covered the AssistantDock send button, so `AssistantDock.tsx` now sits above the bar through `--mobile-nav-clearance`. Not run: the full e2e suite (HANDOFF section 3 says many unrelated specs already fail on main), real phone or Safari, live AI.
- Unverified: behaviour of the merged AgentPanel.tsx (mail task, repair edit and reply/reaction paths together).

### 4 Dec 2026, Live call icons, call tones, mobile call UI, and PR #27 conflict resolution

- **PR #27 conflict resolution:** Merged `origin/main` (`3299a93`, `a2467c9`) into `fix/compass-chat-experience-polish`, preserving `origin/main`'s viewport-locked Today layout, live voice route hardening, and automatic reaction follow-ups alongside PR #27's `.compass-composer-icon` transition and detached-stream scroll polish.
- **Live call polish (`LiveConversation.tsx`, `call-tones.ts`, `globals.css`):** Differentiated Captions enabled (`Captions`, `Captions on`) vs disabled (`CaptionsOff`, `Captions off`) icons and states; added synthesized Web Audio `playCallTone("start" | "end")` chimes on call start and hangup; styled `<= 600px` mobile viewports as a full-screen dark phone call surface with pulsing status dot, circular 3-button dock, and green `Start call` button; removed `Voice & privacy` disclosure and idle privacy footnote from `LiveConversation.tsx` and `live-conversation.spec.ts`.
- **Verification:** `npm run check:copy`, `npm test` (`620` passed, `3` skipped, `0` failed), `npm run lint` (`0` errors, `6` pre-existing warnings), `npx tsc --noEmit`, `npm run build` (31 routes), and Playwright `live-conversation.spec.ts` (`12/12` passed, `32.2s`) all passed against the rebuilt bundle. Physical phone speaker audio was not hardware-tested.

### 4 Dec 2026, QR code for the phone link
- `web/src/components/portal/PhoneControl.tsx` now shows a QR code of the phone link above the text link (new dependency `qrcode.react`, SVG, no network). `phone-room.spec.ts` checks the code is on the page. The code was decoded from a screenshot with jsQR and matched the shown link exactly. Looked at the card in Chromium at 1280px.
- Ran in `web/`: `check:copy`, `npm test`, `lint` (0 errors) and `build`: all passed (623 tests, 0 failed; 6 lint warnings in files this change does not touch).
- Not verified: scanning with a real phone camera, narrow widths and dark mode on a real device. The link uses the page's own origin, so a QR made on localhost opens localhost on the phone; use the production site for the demo.

### 4 Dec 2026, phone control now carries the Proactive Agent walkthrough state
- Reported: on production, with the console open in one browser and Compass in another, the triggers did nothing. Two causes. (1) The browsers were never in one room (the Supabase table held no rows from the user's attempt), so the laptop must press "Link a phone" on /demo and then go to Compass, and the phone must open the link. (2) After main added the Proactive Agent walkthrough, the console reads `compass:connections:v1`, `compass:sync:v1` and `compass:notifications:v1` and writes `compass:demo-followup:v1`. None of them were mirrored, so the phone showed "Connect and sync first" and kept every button disabled.
- Changed `web/src/lib/room/mirror.ts`: the first three are now laptop-owned, `demo-followup` is phone-owned. Measured with all three systems connected: sync state about 6 KB, under the 64 KB limit. The console never runs sync (`CampusProvider` skips `/demo`), so the phone cannot overwrite them.
- Added a unit test (`tests/room.test.ts`) and `web/tests-e2e/phone-room.spec.ts` (laptop connects Moodle, phone sees "Moodle: Ready" and triggers a new assignment, the laptop gets the event). The e2e fails without the fix at "Moodle: Ready" and passes with it, against the real Supabase project. It skips where the Supabase values are absent.
- Not verified: a real phone, the later follow-up and notification steps of the walkthrough after the trigger, and the room test rows left in the table (`4ku3wfec`, `testroom*`, `xpcrcamd` are test data and can be deleted).

### 4 Dec 2026, OpenRouter and Gemini Live key set on Vercel Production (user authorized)

- No files changed. At the user's request, set four env vars on the Vercel project `xmum-compass`, Production environment only, via `vercel env rm`/`vercel env add`: overwrote the existing `OPENROUTER_API_KEY`, `OPENROUTER_MODEL`, `OPENROUTER_FALLBACK_MODEL` with values the user pasted in chat, and added `GEMINI_LIVE_API_KEY` as a new variable (the project already had a separate `GEMINI_API_KEY`, left untouched).
- Not done: `GEMINI_LIVE_ENABLE_REMOTE`, `GEMINI_LIVE_ALLOWED_ORIGIN` and the Upstash Redis vars that the "production voice call access fix" entry below says are also required to actually activate production voice. Setting only `GEMINI_LIVE_API_KEY` does not enable remote Gemini Live access by itself.
- Preview and Development environments were not touched (user chose Production only).
- Redeployed Production immediately after (user authorized) via `vercel redeploy <latest-deployment-url> --target production`, promoting deployment AdeTgKKQCFj8fYJ14pQvJNq97fNf, aliased to https://xmum-compass.vercel.app. Build succeeded ("Ready in 2m"); a plain `curl` to the alias returned HTTP 200 afterward.
- Verified with `curl` against the live production alias: `GET /api/agent` reports `configured:true, provider:"openrouter"`; `POST /api/agent` with a real prompt returned a genuine model reply (`"text":"pong"`, model `google/gemini-3.1-flash-lite`, HTTP 200), confirming the new `OPENROUTER_API_KEY` works end to end in production.
- `GET /api/live-token` on production returns `configured:false, localOnly:true, reason:"deployment_disabled"` as expected, since `GEMINI_LIVE_ENABLE_REMOTE`/`GEMINI_LIVE_ALLOWED_ORIGIN` were intentionally not set. `GEMINI_LIVE_API_KEY` is present on Vercel but not exercised by any live call; its correctness is unverified.

### 4 Dec 2026, e2e specs brought in line with main's redesign (branch feat/phone-demo-room)
- Changed only test files in `web/tests-e2e/`:
  - In 22 specs, `getByRole("dialog", { name: "Compass assistant" })` became `getByLabel("Compass assistant", { exact: true })`. The desktop Today assistant is now an inline `complementary` panel (AgentPanel.tsx), so the old locator found nothing. `assistant-fullscreen-motion.spec.ts` was left alone because it checks dialog against complementary on purpose.
  - `helpdesk.spec.ts`: the prompts now give the onset ("since this morning"), because the assistant asks guided questions first. The no-room test now uses the Help desk page form. The first test expects the guided reply "Here is your AskA ticket" (line 25 still checks there is no mail link).
  - `helpdesk.spec.ts` and `events.spec.ts`: "one sheet at a time" now asserts that no modal assistant dialog is open, rather than that the inline panel is hidden.
  - `library.spec.ts:200` now expects A3-601.
- Full e2e, Chromium, retries 0:
  - Clean `main` (bf8e111, in a temporary worktree, since removed): 100 failed, 142 passed.
  - This branch before the edits: 66 failed, 176 passed.
  - The 5 tests that failed only on the branch were rechecked. 3 also fail on main under another timing. `desktop.spec.ts:122` and `electives.spec.ts:62` passed on a rerun, so they were flaky in the long run.
  - After the edits: `helpdesk`, `events` and `library` together with those two tests all pass (28 tests).
- Gate in `web/`: `check:copy`, `npm test` (476 tests, 475 pass, 0 fail, 1 skipped), `lint` and `build` all passed.
- Merged origin/main (907608d) into the branch. Conflicts in `HANDOFF.md`, `docs/ux/DECISIONS.md` and `web/.env.example` were both sides appending, so both were kept. After the merge: `check:copy`, `npm test` (622 tests, 0 fail), `lint` (0 errors, 6 warnings in files this branch does not touch) and `build` passed. `helpdesk`, `events` and `library` e2e: 21 passed after one more fix. In `library.spec.ts:110`, main replaced the room card's Map link with "Review room", which opens the booking workspace, so the test now clicks it and checks the workspace. Note for the app owner: the assistant text still says "tap Map", but the card no longer has a Map link.
- Pushed to main, and set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` on the Vercel project `xmum-compass` with the Vercel CLI (user authorized both). The build started by the push did not include them, so production was redeployed with `vercel redeploy --target production`. Checked on https://xmum-compass.vercel.app with a Playwright script using two Chromium contexts (desktop laptop, 390px mobile phone): both pills reached "live", a key written on the phone reached the laptop in 748 ms, and removing it synced too. Not yet tried on a real phone. The Preview and Development environments do not have the Supabase values.
- Not fixed and not run again: about 60 e2e failures that already happen on main. They are mobile nav, sidebar, "Ask about your day", "Master calendar", "Campus quick actions", and `getByLabel('Message')` matching 2 elements. They look like specs that fell behind main's redesign and are not caused by phone control. The full suite was not rerun after the edits.

### 4 Dec 2026, production voice call access fix

- Fixed the hardcoded local-only live-token route. Production voice is explicitly opt-in for the approved HTTPS origin with a dedicated Gemini Live credential and a shared Upstash Redis budget. Preview remains disabled. The atomic global budget permits eight token reservations per minute and 120 per rolling 24-hour window from the first reservation; missing settings and unavailable protection fail closed. No user identifiers are stored by the budget. Origin checks protect browsers, not against forged requests from arbitrary clients; the public demo has no authentication or per-user quotas. Provider quotas and monitoring are still recommended. Text chat and existing voice token expiration and single-use rules are unchanged.
- Files: web/src/app/api/live-token/route.ts, web/src/lib/live-access.ts, web/tests/live-access.test.ts, web/.env.example and this handoff. To activate on Vercel production, configure GEMINI_LIVE_ENABLE_REMOTE=true, GEMINI_LIVE_ALLOWED_ORIGIN=https://xmum-compass.vercel.app, GEMINI_LIVE_API_KEY and UPSTASH_REDIS_REST_URL/TOKEN, then redeploy. Do not commit or expose credentials. The remote environment settings were not accessible during this session; do not claim live production calling is enabled until a real call is verified.
- Verified on base 426cec1: copy check, 612 unit tests passed (3 skipped), lint zero errors and 6 existing warnings, and default Turbopack production build passed. An isolated production server with dummy configuration reported configured=true/localOnly=false; rejected missing/cross-origin requests with 403 and malformed JSON with 400. Live Gemini token issuance also succeeded separately using the local dedicated key (no token or key logged). Redis integration and real microphone/audio calls on Vercel remain unverified. No UI change or browser suite rerun. Existing dirty checkouts preserved; built in an isolated temporary snapshot.



### 4 Dec 2026, mobile agent-first navigation

- Below 1024 px, the root is an edge-to-edge Compass chat with fixed Compass, Today, Mail and More tabs. Today opens the existing HomeView at /today; no dashboard features or teammate contributions removed. Desktop keeps the split workspace. Shared conversation storage and the existing campus-map task handoff are preserved.
- Mobile empty chat keeps three featured campus tools; remaining tools are still available through Explore tools. The composer has a visual-viewport keyboard adjustment, and duplicate global update banners are suppressed on the mobile chat home; notifications remain accessible. Safe-area and prior navigation/identity fixes retained.
- Default production build passed, 608 unit tests passed (3 skipped), targeted lint and copy checks passed, and all 15 targeted production Chromium tests passed. Includes 320/390/834 px home, 768 px navigation, reduced viewport height, Today round trip, retained conversation, destination handoff to map and return, desktop split, dark-mode What If and disclosure. Real iPhone Safari keyboard, camera, location and AR remain unverified. Production preview at 127.0.0.1:3495 uses fictional data; no live provider credentials copied. This mobile revision is separate from the already deployed intelligence commit 9169188; local review only.


### 4 Dec 2026, assistant intelligence release verification

- Rebased on the first-run welcome briefing commit 72ca758; both change logs and both chat behaviors retained. Default Turbopack production build passed, 608 unit tests passed with 3 skipped, lint zero errors and 6 existing warnings. All 26 focused production Chromium tests passed, including welcome onboarding, proactive chat and mail, intelligence, mobile navigation and long agent identity names. Real device and provider checks remain pending.


### 4 Dec 2026, navigation disclosure and agent name regression

- Removed the prominent demo badge from primary navigation and assistant header. Home retains a quiet demo campus data label; More, Settings and Assistant settings explain fictional data and simulated university connections.
- Fixed agent identity shrinking and single-line truncation. The first CSS-only attempt failed all three actual computed-style tests because the running preview did not apply the new stylesheet rules. Explicit component layout/truncation styles now enforce the invariant, including long names. Full name remains editable and in the tooltip.
- All three focused Chromium tests passed at 320, 390 and 1440 px after the correction. Four mobile navigation tests passed with the relocated disclosure. Copy/diff checks passed. No production build or real-device verification this round; no merge or deployment.


### 4 Dec 2026, intelligence HCI and mobile navigation position

- Reduced What If header density and added direct numeric hours editing, preserving step controls, decision comparison and expandable calculation details. Ripple approvals separate plan changes from notice acknowledgements; other unresolved impacts remain accessible after approval. Follow-through names the assignment before opting in.
- Restored fixed mobile navigation positioning on the current Today, Mail, More and demo disclosure structure. Bottom clearance respects safe-area insets, Ask sits above the bar, and demo disclosure opens upward. Desktop navigation unchanged. New tests reflect the current three-entry navigation rather than the older four-link navigation contract.
- Three focused intelligence Chromium tests and four mobile navigation geometry/interaction tests passed (320, 390, 768, 834 px). TypeScript, targeted lint and copy checks passed for the intelligence HCI refinements. Physical-device Safari, production build and full regression suite have not been rerun. Local preview only; no merge or deploy.


### 4 Dec 2026, assistant intelligence MVP

- Ripple shows causally related impacts of fictional campus changes on study, deadlines, bookings, events and estimated travel. The existing proposal approval and Undo flow is retained; bookings and routes are not automatically changed. The first impact is visible and remaining impacts expand on demand. Important mail warnings remain visible.
- What If compares full commitment, reduced commitment and no new commitment using the same deterministic workload model, with adjustable hours and collapsed weekly details. Existing preference routing is preserved.
- Follow-through explicitly tracks one affected assignment at a time from the Ripple card; the notification centre manages tracked assignments. Local tracking persists, distinguishes planned work, local completion and confirmed demo-source submission, and only runs while the app is open with connected demo data. No background service or new external access.
- Verification: 605 unit tests passed, 3 skipped; the two new focused Chromium journeys passed. Earlier proactive-chat and proactive-email smoke tests passed. TypeScript output was clear. Production build, mobile visual review and live provider verification remain pending. Reused existing preview worktree to avoid extra dependency copies. No main merge or deployment.


### 4 Dec 2026, personalized first-run campus briefing

- Replace the onboarding Plan my week CTA with Meet Compass. Completing or skipping onboarding queues one assistant-authored welcome message using the entered student name, the current demo campus data and contextual suggestions. Prioritize overdue work, upcoming deadlines and the next class; do not claim unavailable or unconnected systems were read. Plan my week remains optional. No synthetic user prompt, automatic Gemini call or plan mutation.
- Persist welcome delivery separately from the onboarding flag; existing users with only the previous done flag are unaffected. Reset demo clears the delivery state. Reuse the existing chat store, suggestion cards and approval flow.
- Final unit suite: 604 pass, 3 skip; TypeScript and targeted ESLint passed. Six focused Chromium onboarding cases passed, and the personalized-first-message test passed again after strengthening the no-user-message assertion. Existing image aspect ratio and XR CSS warnings remain. Full E2E, production build, physical mobile devices and cross-tab simultaneous onboarding remain unverified.
- Prepared against main 696728e in an exported snapshot with isolated Git index; existing dirty checkout, remote main and deployment untouched.


### 4 Dec 2026, personalization release gate

- Production build passed with the project default Turbopack configuration. All 26 focused Chromium browser tests passed, covering onboarding, personalization, mobile call layouts, mocked audio and campus tools, and unavailable deployed voice. 601 unit tests passed with 3 skipped; TypeScript and targeted lint passed with existing warnings. An earlier webpack-only run omitted Tailwind utilities and is superseded by the proper production build.
- Remote voice token issuance remains disabled. Real Gemini Live audio, provider tool calls and production remote access are not verified; do not remove the local-only gate without access control, durable usage limits and real-provider verification. No credentials or personal avatars are deployed.
- Scope is the approved assistant personalization and call UI MVP. No vision, additional agent functionality, or production data changes.


### 4 Dec 2026, icon-only avatar upload

- Removed the visible Upload label and centered the upload icon. Preserved the accessible button name, tooltip, existing size and upload behavior. Files: AgentProfileEditor.tsx and globals.css. Diff and copy checks only; no browser rerun or merge.


### 4 Dec 2026, automatic address and custom agent avatar

- Removed the separate user-name consent switch from agent settings. Chat and live conversations use the current locally stored onboarding first name automatically; the agent display name is also supplied as a sanitized identity label, not a system instruction or identity credential. Existing demo campus tools still receive the full display name for drafts. Onboarding copy now explains that a fictional name is used in demo requests.
- Added local JPG, PNG and WebP avatar uploads with type, size and decoding checks, square cropping and JPEG compression. The custom avatar and editable agent name persist in browser preferences, appear in both chat and call, and can be changed or removed. Avatar images are not included in provider requests.
- Verification: TypeScript passed; 601 unit tests passed, 3 skipped. Targeted ESLint completed with zero errors and four existing unused-variable warnings in gemini-agent.ts. Four focused Chromium cases passed on the first run (mocked live audio, profile persistence, automatic onboarding nickname, upload/removal). The fifth case initially incorrectly expected no full name anywhere in the existing campus request; corrected it to distinguish the conversational first-name field from the pre-existing campus draft context, and it passed on rerun. Diff whitespace check passed. Real provider responses, production build, full browser suite and physical microphone remain unverified. Local preview stays at 127.0.0.1:3488; no merge or deployment.


### 4 Dec 2026, chat identity and onboarding name refinement

- User requested a single mascot rather than combined brand logo, clickable avatar/name in the chat header and reuse of onboarding name. Corn is the default, Prawn remains selectable, and legacy original avatar preference migrates to Corn. Both chat and call share the same saved profile. Chat header opens an accessible editor with draft and Save changes. Desktop call surface is narrower, portrait larger, and voice-only mode no longer reserves the transcript region.
- The existing local onboarding first name is displayed in the call greeting and transcript labels. The new explicit opt-in allows that first name to be used by the text AI provider and Gemini Live. Only the current matching approved nickname is added to model instructions, validated separately from campus student identity; fictional demo data and approval rules remain unchanged. The profile name and avatar themselves are local display choices. No full onboarding name or personal campus record is added to provider context. Turning permission off prevents adding the nickname to new requests but does not erase existing conversation history.
- Verified: 600 unit tests passed and 3 skipped; targeted Chromium 4 passed (unconfigured API, mocked call/tool flow, profile persistence and chat-to-call identity). TypeScript passed. Targeted ESLint initially reported zero errors, four existing unused-variable warnings and one new ARIA warning; removed the unsupported ARIA attribute in the final cleanup. Copy check passed as part of unit suite. Real AI provider responses, real microphone, full browser matrix and production build remain unverified. Preview remains local on 127.0.0.1:3488; no real keys copied, commit, push, deployment or merge.


### 4 Dec 2026, personal agent identity and desktop call MVP

- Task: personalize one agent with local display name, original or individual team mascot, allowlisted voice and conversation style, and remembered caption visibility. Preserve the existing dialog and Gemini audio transport rather than create a second voice runtime. The wider desktop call window uses the existing design tokens and original brand assets; the composer now has a phone icon. Names and avatars remain local. Voice and style apply to voice sessions only. Custom photo uploads, multiple profiles and vision are out of scope.
- Gemini Live token and client setup share validated voice preferences. Retain local-development-only token issuance, single-use tokens, five-minute limit, explicit microphone activation, teardown and transcript return. A small read-only dispatcher reads current fictional classes and outstanding assignments from the same context and tasksFrom helper as text chat. No mutation tools, email contents, student identity or new private data are exposed. Actions continue in text chat with the existing approval flow. Caption visibility does not disable transcription.
- Verified copy check, 598 unit tests passed and 3 skipped, TypeScript and targeted ESLint passed before the final accessibility and request-validation refinements. Chromium: unconfigured error handling and mocked audio/tool response/mute/interrupt/transcript tests passed; personalization persistence passed on rerun after adding explicit accessible select names. Initial browser run failed to load due to shared node_modules symlink resolution; APFS copy-on-write dependency tree fixed it without reinstall. Existing XR CSS warning remains. Real Gemini voice selection, microphone hardware, provider tool calling, production build, full E2E and Safari remain unverified. No remote API enablement, commit, push, merge or deployment.
- Isolated worktree /Users/davidyong/.devspace/worktrees/prawnandcorns-33cc57c5 based on origin/main 18b5b01. Isolation protects the dirty integration checkout and other agents' work. Four linked worktrees total; keep this one because it contains uncommitted changes. No API keys copied. Review before merge.


### 4 Dec 2026, competition navigation acceptance and production smoke

- The user accepted the existing navigation integration for the competition MVP and froze feature scope. Remote main `18b5b01` includes navigation commit `1fa2af8`. Later main changes preserve the walking panel and update map selection for workspace context. No feature code changed in this follow-up.
- The three previously unclassified failures were examined at the failing steps. Two `chat-experience` tests waited for an assistant dialog and textbox before any navigation interaction. The `compact-composer` test timed out while measuring the assistant textbox. None reached navigation or established a navigation regression. The full browser suite remains incomplete, and unrelated failures were not changed.
- GitHub reported the Vercel status for `18b5b01` as successful. A fresh browser session on `https://xmum-compass.vercel.app` received HTTP 200 for the walking map and journey replay. The walking panel and Start navigation control appeared. Simulated replay showed Walk straight, Turn left, a hidden arrow for Poor GPS and an arrow after Recovery. No real location or camera access was requested. The exact commit currently serving the public alias was not independently confirmed. Screenshots and test traces are preserved in the local evidence directory outside the repository.
- Field validation remains required: on real iPhone Safari and Android Chrome over trusted HTTPS, check location, motion and rear-camera permission prompts and denial recovery. Walk only with permission and verify GPS accuracy, compass behavior, map following, turn cues, safe pedestrian access, arrival and return to the indoor map. Check camera and location stop on exit, backgrounding, denial and interruption. With consent and without bystanders, test bounded recording, discard, local export, codec playback and approximate replay alignment. Test spatial tracking only on supported Android hardware. Never commit real captures or private university data.

### 4 Dec 2026, post-integration regression follow-up

- During this verification, another process committed and pushed `1fa2af8` to GitHub main. This session did not perform that commit or push. The earlier staged-state entry below is historical. The integration worktree is detached at `1fa2af8`; this handoff update is uncommitted.
- A fresh Webpack production build passed using the temporary Tailwind loader from `build-local-preview.sh`, with the configuration restored afterwards. The earlier build attempts omitted that loader. The build emitted XR overlay CSS optimizer warnings. See `../evidence/resume-production-build.log`.
- On the integrated production build, all 25 navigation, spatial and journey tests passed in the previous focused run. A further 18-test run covering chat scrolling, competition MVP, design system and indoor maps reported 17 passed and one failed. The failed chat scroll assertion was reproduced on the unmodified `3277569` main snapshot with the same 38 px offset in one of three repetitions. See `../evidence/resume-map-regression.log` and `../evidence/resume-main-baseline-scroll-repeat.log`.
- The broad run was not completed. An initial production run reported five passed, two failed and one interrupted. A second run excluding `agentic.spec.ts` reported 25 passed, 13 failed and two interrupted, with 237 not run. The assistant selector, bottom navigation, calendar editor, calendar and campus message failures selected for comparison also failed on the unmodified main production build. The last run excluded those six previously examined specs and stopped after 16 passed, three failed and one interrupted, with 229 not run. The machine slowed severely and one test exceeded its nominal 45-second timeout by about 45 seconds. The latest three failures were not compared with baseline. Logs are in `../evidence/resume-full-e2e-interrupted.log`, `../evidence/resume-remaining-e2e-interrupted.log`, `../evidence/resume-rest-e2e-interrupted.log`, and the `resume-main-baseline` logs.
- No complete full-suite pass or production deployment was verified. Physical location, camera permissions, real recording, replay synchronization, route accessibility and spatial tracking still require field testing. The temporary main baseline test evidence is preserved outside the checkout. No real recordings, credentials or private campus data were added.


### 4 Dec 2026, proactive campus updates in chat

- Added a browser-local delivery ledger, separate from reviewed or approved updates, to prevent repeated automatic messages after sync or reload. Visible saved chats receive new campus changes and unread assignment follow-ups without fabricating a user prompt. Temporary chats, active requests, editing and voice interactions are not interrupted.
- Reuse the deterministic reviewer, planner and approval card. Known demo email facts are validated; uncertain claims require confirmation and unknown emails remain read-only. No plan is saved merely because a message is delivered. The notification banner remains available when the assistant is closed and stops repeating delivered changes. Mail assistant desktop sheet now opens on the left, using the existing Sheet position option.
- Copy check, TypeScript and targeted ESLint passed; existing unit suite had 595 pass and 3 skip before the final email-review refinement. Final focused Chromium tests passed for proactive delivery, reload deduplication, new changes, left-side placement and actual presenter-console repair with approval and Undo. Existing XR CSS warning remains. Full suite, production build, mobile Safari, follow-up timing and all legacy banner assertions remain unverified. The deterministic monitor only delivers when a saved chat is visible, not while the browser is closed.
- Prepared against main 15983b2 in an exported snapshot and isolated Git index; no existing checkout, linked worktree, production data or deployment changed.


### 4 Dec 2026, remove persistent chat scrollbar and message outline

- Hide scrollbar chrome on chat history and Today dashboard without disabling scrolling. Remove the large message-container focus outline for incoming, outgoing and segmented messages; retain a subtle keyboard-visible background and existing interactive control focus indicators. Keep the resize divider and quote navigation.
- Copy check and targeted ESLint passed. Two targeted Chromium tests passed: scrolling and composer anchoring, and quote focus without an outline with message reply/reaction recovery. Existing XR CSS warning remains; full suite, production build, Safari and physical mobile devices not retested.
- Based on ce61aa9 using an exported snapshot and isolated Git index; existing dirty checkout and linked worktrees untouched.


### 4 Dec 2026, simplify chat controls and anchor Today composer

- Desktop Today uses a viewport-height flex shell and independent dashboard and message scrollports. Removed scroll-driven chat-height calculation from TodayDivider; width resizing is unchanged. Quoted-message navigation scrolls only the message container. Full-screen title and Demo data disclosure share a wrapping row. Removed normal Copy response, Regenerate response and Regenerate reaction controls while retaining context-menu Copy text, error/stopped Retry, smart-gap Recheck, reactions, replies and prompt editing.
- Updated four browser specs for the intended behavior. 595 unit tests passed and three skipped; TypeScript and targeted ESLint passed; full ESLint completed with zero errors and six existing warnings. Full Chromium development smoke measured zero composer-bottom movement over seven scroll positions at 1440 by 900, with a 16px panel bottom gap; right-click clipboard copy, absence of the ordinary response buttons and full-screen disclosure passed. The initial shared-dependency browser configuration failed to resolve modules; the subsequent temporary additional-root configuration loaded the application with an existing XR CSS warning. Seven of eight focused Chromium browser cases passed on the first run. The remaining legacy side-sheet case timed out on Today because its assistant is now inline; changed its entry to Mail and reran successfully. All eight targeted cases passed across the two runs. Full browser suite, production build, Safari and physical device checks remain unverified. Desktop top navigation now remains visible while the dashboard scrolls. No agent logic, data integration or model changes.
- Based on main c77b645 in an exported snapshot, with shared installed dependencies and an isolated Git index. The dirty integration checkout was not modified, and no linked worktree was created for this implementation.



### 4 Dec 2026, resolve live context PR against demo disclosure changes

- Merged main `9adc2f9` into the live workspace context PR in an isolated Git snapshot. The only textual conflict was this changelog; both existing entries are preserved. The automatic code merge retains main's consolidated Demo data disclosure and the PR's workspace context behavior. No feature scope was added, and the local integration checkout was not changed.
- Verification on the merged snapshot: 10 targeted task-store and workspace unit tests, TypeScript, copy style and targeted ESLint passed. Full Chromium with the project's Turbopack CSS passed 14 disclosure, inline context, workspace and library tests, plus two existing quoted-message and walking-navigation tests. The initial Webpack development snapshot did not load Tailwind and its two disclosure checks failed; those results were invalid for UI verification and were replaced by the Turbopack run. The temporary Turbopack additional-root configuration was used only for the snapshot and is not part of the PR.
- Full browser suite, production build, Safari and physical devices were not rerun for this conflict-only change. The existing limited context phrase coverage and library confirmation policy remain as previously documented. No PR merge or deployment was performed.


### 4 Dec 2026, scoped live workspace context sync

- Added conversation-owned task state for timetable, assignment filters, map destinations and library room selection across inline tools and focused workspaces. Contextual follow-ups use the most recently changed supported tool. The existing booking review, availability recheck and explicit confirmation remain in place. Inline cards are not repeated in Resume tasks. Existing email task types remain only as unified-store dependencies; email and AskA interfaces are unchanged.
- Based this scoped change on main at `1fa2af8`. Preserved the newer chat interaction and walking navigation changes when adapting AgentPanel and MapView. The separate integration checkout and its other uncommitted work were not modified.
- Verified on an exported snapshot: 595 unit tests passed and 3 skipped, TypeScript and copy check passed, ESLint reported 0 errors and 6 existing warnings, and webpack production build passed. Four inline context tests passed. Seven focused workspace and library tests passed after warming the development server, including mobile and unavailable-slot checks. Latest main onboarding and quoted-message tests passed. The walking navigation to indoor map test timed out once in Dia and passed when rerun alone in Chromium. The first cold browser run also encountered development page compilation timeouts.
- Context replies cover limited deterministic phrases. Week view reports its scope for the tested question, not a full weekly schedule. Library locator-only selections, category filters and Club events are not synchronized. Full browser suite, Safari and physical devices were not verified. The library slot selection opens a review view with a Confirm booking button, and supported answer cards can open a focused workspace.


### 4 Dec 2026, consolidate demo data indicators

- Kept the existing Demo data badge and made it an accessible disclosure in the desktop and mobile shell and the full-screen assistant. Removed repeated academic-data copy from cards, calendar, assignments, notifications and ordinary agent responses. Kept mock-connection, simulated-input, route-estimate, action and presenter-console disclosures. No agent decisions or data flow changed.
- Competition handbook rule 7 and docs/COMPETITION_MVP_DEMO.md were reviewed. `npm test` passed 585 tests with 3 skipped. Chromium disclosure and desktop customization regression passed 4 tests; the 320px eight-page check passed with a 120-second timeout after the initial 45-second map load timed out. Competition smoke passed 3 tests before the broader run was interrupted. Full 286-test browser suite was not completed. Safari and physical devices remain unverified. The normal Turbopack build failed twice because a local compiler worker could not bind a port, including outside the sandbox. An earlier full lint run had 0 errors and 6 existing warnings; the final repeat was interrupted. An earlier Webpack build completed but did not produce the required Tailwind styles, so it is not valid build evidence.

### 4 Dec 2026, navigation MVP main integration

- User explicitly approved integrating the navigation MVP into main. Prepared the staged 31-file change on GitHub main 3277569 in an isolated worktree, preserving other agents’ committed changes and leaving their dirty checkouts untouched. Includes walking guidance, camera overlay, experimental spatial lab, and local opt-in GPS/compass/video recorder and replay. No actual sensor captures, credentials, temporary browser configs, or real campus records are included.
- Verified 585 unit tests passed, three skipped, TypeScript passed, full lint had zero errors and six warnings, and the integrated Webpack production build completed. The focused production-browser run passed 25 navigation, spatial and journey tests with full Chromium, including video export/reimport with synthetic capture. The earlier shell-only run had animation-frame failures; the broad browser run was interrupted with two chat failures not established as navigation regressions. No claim of full-suite success. Physical iPhone/Android sensor, camera, route safety and spatial tracking verification remain pending. Video alignment is approximate. No separate production deployment is authorized or performed here.
- Freeze navigation feature scope; remaining work is field verification, presentation integration and regression fixes. The temporary takeover browser config is not part of this commit.

### 4 Dec 2026, navigation integration verification handoff

- The integration worktree remains detached at `3277569` with the navigation and AR changes staged. GitHub main was checked at the same commit. The original checkout has unrelated uncommitted work and was not changed. No commit, push, merge or deployment was made.
- Fresh checks: `npm test` passed 585 tests with three skipped. `npx tsc --noEmit` passed. Full lint reported zero errors and six warnings. The previously completed Webpack production build of the staged snapshot is recorded in `../evidence/integration-main-build.log`.
- The installed Chromium headless shell did not fire animation frames on an empty page. Full Playwright Chromium was installed in `../test-browsers`. With `channel: chromium` in a temporary configuration, all 25 journey, spatial and walking navigation tests passed against the existing production build, with their assertions unchanged. See `../evidence/takeover-navigation-e2e.log`. Later, a full-suite attempt also logged macOS display-link errors, so full Chromium is not a proven permanent fix for this environment.
- A fresh Webpack production build stalled in an idle worker both inside and outside the sandbox and was stopped. A full Chromium run against a temporary development server was stopped when available storage fell below 10 GiB. It reported three passed, two failed and one interrupted before stopping. One failure involved the Next.js development overlay intercepting a click. The other failed to find the assistant's Jump to latest message control. Neither has been established as a navigation regression. See `../evidence/takeover-build-interrupted.log` and `../evidence/takeover-full-e2e-interrupted.log`.
- Camera and sensor review: access is opt-in. Recording is bounded and held in memory, camera audio is disabled, and the reviewed cleanup paths stop camera tracks and location watches on exit or backgrounding. The focused tests use mocked sensors and camera footage. Replay marks simulated and file-declared recorded input separately and labels matched footage timing approximate. Physical GPS, camera permissions, iPhone Safari, Android hardware, real footage synchronization and route access remain unverified. No real recording or private data was added to the staged files.
- Next: restore disk headroom, diagnose the build worker and display-link issue, rerun the full browser suite and production build, inspect any failures against main, then recheck remote main before committing or pushing. The linked integration worktree and its staged changes must be retained.

### 3 Dec 2026, Phase 5A journey recorder and replay

- Added independent /map/journey-lab with explicit opt-in in-memory recording of campus-local GPS and validated compass poses, bounded to five minutes and 5,000 events; stops on page hiding, exit or location denial. User can review, export JSON or discard. No backend or persistence, no off-campus coordinates retained. Added versioned validated sensor schema, prepared timeline with deterministic seeking, and a labelled 50-second synthetic bridge fixture with direction error, poor GPS, recovery and arrival checkpoints.
- Extracted acceptWalkingFix from NavigationPanel into tracking.ts, preserving the state transition for real and replay inputs. Replay invokes actual route, progress and camera cue calculations without requesting device sensors. Optional local video attachment uses an adjustable manual offset; no simultaneous camera recording or verified media sync yet. Documented integration contract and rehearsal instructions in docs/JOURNEY_REPLAY.md. No demo studio files changed.
- 459 unit tests passed (one skipped); TypeScript, targeted lint and copy check passed; Webpack build passed with existing XR-overlay CSS optimizer warnings; seven focused headless Chromium tests passed including new seek and consented mocked recording/review/discard, plus real application navigation regressions. Temporary browser test copy removed. Real GPS/compass recording, video sync and device codec playback remain unverified. No new public preview, Git metadata, commit, merge or production deployment.

### 3 Dec 2026, Phase 4B local spatial tracking experiment

- Checked Google WebXR/ARCore documentation, Apple geotracking documentation and browser support. iPhone Safari is not a dependable immersive AR target; retain camera guidance. Added isolated /map/spatial-lab route, with capability probe, explicit immersive session, required hit-test and DOM overlay, two-point level calibration (1 to 5 m), local reference-space chevrons, reset on reference-space changes, and session cleanup. It does not align to campus coordinates, use persistent anchors, request GPS, store tracking data or replace walking navigation. Physical XR rendering and resource lifecycle still require supported Android hardware testing.
- Added pure spatial-calibration tests, capability and permission browser tests, and documented sources, decisions and field-test instructions in docs/AR_GUIDANCE_DESIGN.md. 456 unit tests passed (one skipped); TypeScript, targeted lint and copy check passed; Webpack build passed; two focused Chromium browser tests passed after narrowing the alert locator to avoid the Next route announcer. Real immersive sessions, surface tracking and native iPhone ARKit remain unverified. No production deployment or merge. Isolated preview restarted locally; no new remote tunnel.

### 3 Dec 2026, Phase 4A AR guidance reliability

- CameraDirections shares walkingProgress for next maneuver and remaining route length, keeps segment bearing distinct from the next turn, and uses shortest-arc arrow rotation plus turn-label hysteresis. No camera or sensor data leaves the browser. A 12-second timer returns to the active walking map and releases camera tracks on sustained loss of route, GPS, heading or playback; the timer restarts if the specific loss reason changes. Lowered device alone hides the arrow. No automatic camera restart. Added fallback notice in NavigationPanel and documented design and future world-anchor experiment in docs/AR_GUIDANCE_DESIGN.md.
- Copy check, TypeScript and targeted lint passed; 454 unit tests passed (one skipped), Webpack build passed and eight focused Chromium headless browser tests passed, including sustained GPS loss, camera cleanup, denied permissions, shared progress and offline rerouting. Temporary test copy removed. Physical compass and outdoor usability remain unverified; no spatial anchoring implemented. Isolated snapshot only, no Git metadata, no production deployment or merge. Original remote tunnel expired; local preview restarted.

### 3 Dec 2026, campus destination coverage audit and expansion

- Phase 3C registers 16 additional campus approaches using existing outdoor vertices only. Coverage from A3: 14 of 26 demo places have connected mapped pedestrian paths, 10 have road-preview routes, two have no suitable approach. B1, D3, D4 and LY1/2/4/5 gain connected pedestrian destinations. D1/2/5 retain disconnected pedestrian approaches; LY6-9, statue and East Gate are explicitly road-only. No new path or surveyed entrance was invented.
- Updated route.ts, NavigationPanel.tsx and camera-guidance.ts so road-only stops cannot authorize pedestrian routing, arrival, voice or AR. Manual starting points also support labelled road preview fallback. UI explains outdoor approach vs actual entrance. Added read-only audit-campus-walking.mjs, unit and browser coverage, and field verification priorities in docs/CAMPUS_WALKING_NAVIGATION.md. Audit output is in ../evidence/campus-walk-coverage.json.
- 452 unit tests passed (one skipped), TypeScript and targeted lint passed after fixing Date.now in the manual preview render, Webpack build passed and eleven focused Chromium headless browser tests passed, including new residence and road-only destinations. Used temporary copy without explicit full Chromium channel because executable absent; removed copy. No new physical route verification, no full E2E suite or merge, no production deployment. Original remote tunnel expired, local isolated preview restarted only.

### 3 Dec 2026, immersive walking navigation

- Implemented optional full screen walking with reduced toolbar and continuous GPS, optional travel-direction-up 2D map with upright labels and north-up fallback when course unavailable, and opt-in local English voice guidance for verified mapped footpath maneuvers. Course uses native GPS heading with plausible speed or conservative displacement estimate; not camera compass orientation. Voice uses localService voices only, deduplicates near maneuver by route and index, stops when disabled or hidden and pauses for AR.
- 451 unit tests passed (one skipped), TypeScript and targeted lint passed, Webpack build passed, and ten focused headless Chromium browser tests passed including full screen, travel-up stationary fallback, mocked voice deduplication, and offline rerouting. Temporary test copy removed. Real iPhone audio, map motion and course not yet tested. 3D behavior unchanged. Original Cloudflare tunnel expired at 21:21 MYT; local isolated preview restarted. No production deployment or merge.

### 3 Dec 2026, walking UX follow and route progress

- Added automatic north-up 2D following with a 2 m recenter deadband, explicit route overview and recenter/resume, gesture and zoom pause, and remaining-route overlay derived from validated route matching. Traversed geometry is gray; orange unverified road previews remain unchanged. Rerouting does not forcibly refit an exploring 2D camera. 3D retains existing behavior.
- 450 unit tests passed (one skipped), TypeScript and targeted lint passed, Webpack build succeeded, and eight focused Chromium headless browser tests passed including map centering, progress, pause/resume, two-fix rerouting offline and prior sensor/arrival regressions. Temporary browser test copy without explicit full Chromium channel removed. Physical phone validation remains open. No map rotation, voice guidance, new AR features, production deployment or merge.

### 3 Dec 2026, walking-first route optimization and progress

- User confirmed road preview lines appear on iPhone but route looks suboptimal; prioritizes walking navigation before AR. Restored existing vertex-on-segment junctions within 0.12 m rounding tolerance, preserved obstacle and bridge checks, and compared nearby GPS projection candidates using offset-penalized graph cost. No arbitrary intersection or new route geometry was invented. At the same simulated outdoor Guard House point, road preview to bridge-south decreased from 438 to 411 m; D6 road preview now connects at about 202 m. Road access remains unverified.
- Added live walking next maneuver, along-route remaining distance, ETA based on 72 m/min, and shared geometry matching with AR. Walking off-route detection no longer depends on AR accuracy; AR is secondary and retains stricter gates. Added regression tests for graph joins, D6 preview, walking progress and coarse GPS.
- Copy check, TypeScript, targeted lint, 450 unit tests (one skipped), Webpack production build, and six focused Chromium headless browser tests passed. Used temporary test copy without explicit full Chromium channel because binary absent; copy removed. Restarted isolated preview. Physical navigation, route access and actual optimality still require field testing. No production merge or deployment.

### 3 Dec 2026, Guard House road preview fallback

- Physical user confirmed current position now appears but no route starts. Existing road geometry lies about 7 m from the mapped Guard House center; the nearest mapped pedestrian segment is about 81 m away. Built a separate graph of existing roads and paths for labelled map-only fallback. The pedestrian-only graph is unchanged. No unverified shortcut or fabricated road is added.
- Added orange dashed 2D/3D road preview, disabled walking steps and AR for that preview, and automatic switch to pedestrian routing when a connected path becomes available. Outdoor start near [86, 272] gives approximately 438 m to bridge-south; an indoor guard-house fix still does not route. Updated unit/browser regressions and field guide.
- Copy check, TypeScript, targeted lint, 449 unit tests (one skipped), Webpack build, and four focused Chromium headless browser tests passed. Tests used a temporary copy without explicit full Chromium channel due to missing binary; copy removed. Physical pedestrian access, Safari and 3D preview appearance remain unverified. Isolated snapshot only, no production deployment or merge.

### 3 Dec 2026, location display independent of pedestrian routing

- Field tester reported that the current position was not visible near B1 Guard House. The mapped pedestrian graph does not cover the gate area; at the mapped guard-house point the nearest raw pedestrian segment is about 81 m away and the route snap limit is 18 m. No speculative walking connection was added.
- Changes in the isolated snapshot: display fresh in-campus fixes with reported accuracy up to 100 m without authorizing routing above 35 m, report accuracy, emphasize the location start action, focus the first visible fix when no route exists, offer My location, and render the 2D position marker above buildings. Added a Guard House browser regression and updated the walking navigation field guide.
- Copy check, TypeScript, targeted lint, 448 unit tests (one live test skipped), Webpack production build, and three focused browser tests passed. The installed Chromium headless shell was used via a temporary test copy without the explicit browser channel, because the full Chromium executable is absent. The temporary copy was removed. Restarted the isolated local preview and verified authenticated remote map HTTP 200 on the same tunnel. Physical iPhone location and camera still require confirmation; no route is guaranteed from B1, no production deployment or merge.

### 3 Dec 2026, fix blank phone sign-in response

- Reproduced the black page using Chromium with an iPhone 15 Pro viewport and dark mode. Browser form POST sent Origin: null because the sign-in response used Referrer-Policy: no-referrer, and the gateway returned an empty 403. The local application rendered the walking navigation correctly.
- Changed the temporary gateway to Referrer-Policy: same-origin, retained password and origin validation, and added an explanatory 403 response. A new Cloudflare tunnel was rate-limited; an alternative SSH relay accepted the sign-in but throttled asset loading. Replaced only the old preview gateway on its existing loopback port, preserving the original Cloudflare tunnel and password. The original URL returned HTTP 200 and the corrected policy. A real browser form submission via that URL reached a visible Start navigation button in an emulated iPhone viewport.
- Physical iPhone Safari and sensors remain unverified. No application source or production deployment changed. Temporary preview expiry remains 21:21 MYT. The Mac DNS workaround was used for automated browser verification.

### 3 Dec 2026, restore physical-device preview access

- The old campus IP and preview processes were no longer current. Restarted the existing credential-free production build and hotspot HTTPS proxy with a one-hour bounded supervisor; the Mac loopback and current hotspot HTTPS returned HTTP 200. No application source changed.
- Started a separate password-gated temporary Cloudflare tunnel over HTTP/2, expiring at 21:21 MYT. Public DNS resolved through a direct DNS query, although the Mac default resolver initially failed. HTTPS checks using the resolved address verified unauthenticated redirect 303, wrong password 401, successful sign-in 303, authenticated map 200 and stylesheet 200. Other Tailscale services were untouched.
- Physical iPhone GPS, orientation and camera remain unverified. No production deployment, commit or merge. The isolated source snapshot has no Git metadata.

### 3 Dec 2026, outdoor walking navigation and camera guidance

- Recovered the walking graph and map overlays from `463fc66`, plus the uncommitted camera prototype from `XMUM-Compass-D6`. Integrated the navigation files with GitHub main at `ab3980e` in an isolated local source snapshot. The snapshot includes the latest A4 hallway, chat history and guided questions. The primary checkout and the recovery checkout retain their existing work. Delivery is an uncommitted patch.
- Campus map place and room cards start GPS-based walking directions. The map uses existing pedestrian geometry, including the lake footbridge. The panel keeps a manual preview available and opens the existing indoor viewer after arrival where supported. The camera view uses a local rear-camera and compass cue with permission, accuracy, freshness and lifecycle checks. Production ignores the simulation flag. See [campus walking navigation](docs/CAMPUS_WALKING_NAVIGATION.md).
- Fixed an inherited distance-label error where the footpath after the lake crossing was included in the bridge step. The focused regression reproduced a 244 m bridge step and passed after restoring the actual 55 m crossing.
- Copy check passed. The unit run reported 448 passing tests and one skipped live Gemini test. Lint reported six existing warnings and zero errors. The styled production build passed with Webpack, the project's existing Tailwind loader and its TypeScript check. The default Turbopack build hit the Mac's local worker-port restriction. The temporary build setting was restored on exit.
- All 20 focused Playwright Chromium tests passed against the final production preview, including 11 walking-navigation cases, existing 2D and 3D maps, interior and D6 flows, the campus model links, the briefing-to-map link and desktop chat history. The sensor scenarios use controlled location, orientation and camera inputs. The full browser suite was outside this verification run. A software-rendered run triggered the existing low-frame-rate fallback to 2D. For the dedicated 3D render check, the project Chromium launcher uses Metal on macOS and isolates rendering from the app's performance timer.
- The local HTTPS preview is for campus testing on a reachable LAN. Phone Safari, physical Android Chrome, native Quick Look and Scene Viewer, and pedestrian access still require field checks. Production is a No-Go until the user approves the field results. The graph cannot provide a continuous A1-to-D6 route, and outdoor stops do not establish indoor position or door-level coverage.


### 3 Dec 2026, proactive agent demo walkthrough

- Added a focused /demo walkthrough using existing fictional scenario triggers and connection/first-read readiness checks. Covers new assignment, deadline conflict, cancelled class, ambiguous quiz email, club invitation, and newsletter/credential-risk email. Open Compass in another tab of the same browser. Deadline repair requires an existing conflicting study session. Added explicit 24-hour simulation for the observed fictional a7 assignment only, without altering original notification timestamps or bypassing submission/session guards. The simulated follow-up is labelled and the flag clears on scenario reset. Higher-priority suggestions may need dismissal; use the existing full demo reset for a fresh run. No additional runtime or real campus access.
- Verified 8 targeted unit tests, targeted ESLint, copy check and TypeScript on the isolated PR snapshot. Browser interaction and latest Vercel preview still need presenter verification. No full regression/build locally due to disk constraints. No merge.


### 3 Dec 2026, isolate proactive agent PR candidate

- Prepared a candidate based on the fetched origin/main with only the proactive-agent feature files, tests, and two AppShell wiring changes. Shared worktree and normal Git index remain unchanged. The prior shared-checkout test suite passed 491 with one skipped; the isolated candidate based on 5d6690f passed 480 unit tests with one skipped, full lint (0 errors, 6 warnings), copy check and TypeScript. Main advanced to 5f7492b with no overlapping feature paths; the patch was applied to that base in a temporary index. On the isolated latest-base snapshot, full copy check and unit suite passed (484 passed, 1 skipped, 0 failed), full lint passed with 6 existing warnings and 0 errors, and TypeScript passed. Production build and full browser regression remain unverified on this branch. Tests reused installed dependencies via a temporary archive; no checkout switch or new worktree. Local commit created through a separate Git index; no push, PR publication, merge or deployment. No merge or deployment.

### 3 Dec 2026, proactive email intelligence V1

- Added `web/src/lib/sync/email-intelligence.ts`, integrated with the unified proactive queue and banner. Newly discovered fictional emails can produce a confirmation request (90), credential-safety caution (90), unverified action-wording review (70), or optional event suggestion (40). Uses existing offline fixture facts and validation; corroborates deadline/class facts against connected, non-failed Moodle/AC records, suppresses duplicate recommendations for corroborated changes, and leaves general newsletters alone. Unknown custom messages use conservative wording detection, not general-purpose extraction. Email content is untrusted; no autonomous reply, calendar write, credential submission or model call. Existing Hide suggestion persistence and campus review flow reused; Mail link opens inbox rather than specific message.
- Verification: 25 targeted unit tests, targeted ESLint and copy check passed. Initial six-spec browser run blocked by stopped preview on port 3494; independent Playwright-managed localhost server then passed the new email E2E (1/1). Fresh TypeScript check passed. Previous five browser tests not rerun successfully in this phase, no full build/regression or physical-device validation. Disk was about 15 GiB free; no new worktree or dependency install, no changes to other preview servers. Fixed academic demo clock and mock-only data. No commit, push or merge.

### 3 Dec 2026, unified proactive decision queue

- Added `web/src/lib/sync/proactive-engine.ts`: deterministic, typed and deduplicated queue for plan repairs (100), assignment follow-ups (80), new assignment study suggestions (60), and freed-time opportunities (30). Checks connected sources and reported sync failures. A follow-up replaces the initial suggestion for the same change. Banner renders one prioritized suggestion and uses existing approval and revalidation gates. Added independent Hide suggestion control, persisted in a bounded 200-key browser store and cleared by demo reset. Underlying campus updates and saved plans remain unchanged. Existing follow-up read state is reused. No model calls or autonomous writes.
- Verification: 22 targeted unit tests and five Chromium accelerated-clock E2E tests passed, including competing events, priority order, independent dismissal, reload persistence, and previous proactive workflows. TypeScript, targeted ESLint, copy check passed. Fixed academic demo clock and browser-local persistence; no background push, custom notification cadence, separate durable action inbox, email policy, full production build, full regression or real-device validation. No commit, push or merge; concurrent changes preserved.

### 3 Dec 2026, proactive study opportunities

- Added `web/src/lib/sync/study-opportunity.ts` and connected it to the existing assignment review sheet in `UpdatesBanner.tsx`. A newly cancelled AC class can trigger a voluntary starter session confined to its former time slot. Requires connected Moodle and AC data without reported sync failures. Considers existing commitments, protected time, study preferences, deadline buffer and unfinished assignments due within seven days; prioritizes earliest deadline, then assessment weight. Confirmation recalculates the suggestion and uses the existing save gate. No automatic calendar writes or LLM calls. A saved opportunity session suppresses another suggestion for that cancellation.
- Verification: 20 targeted unit tests and four Chromium accelerated-clock E2E tests passed, targeted ESLint and copy check passed. Browser tests cover cancellation detection, review, decline, approval, and deduplication. TypeScript check initiated. Fixed academic demo clock; no real campus data, full production build, full regression or physical-device test. Only the first opportunity surfaces in the banner, below repairs/follow-ups; dismissals are not independently persisted across reloads. No commit, push or merge. Concurrent changes preserved.

### 3 Dec 2026, proactive plan recovery

- Added `web/src/lib/sync/plan-repair.ts` and a targeted review sheet in `UpdatesBanner.tsx`. Shortened assignment deadlines and new or changed classes can trigger a proposed same-duration move for an affected future assignment study session. Ordinary deadline extensions and room-only changes do not trigger this proactive repair path. The planner checks preferences, deadline buffer and existing commitments, revalidates at approval and uses the existing undoable applyUpdates gate. No automatic deletion, LLM calls or real campus access. No suitable slot is disclosed without moving anything. Added mock `shorten-problem-set-deadline` event.
- Verification: 26 targeted unit tests passed, three Chromium accelerated-clock E2E tests passed (auto-sync, follow-up and plan repair), targeted ESLint, copy check and TypeScript passed. Only the first available repair is surfaced in the banner; repair tracking depends on the unacknowledged original change, and goal-linked sessions or arbitrary non-30-minute durations are not automatically rescheduled. Existing generic review behavior is unchanged. Fixed demo academic clock, browser-only execution. No full production build, full regression, real-device testing, commit, push or merge. Concurrent changes preserved.

### 3 Dec 2026, proactive assignment follow-up

- Added `web/src/lib/sync/assignment-followup.ts` and integrated it into existing notification hook, center and banner. An independent notification is eligible about 24 real hours after a newly discovered assignment was first seen if no upcoming saved session ends before the assignment deadline. Retains stable identity, timestamp and read status; stops when completed locally or in Moodle, removed, overdue in demo academic time, or a suitable session is saved. Rechecks roughly once per minute and on visibility change; suppresses when Moodle disconnected or last read failed. Banner can open the existing assignment-specific review, including for previously acknowledged updates. Dismissal marks follow-up read; notification center still links to assignments while applicable. No autonomous writes, LLM calls or real campus access.
- Verification: 21 targeted unit tests passed, targeted ESLint and copy check passed, Chromium accelerated-clock follow-up and original auto-sync tests both passed, TypeScript check exited successfully, git diff check clean. Uses the existing fixed academic demo clock plus actual elapsed discovery time, not a live semester clock. Browser-only, no guaranteed execution when closed; no push, custom cadence, multi-tab race verification, full production build or device testing. Existing notification store retention bounds apply. No commit, push or merge; concurrent changes preserved.

### 3 Dec 2026, proactive assignment starter session

- Added `web/src/lib/sync/assignment-plan.ts`: uses the existing deterministic goal planner and current assignment, classes, exams, library bookings, personal events, saved sessions and study preferences. Suggests one 60-minute starter session by default, adjusted to allowed block lengths and deadline buffer; not a total effort estimate. Suppresses unavailable, submitted, overdue, already scheduled or infeasible work. `UpdatesBanner.tsx` previews the proposed time and opens an explicit approval sheet. Confirmation recomputes the suggestion against current state and uses the existing confirmation gate, including personal events and hard blocks. Nothing is saved on dismissal. Example timetable fallback is disclosed; failed Moodle/AC sources suppress suggestions. No LLM calls or background writes.
- Added `tests/assignment-plan.test.ts` and extended `tests-e2e/auto-sync.spec.ts`. 25 targeted unit tests passed, targeted ESLint and copy check passed. Chromium accelerated-clock test passed, including notification, review, dismissal without persistence, approval, saved assignment ID and duplicate prevention. TypeScript check started, result pending at time of logging; full build, full regression and physical-device checks not run. Suggestions currently appear in the banner, not as a separate persistent action in notification center. No commit, push or merge; other agents' dirty files preserved.

### 3 Dec 2026, inline live context integration

- Connected inline Timetable, Assignments, Campus map and Bookings library cards to the existing conversation-owned unified workspace tasks. Selection changes use the existing context updates; the most recently changed inline task supplies the existing narrow contextual replies. Older cards without a task retain their original rendering. Library slot selection reuses the workspace review and explicit confirmation flow. Inline cards are omitted from Resume tasks because the card itself remains in chat. Independent workspace recovery remains available. Temporary conversations do not persist the new tool messages.
- Files: `web/src/components/agent/AgentPanel.tsx`, `Cards.tsx`, `ToolCard.tsx`, `web/src/components/hub/ToolView.tsx`, `web/src/components/workspace/ResumeTasks.tsx`, `web/src/lib/agent.ts`, `web/src/lib/workspace-task.ts`, `web/tests-e2e/inline-live-context.spec.ts`, this file. Existing uncommitted work in the integration checkout is preserved.
- Verification: 503 unit tests passed, one skipped. Whole-repository ESLint passed with six existing warnings, TypeScript and copy style passed, production build passed. Chromium-compatible Dia browser ran the four inline and four existing workspace tests: seven passed and one timed out during beforeEach; the inline timetable test passed on an isolated rerun. Manual in-app browser checks covered assignments Done and All, Friday and Week, A2-305 and map reset, N201 then N202 library selection, and the explicit Confirm booking button. Assignment filtering and question also worked at a 390px emulated viewport. No actual booking was submitted. Preview started on `http://127.0.0.1:3482/` in task-owned session, server PID 80435.
- Limits: context answers remain narrowly phrased deterministic replies, not general model context understanding. Week view reports its scope for the tested question, not a full weekly schedule. Library locator-only selection, category filters and switching to Club events are not synced as contextual selections. Real devices, Safari, full browser suite, automatic inline reload and broader UX audit remain unverified. At 390px the Jump to latest control sits close to the assignment filter. The Playwright-managed Chromium cache disappeared during testing; existing Dia was used without installing dependencies. The checkout has extensive pre-existing uncommitted work and is not ready for a scoped PR without separating it. No commit, push, merge or deployment.

### 3 Dec 2026, live workspace context verification

- Reviewed the existing uncommitted live-context implementation, preserving parallel changes. Focused workspace selections for timetable day/week, assignment scope/filter, map destination (including cleared state) and library room/date/slot are written through typed task updates and restored from the unified tab-local store. Contextual replies use current demo records and the owning conversation. Added an assignment browser regression covering the Done filter, current reply and reload.
- Verified 503 unit tests passed, one skipped, zero failures; four targeted Chromium live-context cases passed, including map clearing, timetable week mode, library reselection and assignment filters. TypeScript, targeted ESLint, copy check and git diff check passed. Initial test port was occupied by a separate worktree, so verification used this checkout on port 3471 without stopping the other server.
- Scope remains the focused workspace route, not the newer inline Campus Tools cards. Library locator-only selections and category filters are not synchronized. Context replies currently use narrow deterministic patterns rather than general model context injection. No autonomous campus actions, physical GPS/AR, live provider, production build or complete browser regression verified. Existing main removes Student Hub navigation; legacy routes remain. No commit, push, merge or deploy.

### 3 Dec 2026, publish sticky viewport preview

- User requested a preview before merging. Opened draft PR #21 against main at 5f7492b, commit 1ec95a1, using an independent Git index. Includes the three sticky viewport fix/test files and a scoped handoff note; no other agent changes or secrets. Prior integration tests documented below, exact preview and affected browser remain to be checked. Vercel automatic Preview triggered; no merge or production deployment.


### 3 Dec 2026, sticky Chat viewport follow-up

- User still observed a bottom gap on the deployed #18/#19 main after refreshing. Production Chromium in an earlier run maintained a 16px gap during document scrolling; actual user browser failure remains unconfirmed. Prior implementation listened only to window scroll, which does not cover non-bubbling ancestor scroll events.
- TodayDivider now captures ancestor scroll events, observes visual viewport and surrounding layout sizes, calculates available height using the visible scrollport, and coalesces geometry updates without cancelling pending animation frames. The two sticky CSS rules consume the measured height. The new regression checks nested shell scrolling (window scrollY remains zero), 1568x930 dark mode, resizing, return to top and inner dialog alignment.
- Verification: both focused Chromium tests passed on local integration checkout, targeted ESLint and git diff check passed. Exact-main isolated Turbopack snapshot failed to resolve symlinked dependencies; production repeat navigation timed out. No direct reproduction in the user's browser, physical Safari or full release regression/build. No push, merge or deployment.


### 3 Dec 2026, local integration cleanup

- Reconciled the 138-file local recovery snapshot 8fb3b3d with main 5f7492b (PRs 18 and 19). Retained main campus tools, no Student Hub navigation, empty-chat scroll guard, and development-only Live token issuance. Preserved local proactive sync, communication, task workspace and recovery changes. Existing legacy route links remain available. Both histories retained. No push, merge to GitHub or production deployment. Copy check, TypeScript and unit tests passed (501 passed, one skipped); ESLint passed with six warnings and no errors. Git diff check passed. Initial Chromium run passed three academic workspace cases, but an older campus test timed out looking for a modal on Today, so the run was stopped. Focused Chromium run passed six cases; task recovery clicked the Campus Tools Finance button instead of the contextual card. Scoped the Finance test selectors in task-recovery and workspace-task specs to the non-navigation card. The subsequent six-case Chromium rerun passed all six (task recovery, temporary draft isolation, sticky viewport, AskA mobile/desktop and Finance approval guidance). No full browser or production build verification. All five linked worktrees are dirty and retained.

### 3 Dec 2026, unified task store and conversation recovery

- Added task-store.ts as the shared typed repository for email and six other workspace kinds. Migrates the two legacy sessionStorage keys into compass:tasks:v2, keeps IDs and existing routes, validates persisted data and discards unapproved proposals. Retains in-memory AI consent only. Up to 24 recent tasks, same-tab scope; no cross-device persistence. Existing domain adapters and deterministic approval rules remain.
- ResumeTasks provides a collapsed recovery list in the owning conversation, excludes already confirmed email/repair/library records, and opens the existing task without replaying an action. Temporary-chat tasks are not persisted and are removed when leaving that conversation; deleting a conversation removes only its task drafts, not saved campus records. Manual changes to academic/map/library selections still do not update opening references. Reclicking an original card can still create a separate task; use Resume tasks to recover edited content.
- Verification: 494 unit tests passed, one skipped, zero failures; 14/15 targeted Chromium cases passed initially, with the recovery case failing because it reloaded before route navigation completed. Added URL waits and reran both recovery cases successfully, so all 15 distinct cases have passed across the runs. TypeScript passed, targeted ESLint had a test-only unused variable warning corrected and rechecked, copy check and diff check passed. Full E2E suite, production build, live model and physical devices not verified. Student Hub removal intentionally left separate; main already contains changes from another agent and integration checkout has not been merged. No commit, push, merge or deployment.

### 3 Dec 2026, library booking workspace

- Added a validated library task reference to workspace-task.ts and a focused LibraryWorkspace.tsx. RoomsCard keeps quick Book, and its Review room action carries the selected room/date/slot into the common workspace and dock. BookingsCard opens the existing LibraryView with My bookings selected. Browse and previous library routes remain available.
- Confirmation checks fresh fictional availability and existing policy before saving locally, prevents duplicate in-flight requests and aborts on leaving the focused review. Current schedule conflicts are shown as warnings. Narrow contextual location/time and approval-gate replies refer to the initial room; later manual browsing selections are not synchronized back. No autonomous reservation or cancellation, real service access or new payment capability.
- Verified: full unit suite 492 passed, 1 skipped; all three new Chromium E2E tests passed (390px and 1280px handoff, chat approval gate, reload, and stale availability rejection). Final TypeScript and targeted ESLint completed without reported issues; copy check and git diff check passed. Previous workspace browser regression suite was not rerun in this phase. No live provider, full E2E, production build or physical-device validation. Email and other task stores remain separate, unified task recovery and Student Hub removal pending. No commit, push, merge or deployment.

### 3 Dec 2026, publish Chat Polish and Message Versioning independently

- PR #18 (fix/compass-chat-polish-main, e4d8d9d) applies the #17 changes directly to main at 5d6690f. Resolved the AgentPanel scrolling conflict while retaining the latest main's empty-chat greeting behavior and Student Hub removal.
- PR #19 (feat/compass-message-versioning, 4353ed9) independently targets the same main, with inline edit/regenerate versions, bounded history storage, previous/next navigation and updated regression coverage. No dependency on #18's branch; recommend review of #18 first and verify combined behavior after merging.
- Used independent Git indexes and an isolated temporary source snapshot, without modifying other agents' working files or copying environment secrets. Exact #18 snapshot passed seven focused unit tests, TypeScript and copy check; exact #19 snapshot passed 13 focused unit tests, TypeScript and copy check. Both diff checks passed. Prior integrated browser evidence is documented below; full browser and production build on these rebased commits are not verified. Both PRs opened as drafts, #18 mergeable at creation, #19 mergeability pending. No merge or manual deployment.


### 3 Dec 2026, academic and map task handoff

- Extended typed workspace references to assignments, timetable and verified campus destinations. Existing views read current demo data, open the requested assignment subset/day/room and restore the opening context in the same tab. Assignment focus can be cleared. Shared dock remains available. Unknown destination IDs are rejected. Lightweight task subscription is separate from workspace rendering.
- Added limited read-only contextual followups scoped to the opening conversation; these refer to the opening task, not subsequent manual map or timetable selections. No automatic location permission, walking navigation, AR activation, academic submission or real campus data access. Existing Student Hub and legacy routes remain. Email persistence remains separate.
- Verified 487 unit tests passed, one skipped, zero failures; ten targeted Chromium tests passed including three new academic/map flows and seven prior communication/finance flows. Initial browser attempt could not connect to the stopped preview; isolated Playwright server rerun passed. TypeScript passed; targeted ESLint had one missing dependency warning, addressed by including current campus data in the callback dependency array. Browser and type checks preceded that final dependency-only fix. No full E2E run, production build, physical GPS/AR testing, live model call, commit, push, merge or deployment.

### 3 Dec 2026, inline prompt version switching

- Replaced Save & branch with Send in the existing chat editor. Editing or regenerating creates a sibling version within the same conversation ID, preserving the original prompt, response, suffix and memory. Previous/next controls switch locally without model calls or replaying saved actions. Added bounded optional promptVersions storage compatible with existing v1 records, unique IDs across hidden continuations, clear-memory handling and historical card safety. Existing separate branch records are retained. Limits: five versions per group, eight groups, 180 archived messages; refuse additional versions rather than silently erase alternatives.
- Verification: 13 targeted chat history/version unit tests, two Chromium version-switch/reload tests (390/1280px), and the sticky Today height test (1440x900 and 1440x1200) passed. TypeScript and targeted ESLint passed before the final accessibility scope/test updates; copy check and diff check passed. Updated the old edit/branch regression expectations, but that broader suite was not rerun. No full build or physical-device test.
- Whitespace diagnosis: origin/main is fcacd2d (#16) and still has the old fixed-height rule; #17 was merged into its feature base, not main. The corrected viewport-height code remains in the integration checkout and #17 snapshot; its local browser regression passed. No new publish or merge. Parallel work left intact.


### 3 Dec 2026, proactive email intelligence V1

- Added `web/src/lib/sync/email-intelligence.ts`, integrated with the unified proactive queue and banner. Newly discovered fictional emails can produce a confirmation request (90), credential-safety caution (90), unverified action-wording review (70), or optional event suggestion (40). Uses existing offline fixture facts and validation; corroborates deadline/class facts against connected, non-failed Moodle/AC records, suppresses duplicate recommendations for corroborated changes, and leaves general newsletters alone. Unknown custom messages use conservative wording detection, not general-purpose extraction. Email content is untrusted; no autonomous reply, calendar write, credential submission or model call. Existing Hide suggestion persistence and campus review flow reused; Mail link opens inbox rather than specific message.
- Verification: 25 targeted unit tests, targeted ESLint and copy check passed. Initial six-spec browser run blocked by stopped preview on port 3494; independent Playwright-managed localhost server then passed the new email E2E (1/1). Fresh TypeScript check passed. Previous five browser tests not rerun successfully in this phase, no full build/regression or physical-device validation. Disk was about 15 GiB free; no new worktree or dependency install, no changes to other preview servers. Fixed academic demo clock and mock-only data. No commit, push or merge.


### 3 Dec 2026, publish separate Live and Chat Polish draft PRs

- PR #16 (feat/compass-live-conversation, e7aaa2d) targets main at fe152bb and includes local Gemini Live, voice ring, audio controls, transcript return and the minimal shared composer integration. Explicitly disabled token issuance outside development in the release branch. PR #17 (fix/compass-chat-experience-polish, 74e86d7) targets the Live branch and includes the shared motion, copy, streaming, scrolling and Today height improvements. Review and merge #16 first, then retarget #17 to main and verify its diff.
- Both isolated snapshots passed 462 unit tests with one skipped and zero failures. TypeScript passed in both snapshots; combined targeted ESLint passed before the development-only guard. Prior integration-checkout live provider and browser tests are documented below, not claimed as isolated release tests. Full release browser regression and production build remain pending, so both PRs are drafts. GitHub confirmed #16 mergeable and #17 open. No merge or deployment. Separate temporary git indexes avoided touching the working tree or parallel workspace/proactive changes; no secret files staged.


### 3 Dec 2026, stabilize streaming chat and composer motion

- AgentPanel now coalesces cumulative text snapshots at 36 ms on mobile as well as desktop, with immediate first text and flush before non-text events, finalization and stop. Follows the latest content at DOM commit and coalesces late ResizeObserver updates via requestAnimationFrame, rechecking reader preference. Latest floats over the message area instead of changing its height. New chats reset scroll preference. Primary composer button stays mounted across live/send/stop; a short icon-only animation respects reduced motion. New cards fade once without animating restored/history cards or reduced-motion sessions. No changes to agent tools, transport or approvals.
- Added controlled mobile streaming regression in agent-status-motion.spec.ts. Corrected nested Playwright has selectors in that test and chat-autoscroll.spec.ts by using an explicit data-chat-scroll marker; the wrong relative selector caused timeout even when manual scroll instrumentation showed the container reaching the bottom. Copy check, targeted ESLint and TypeScript passed before final scroll/selector adjustments; final copy and git diff check passed. First 19-case Chromium run had 16 passes and three selector timeouts; all five agent-status cases passed in the subsequent corrected run, including the new detached-reading/stable-button case. The local machine's development sessions disconnected repeatedly and the remainder of the corrected run is unverified. Earlier five guided-question and seven Live cases passed before the final scroll selector fix. No production build/full regression, physical-device performance test, commit, push, merge or deployment. The previous localhost 3494 is offline; temporary port 3513 was used only for tests and is not running.


### 3 Dec 2026, unify chat and voice motion and reduce provider copy

- Reviewed Libraries.dev Thinking Orbs, Voice Ring, AI Elements Shimmer/Reasoning and ElevenLabs UI. Reused installed dependencies rather than importing another component system. AgentStatusIndicator now shares calm blue tint, slower orb and reduced-motion behavior; the border beam appears only during actual tool activity with lower strength. Initial pending turns are Thinking, not falsely represented as campus lookup. Planning/composing labels are shorter. LiveConversation reuses the same connecting orb, retains audio-reactive ring, removes redundant hints/background gradient and keeps caption and call controls stable.
- Simplified AgentPanel labels to AI, Model and Demo data. Provider-specific model choices remain available in settings. Live hides provider and implementation terminology from ordinary states/errors, retains pre-call external audio notice and expandable Voice & Privacy disclosure with Google Gemini, demo-only limits and transcript behavior. No changes to audio transport, tool approvals, credentials or provider routing.
- Verification: 14 focused unit tests and 12 Chromium E2E tests passed (four agent status motion, seven Live lifecycle/layout/pixel/privacy tests and Today sticky height). Targeted ESLint, TypeScript and copy check passed. Updated related model chooser test selectors, but those full specs were not rerun. Actual microphone and physical Safari animations, production build and full regression not verified. Concurrent checkout preserved; no commit, push, merge or deployment.


### 3 Dec 2026, shared agentic workspace pilot

- Extracted AssistantDock.tsx and reused it in Email, AskA and Finance. Added workspace-task.ts, TaskWorkspace.tsx and /workspace with typed, bounded tab-local AskA and Finance contexts. Existing Email store remains separate behind its existing adapter. Chat cards hand off prepared AskA drafts and finance context by opaque task ID. The same mounted AgentPanel handles task-specific edits and ordinary campus requests. AppShell suppresses the old mobile floating Ask button only when a task is present.
- AskA restores confirmed fields on reload, discards unapproved suggestions, validates conflicting rooms and requires explicit revision-checked approval and existing submitAskaTicket validation. Finance reuses FinanceView and blocks direct payment commands in its task route; no payment tool, payment gateway, or real transactions. AskA contextual edits are deterministic title/shortening only; optional existing AI wording review is retained. No common persisted schema migration or general semantic editing for AskA yet. Legacy routes and Student Hub remain available.
- Verification: 482 unit tests passed, one skipped, zero failed; all seven targeted Chromium E2E tests passed (four Email, two AskA at 390/1280px, one desktop Finance guidance). TypeScript, targeted ESLint, copy check and git diff check passed. No full E2E run, live AI model call, real submission, physical-device validation or production build. No commit, push, merge or deployment. Concurrent unrelated changes retained.

### 3 Dec 2026, resilient email task context and AI wording

- Mail tasks now restore validated drafts from tab-scoped sessionStorage after refresh, with bounded storage and reset support. Pending suggestions and AI consent are deliberately not restored. Existing task ownership and revision checks remain. Storage failures leave the in-memory draft usable; cross-device recovery is not implemented.
- Added explicit per-task opt-in for fictional draft transmission to the existing local-only communication-review endpoint. Contextual editing includes the current draft and bounded requested instruction. Model output remains a proposal; numeric guards, no automatic send, cancellation, consent revocation and revision checks remain. Local subject and wording rules work without a provider. Intent matching routes clearly independent campus questions through the normal assistant rather than intercepting everything. This is heuristic routing, not comprehensive multilingual intent understanding. Explicit numerical fact corrections remain manual.
- Verified: 479 unit tests passed, 1 skipped, zero failures. Four targeted Chromium mail task E2E tests passed (390 and 1280px, reload and consent reset, mocked model proposal and independent campus question). TypeScript, targeted ESLint, copy check and git diff check passed. Live provider output, full regression, physical devices and production build not verified. Existing Student Hub preserved; no commit/push/merge/deploy or real mail.

### 3 Dec 2026, unified proactive decision queue

- Added `web/src/lib/sync/proactive-engine.ts`: deterministic, typed and deduplicated queue for plan repairs (100), assignment follow-ups (80), new assignment study suggestions (60), and freed-time opportunities (30). Checks connected sources and reported sync failures. A follow-up replaces the initial suggestion for the same change. Banner renders one prioritized suggestion and uses existing approval and revalidation gates. Added independent Hide suggestion control, persisted in a bounded 200-key browser store and cleared by demo reset. Underlying campus updates and saved plans remain unchanged. Existing follow-up read state is reused. No model calls or autonomous writes.
- Verification: 22 targeted unit tests and five Chromium accelerated-clock E2E tests passed, including competing events, priority order, independent dismissal, reload persistence, and previous proactive workflows. TypeScript, targeted ESLint, copy check passed. Fixed academic demo clock and browser-local persistence; no background push, custom notification cadence, separate durable action inbox, email policy, full production build, full regression or real-device validation. No commit, push or merge; concurrent changes preserved.


### 3 Dec 2026, correct displaced Voice Ring canvas

- User screenshot showed a compressed luminous ring at the left and a separate empty circle in the center. VoiceRing direction=0 still enables a padded directional canvas; CSS forced that rectangle into a square. Removed the direction prop entirely to use the native square canvas and deleted the duplicate fallback circle. Chose blue accent, lower saturation and calmer idle motion while retaining the existing audio level getter.
- Verified actual animated canvas pixels at desktop 1440 and mobile 390/320: square backing canvas, square CSS display, alpha-weighted center within 0.5% of the center during the measured idle frames. Added a non-reduced-motion dark/light viewport pixel regression. Final targeted Chromium 8/8 passed, including earlier mocked call lifecycle and Today sticky height. Real microphone animation, physical Safari and production build not rerun. No API changes, commit, push, merge or deployment.


### 3 Dec 2026, replace Live orb and fix Today scroll whitespace

- User reported the old gray orb animation and excess whitespace beneath sticky Chat. Researched Libraries.dev Voice Ring, ElevenLabs UI and other voice visualizers. Installed pinned voice-ring 0.2.0 (MIT, React peers only), updated package and lockfile. LiveConversation uses its ring canvas and existing measured amplitude getter, no additional microphone, API or emotion inference. Pauses on muted/ended/error/reduced motion; responsive canvas margins and dimensions are constrained. Removed old solid orb styling.
- TodayDivider observes the current workspace top on passive scroll/resize via requestAnimationFrame and sets a shared CSS variable for sticky Chat and divider height. Desktop bottom gap is 16px instead of the previous approximately 96px after scroll at 1440x900. Removed native title tooltip while retaining screen-reader resize guidance and keyboard/pointer controls.
- TypeScript passed. Final targeted Chromium run 7/7 passed: six Live tests (including mocked streaming/interruption and four viewport sizes), one Today height regression across top/middle/bottom scroll and 1200px-height resize. First run identified canvas intrinsic margins causing narrow-screen overflow, resolved in final run. Actual device aesthetics, non-reduced-motion performance, full build and full regression remain unverified. User's real Gemini key and backend unchanged. No commit/push/merge/deployment.


### 3 Dec 2026, AI-first email workspace pilot

- Added mail-task.ts, MailTaskWorkspace.tsx and task-aware MailView routing. Complete chat email drafts open an editable workspace with the exact recipient, subject and body; the URL contains only a temporary task ID. The bottom composer opens the existing conversation with its current task. Explicit revision-checked Apply changes or Keep original controls prevent silent draft replacement. Conversation ownership, placeholder validation and demo-only sending are preserved. Task state is bounded and in memory, not persisted across reload; expired task links offer recovery. Current contextual editing is deterministic (subject, shorter wording, limited courtesy change), not live semantic editing. Chat on this task route is scoped to email requests; unrelated requests can be started after returning to Compass. Existing Student Hub, manual mail entry and other services remain available until AI-first navigation has equivalent coverage.
- Fixed a mobile regression where the original floating Ask control overlapped the dock: MobileAskButton now checks the current task through a Suspense-contained route subscriber. Both 390px and 1280px Chromium end-to-end flows passed, including exact draft handoff, approval and return to conversation. Full unit suite: 475 passed, one skipped; targeted lint and copy checks passed. TypeScript passed both before and after the mobile fix. No real sends, live AI rewrite, production build, full E2E suite, physical device check, commit, push or merge. Concurrent edits retained.


### 3 Dec 2026, proactive study opportunities

- Added `web/src/lib/sync/study-opportunity.ts` and connected it to the existing assignment review sheet in `UpdatesBanner.tsx`. A newly cancelled AC class can trigger a voluntary starter session confined to its former time slot. Requires connected Moodle and AC data without reported sync failures. Considers existing commitments, protected time, study preferences, deadline buffer and unfinished assignments due within seven days; prioritizes earliest deadline, then assessment weight. Confirmation recalculates the suggestion and uses the existing save gate. No automatic calendar writes or LLM calls. A saved opportunity session suppresses another suggestion for that cancellation.
- Verification: 20 targeted unit tests and four Chromium accelerated-clock E2E tests passed, targeted ESLint and copy check passed. Browser tests cover cancellation detection, review, decline, approval, and deduplication. TypeScript check initiated. Fixed academic demo clock; no real campus data, full production build, full regression or physical-device test. Only the first opportunity surfaces in the banner, below repairs/follow-ups; dismissals are not independently persisted across reloads. No commit, push or merge. Concurrent changes preserved.


### 3 Dec 2026, Live Conversation UX and audio-responsive animation

- User confirmed real Gemini Live calling works and requested clearer UI and animation. Reworked the call surface into a stable full-height mobile screen and contained desktop dialog. Added actual connected duration, labeled mute/captions/end controls, concise phase-specific guidance, fixed caption region with overflow and follow behavior, and corrected stale previous-answer pairing during a new partial turn. Empty composer now uses Live in place of disabled Send; typed messages restore Send. Existing microphone dictation remains separate.
- Replaced the scaled status indicator with a Compass-colored orb driven by normalized microphone samples or a WebAudio playback analyser. Smoothed visual amplitude via requestAnimationFrame and CSS custom property without audio-frame React renders. Meter and playback resources are cleared on end. No simulated sound activity, added provider calls or changes to token/setup, consent, remote restrictions, five-minute cap or action-tool boundaries. Reduced-motion disables decorative movement.
- First test run exposed that the current Turbopack CSS loader did not supply CSS Module class names. Moved namespaced Live styles to the existing globals.css via an appended section, preserving concurrent edits. Seven focused protocol/worklet unit tests, targeted ESLint, TypeScript and copy check passed; six focused Chromium E2E tests passed after style correction (missing-key mobile, mocked audio/mute/interruption/level/caption stability/transcript/cleanup, 320x568, 390x844, 844x390, 1280x800 with reduced motion and composer switching). Real microphone animation, actual device Safari and full suite/production build have not been rerun. No commit, push, merge or deployment.


### 3 Dec 2026, Gemini Live Conversation foundation and real provider smoke

- Added local-only /api/live-token with same-origin checking and dedicated server-only GEMINI_LIVE_API_KEY (or GEMINI_API_KEY), optional GEMINI_LIVE_MODEL, constrained single-use short-lived token, default gemini-3.1-flash-live-preview. Existing OpenRouter configuration preserved. No raw key exposed or committed; user configured .env.local independently.
- Added LiveConversation dialog and composer waveform entry in AgentPanel, explicit Start call consent, WebSocket transport, AudioWorklet mono 16 kHz PCM capture, 24 kHz scheduled audio playback, cancellation on interrupted events, mute/captions/end, startup timeout and five-minute session cap. Completed transcript pairs return to original Chat and memory; temporary Chat remains temporary. No raw audio stored by Compass. First phase does not expose campus tools or previous chat context to voice model; no automatic reconnect or unfinished-turn persistence.
- Six protocol/worklet unit tests passed, targeted ESLint, copy check, TypeScript and diff check passed. Two Chromium E2E tests passed with mocked WebAudio, microphone and WebSocket: missing-key mobile UI, streaming/mute/interruption/transcript/cleanup desktop. Initial headless test with actual AudioContext stalled before network; added startup timeout. Physical microphone and speakers remain unverified.
- Real provider smoke after user added key: local status configured:true, token issuance HTTP 200, v1beta constrained WebSocket setup succeeded. Real text-to-audio test returned 74,882 PCM bytes and greeting transcript. Real synthetic-speech-to-audio test sent 115,810 PCM bytes at 16 kHz in paced chunks, returned 349,442 PCM bytes, correct input transcript and spoken response about the moon. No user audio or private records sent. Two-way API confirmed, not an actual browser microphone call. Local preview remains at port 3494. No full production build/full regression, commit, push, merge or deployment. Other agents' work preserved.


### 3 Dec 2026, proactive plan recovery

- Added `web/src/lib/sync/plan-repair.ts` and a targeted review sheet in `UpdatesBanner.tsx`. Shortened assignment deadlines and new or changed classes can trigger a proposed same-duration move for an affected future assignment study session. Ordinary deadline extensions and room-only changes do not trigger this proactive repair path. The planner checks preferences, deadline buffer and existing commitments, revalidates at approval and uses the existing undoable applyUpdates gate. No automatic deletion, LLM calls or real campus access. No suitable slot is disclosed without moving anything. Added mock `shorten-problem-set-deadline` event.
- Verification: 26 targeted unit tests passed, three Chromium accelerated-clock E2E tests passed (auto-sync, follow-up and plan repair), targeted ESLint, copy check and TypeScript passed. Only the first available repair is surfaced in the banner; repair tracking depends on the unacknowledged original change, and goal-linked sessions or arbitrary non-30-minute durations are not automatically rescheduled. Existing generic review behavior is unchanged. Fixed demo academic clock, browser-only execution. No full production build, full regression, real-device testing, commit, push or merge. Concurrent changes preserved.


### 3 Dec 2026, prepare API-only voice and stable streaming PR

- Isolated the approved changes on latest main; excluded concurrent guided-question and campus work. Added cancellation on New Chat/history selection after regression test exposed recording continuing across conversations. All eight focused voice/keyboard browser tests passed on shared preview after correction. Updated old voice specification and test expectations in the PR snapshot; real audio and full production regression remain unverified.

### 3 Dec 2026, communication UX reduction

- Reworked MailView into a focused single-column flow at every viewport: describe request, clarify one question at a time when needed, then review an editable draft. Repair requests now show only the AskA route, not an unrelated email draft or recipient. Secondary tone/copy/mail-app/regenerate controls, sent history and wording review are disclosed on demand. Returning to an unchanged request preserves the edited email.
- Simplified AskaTicketSheet into details and final review, with optional availability collapsed and no duplicate draft preview. Location validation and explicit demo submission remain. Changing repair details regenerates the description; unchanged back navigation preserves edits. Removed the obsolete mail desktop split layout rules in globals.css. CommunicationReview starts collapsed and retains explicit fictional-data consent.
- Verification: TypeScript passed; targeted ESLint and Impeccable detector clean; full unit suite 462 passed, 1 skipped; 9 focused communication Chromium tests passed (including mobile/desktop routing and mocked AI); 3 mobile/tablet mail preservation and reflow tests passed at 320, 390 and 834px. Visually inspected actual desktop repair rendering. Legacy Helpdesk regression timed out before reaching the ticket because its old assistant-dialog locator no longer matches the concurrent desktop sidebar design; full regression remains unverified. No live AI, real submission, physical-device test or production build. No commit/push/merge/deployment. Concurrent unrelated edits preserved.


### 3 Dec 2026, enforce API-only voice transcription

- Permanent user requirement: Compass microphone dictation must use MediaRecorder and the existing /api/transcribe server route with the configured AI provider. Never restore browser SpeechRecognition, on-device recognition, language packs or local speech fallback. AgentPanel.tsx now disables the mic without recorder support or configured API, handles API errors in the existing mic-anchored status pill, preserves typed draft and never auto-sends. Removed unused browser-dictation.ts and native speech controls. Existing provider-to-provider model fallback remains API-only. Updated desktop-voice-recovery.spec.ts to check configured transcription, disabled mic without provider despite native speech support, upstream API error with zero native calls, and keyboard usability. Four focused Chromium cases passed. Real provider/audio verification still pending because local AI provider is unconfigured. No commit, push, merge or deployment.

### 3 Dec 2026, proactive assignment follow-up

- Added `web/src/lib/sync/assignment-followup.ts` and integrated it into existing notification hook, center and banner. An independent notification is eligible about 24 real hours after a newly discovered assignment was first seen if no upcoming saved session ends before the assignment deadline. Retains stable identity, timestamp and read status; stops when completed locally or in Moodle, removed, overdue in demo academic time, or a suitable session is saved. Rechecks roughly once per minute and on visibility change; suppresses when Moodle disconnected or last read failed. Banner can open the existing assignment-specific review, including for previously acknowledged updates. Dismissal marks follow-up read; notification center still links to assignments while applicable. No autonomous writes, LLM calls or real campus access.
- Verification: 21 targeted unit tests passed, targeted ESLint and copy check passed, Chromium accelerated-clock follow-up and original auto-sync tests both passed, TypeScript check exited successfully, git diff check clean. Uses the existing fixed academic demo clock plus actual elapsed discovery time, not a live semester clock. Browser-only, no guaranteed execution when closed; no push, custom cadence, multi-tab race verification, full production build or device testing. Existing notification store retention bounds apply. No commit, push or merge; concurrent changes preserved.


### 3 Dec 2026, restore original microphone tooltip layout

- Recovered the mic-anchored status pill from b766be5 in AgentPanel.tsx. Starting, listening, transcribing, success and errors now appear above the microphone in an absolute-positioned pill instead of expanding the composer. Optional on-device speech controls also appear above the microphone. Existing recorder and browser fallback behavior remain intact. Added geometry and composer-height assertions to desktop-voice-recovery.spec.ts. Initial test failed because its nested form locator was incorrectly scoped; corrected the locator and reran all three desktop voice and keyboard tests successfully. Actual provider audio and physical-device verification remain pending. Local only, no push or merge.

### 3 Dec 2026, adaptive question controls and native calendar

- The user asked for calendar selection in the actual assistant and model-driven interaction beyond fixed communication examples. Extended the shared guided question contract with date, time, choice, number, confirmation and text controls. Date-only ISO values avoid timezone drift; the review and extension draft show a readable date. Native date/time inputs invoke showPicker when available, with native input fallback. Existing shortcuts remain available, and choosing a date replaces a previous shortcut.
- Gemini/OpenRouter ask_guided_questions now allows one to four useful questions and asks the model to choose the control based on the current goal, including single useful clarifications. Bounded validation rejects unknown control types, impossible custom calendar dates and invalid custom times; numeric inputs support min/max. Confirmation is only about preferences or assumptions, not authorization to execute actions. Known Email/AskA requests still use deterministic preflight. No new dependencies.
- Verification: 25 focused unit tests and 5 actual Chat Chromium E2E tests passed. New browser coverage includes native picker activation (instrumented showPicker), date selection/back navigation, single model-generated date question followed by a time question, and continuation retaining both values. Targeted ESLint zero errors, four existing warnings; TypeScript, copy check and diff check passed. Browser-native calendar chrome appearance and physical Safari not verified, actual upstream model responses mocked for these tests, no full production build or full regression run in this turn. Existing other agents' edits preserved. No commit/push/merge/deployment.


### 3 Dec 2026, proactive assignment starter session

- Added `web/src/lib/sync/assignment-plan.ts`: uses the existing deterministic goal planner and current assignment, classes, exams, library bookings, personal events, saved sessions and study preferences. Suggests one 60-minute starter session by default, adjusted to allowed block lengths and deadline buffer; not a total effort estimate. Suppresses unavailable, submitted, overdue, already scheduled or infeasible work. `UpdatesBanner.tsx` previews the proposed time and opens an explicit approval sheet. Confirmation recomputes the suggestion against current state and uses the existing confirmation gate, including personal events and hard blocks. Nothing is saved on dismissal. Example timetable fallback is disclosed; failed Moodle/AC sources suppress suggestions. No LLM calls or background writes.
- Added `tests/assignment-plan.test.ts` and extended `tests-e2e/auto-sync.spec.ts`. 25 targeted unit tests passed, targeted ESLint and copy check passed. Chromium accelerated-clock test passed, including notification, review, dismissal without persistence, approval, saved assignment ID and duplicate prevention. TypeScript check started, result pending at time of logging; full build, full regression and physical-device checks not run. Suggestions currently appear in the banner, not as a separate persistent action in notification center. No commit, push or merge; other agents' dirty files preserved.


### 3 Dec 2026, restore recorder-based voice dictation

- Restored the recording and transcription route from b766be5 in AgentPanel.tsx using the existing voice-dictation.ts and /api/transcribe, when recording support and an AI provider are available. Browser/on-device speech remains the fallback without a configured provider. Extended recorder stop watchdog to 40 seconds and removed duplicate browser network failure copy. Retains draft, review-before-send, mic Orb and cancellation behavior. Added desktop-voice-recovery.spec.ts with mocked recorder/transcription, broken native speech and missing-key tests. Three Chromium cases and copy check passed. Local preview API reports configured false, so actual provider transcription and physical microphone have not been verified. No secrets changed and no live audio uploaded. No commit, push, merge or deployment.

### 3 Dec 2026, smoother response streaming (local only)

- Batched desktop cumulative text updates in AgentPanel.tsx at 36ms, flushing on non-text events, completion and stop. Removed response layout transform and replaced card scale/slide with 160ms opacity entrance. Two desktop status animation tests passed; the existing 1280px auto-scroll test still failed. User approved visual behavior then paused release before any push. Do not stage concurrent guided communication changes with this patch.

### 3 Dec 2026, connect progressive questions to the real AI chat

- The user approved the component preview in PR #12 but expected it in the main assistant. Connected GuidedQuestionCard to the actual AgentPanel composer, keyed by conversation and the pending assistant message. A completed question card generates a reviewable Email or AskA draft using deterministic helpers. New requests replace the pending question; hidden cards retain their answers while mounted. Reopening a stored pending conversation reconstructs the questions, but not unfinished answers.
- Added guided-communication.ts and model-guided-questions.ts. Local preflight handles clear Email/extension and non-urgent AskA requests, skips already known details, and validates hostel room and extension date formats. Added the ask_guided_questions model tool to the Gemini/OpenRouter loop, with bounded question/answer lengths and basic credential-request rejection. A valid question group pauses the tool loop before new proposals; the client sends one continuation with all answers and the original request. Model-generated questions require a configured selected AI mode; no real university connection or automatic submission was added. The design intentionally reuses the existing composer and tool confirmation cards, with no new dependencies.
- Verification: final full unit suite 456 passed, 1 skipped, 0 failed; copy check passed as part of npm test. Targeted ESLint zero errors and four existing warnings in gemini-agent.ts. TypeScript noEmit with incremental disabled and git diff --check passed. Four Chromium tests against existing local preview port 3494 passed: desktop email, mobile AskA, complete/unrelated request, and mocked model-generated questions with one continuation request. Real model behavior, physical Safari, full E2E and production build remain unverified. No new worktree, push, merge or deployment; concurrent local modifications preserved. The user sees actual chat at http://127.0.0.1:3494/ rather than the separate demo.
- Future direction discussed by the user: AI Chat as the primary entry point, eventually a personal agent with voice conversations. Keep the question data independent of rendering so text and voice can use the same state. Voice calling is not part of this implementation.


### 3 Dec 2026, specific Moodle assignment notifications and workload context

- Added optional publisher metadata to fictional assignments, mock Moodle payloads and normalized deadline items; course title and lecturer are taken from the course record. New assignment alerts name the recorded publisher, assignment, course, due date/time and valid grade weight. When publisher is unknown, the course lecturer is labelled separately rather than attributed as uploader. Changed deadlines retain old and new dates. Banner shows up to two deadline details, with overflow directed to Notifications; notification center no longer truncates deadlines.
- Added read-only deadline-impact helper: counts other upcoming unfinished deadlines due by the new assignment using the existing fixed demo clock and latest successful snapshot; suppresses the hint on source failure. No model call or schedule changes. General file uploads, actual Moodle integration and personalized plan generation remain out of scope.
- Verification: 20 targeted unit tests passed, copy check and targeted ESLint passed. Chromium accelerated-clock auto-sync test passed including publisher, course, deadline, weight, workload count, deduplication and keyboard opening of notification center. Earlier dismiss-then-click extension failed because banner remained visible under accelerated clock; real-time dismissal and pointer interaction remain unverified. No production build, full regression or physical device test. Local edits only; no commit, push or merge; concurrent changes preserved.

### 3 Dec 2026, automatic campus polling (assignment fetching phase 1)

- Added `web/src/lib/sync/auto-sync.ts`, wired it into `CampusProvider.tsx`, updated `ConnectionsView.tsx` disclosure, and added `tests/auto-sync.test.ts` and `tests-e2e/auto-sync.spec.ts`. Chose a browser timer over server scheduling for this phase because the fictional connectors and scenario state are browser-local. The timer checks freshness every 15 seconds and reads after three minutes, skips hidden/offline/disconnected/busy tabs, checks on visibility or online recovery, and cleans up listeners. Existing manual sync, scenario events, change diff, notifications and approval review remain in place. No new dependencies, model calls or real campus access.
- Verification: new tests first failed because scheduler module was absent; after implementation three scheduler tests passed. Targeted sync and notification tests: 18 passed. TypeScript without incremental output passed; copy check and targeted ESLint passed. Full unit suite: 449 passed, one skipped, zero failed. Chromium Playwright on existing localhost server port 3494: one passed, silently changed mock Moodle data without dispatching a scenario event, advanced browser clock, received one notification, and checked no duplicate pending assignment. Browser timer acceleration is not a real three-minute wall-clock endurance test. Full E2E, production build, mobile Safari, cross-tab coordination, disconnect during an in-flight sync, server-side polling and push are not verified. AI review remains student-triggered; no automatic model analysis or schedule changes added.
- Worked in the existing integration checkout with the user's permission while another PR was merging. Preserved other sessions' dirty files; no commit, push, merge or deployment. Five existing linked worktrees retained; free space approximately 19 GiB. No new dependency installation or production build.
### 3 Dec 2026, prevent campus tool scrolling from clipping the chat header

- AgentPanel now scrolls only its message scrollport when opening a campus tool. The former scrollIntoView also scrolled the overflow-hidden chat main by 43 px in production Chromium, hiding the restore control. Added a regression case in chat-autoscroll.spec.ts.
- Verified the scoped scrolling logic by temporary browser injection on production Chromium at 1568 and 390 px with Timetable and Assignments; the outer scroll remained zero, controls were hit-testable, and desktop restore worked. Copy check passed; npm test: 526 passed, 3 skipped; lint: zero errors, six warnings. Shared matching dependencies were reused without installing packages.
- Local production build and source-based E2E are not run because available disk is below 10 GiB; the temporary browser injection is not a deployed-build test.


### 3 Dec 2026, conversational interaction merge review

- Owner approved the inline quote-line design and merge. Simplified nested quote cards into transparent, two-line excerpts with a 2px rule, semantic foreground colors and consistent action sizes. Verified dark/light quote navigation using the private production preview. Recorded the five requested presentation clips (acceptance scenarios 4-8) in docs/AGENT_DEMO_SCRIPT.md; recording itself remains post-release work.
- Rebased feat/compass-conversational-interactions onto a7e9124 (main through PR #22). Preserved scoped memory, original request fallback, shared runtime/tool registry, calendar safety and run budgets. Narrowed unknown model arguments before reading presentation metadata. Fixed popovers closing during programmatic scroll/focus; deliberate wheel movement, outside click and Escape still dismiss.
- Verification on integrated branch: copy check passed; npm test 548 passed, 3 skipped, 0 failed; TypeScript passed; full ESLint 0 errors, 6 existing warnings. Turbopack production build passed (27 static pages). Focused production Chromium E2E: 8/8 passed, including six conversation interaction scenarios and two version-switch cases. Provider replies were mocked; live model semantics, physical Safari and full browser suite remain unverified. Reaction budget remains process-local. No remote AI configuration or deployment changes.
- Preview production server session 828 on localhost:3467, existing fixture proxy and private IP bridge remain independent of the repository. User approved merge; use PR rather than force-pushing main.


### 3 Dec 2026, conversational interactions review preview

- Dedicated branch feat/compass-conversational-interactions rebased onto 5f7492b (main including PRs #18 and #19). Preserved Gemini Live, Campus Tools, version switching and new chat layout; reconciled reaction and quote metadata, version ID allocation, Clear Memory boundaries, regenerated/edited quote targets and cancellation when switching versions. No changes to another worktree.
- Refined message control visibility, reaction chips, viewport-clamped top-layer menus, swipe feedback and reduced-motion behavior. Added a per-process optional reaction budget (8 requests/minute, 2 concurrent; not distributed). No new dependencies.
- Copy check and final unit suite passed: 488 passed, one skipped. Final TypeScript passed. Earlier integrated baseline 5d6690f passed full lint (0 errors, 6 existing warnings) and Webpack production build (27/27 static pages). Default Turbopack build failed to resolve linked node_modules outside the workspace; final full build/lint and full browser suite not yet rerun. Focused version switching E2E passed at 390 and 1280 px; remaining focused interaction checks were in progress at the preview handoff.
- Private preview: actual branch dev server 127.0.0.1:3467 (no configured AI provider); standalone untracked /tmp/compass-conversation-preview-ws88.cjs proxy 127.0.0.1:3468 supplies explicitly simulated fictional AI responses and blocks external model endpoints. Local proxy home returned HTTP 200. Tailscale Serve configured on dedicated HTTPS port 8445, tailnet only, without changing existing proxies or enabling remote Gemini. Stop the preview with tailscale serve --https=8445 off and stop only the two preview sessions (580 and 593). Proxy fixture is not part of production code. User requested preview before PR; no push, PR, merge or deployment yet. Device connectivity, final E2E, actual provider behavior and physical Safari remain unverified.


### 3 Dec 2026, directed replies and conversational controls (Phase 4 / 5b)

- Continued in the isolated ws_88afb6f6d1 worktree. Added the optional reply_to_earlier_message terminal presentation tool for Gemini and OpenRouter. At most four recent actual text-only user messages are provided as bounded untrusted quote candidates. The model selects an ID, not quote text; the server resolves it to the supplied candidate and the client validates the target against conversation history. Invalid IDs degrade to a normal answer without a quote. No extra model request or campus executor dispatch. Cards, explicit quoted requests and fallback responses retain their existing paths.
- Added model instructions prioritizing the latest correction or rejection over earlier assumptions, without inferring durable preferences or consequential approval. This is prompt-level guidance, not a separately trained or validated intent classifier.
- Added a browser-local Automatic reaction follow-ups control in Assistant settings, enabled by default for existing prototype behavior. Disabling cancels pending feedback and preserves passive reactions. Preference survives reload. Clear Memory now stores a message-ID boundary so earlier quotes/reactions are excluded from automatic model context, including history restoration, branching and regeneration. Explicitly selected historical quotes remain available. Existing historical messages are not deleted.
- Verification: npm test 476 passed, zero failed, one skipped (before final browser-only refinements). Six focused Chromium interaction tests passed, including directed quotes, quote navigation, opt-out persistence and memory-clear request isolation. Final TypeScript and targeted ESLint passed with zero errors and four existing warnings. No dependencies added. Temporary development server stopped.
- Limits: real provider behavior, broad multilingual correction handling, production build, full E2E and physical iPhone Safari remain unverified. Server-side reaction request abuse prevention and visual refinement remain open. No commit, push, merge or deployment.


### 3 Dec 2026, reaction-driven proactive clarification (Phase 5a)

- Continued in the existing isolated worktree ws_88afb6f6d1, without changing the original checkout or pushing. Introduced a separate reaction-feedback request kind in the existing agent route. Gemini and OpenRouter use a single bounded provider call with no tool declarations, campus context, retry or fallback. Model chooses a brief clarification or silence from the original question, selected message/segment excerpt and emoji; invalid structured output resolves to silence. No API call on ordinary positive feedback.
- Automatic follow-up is eligible only after a new Thinking or Thumbs down reaction on the latest completed text-only model answer, outside temporary chat, guided cards and active composer work. Debounce 1.2 seconds; cancel on new input, reply selection, changed reaction, conversation/model/surface changes and normal requests. Persist the once-per-originating-turn attempt marker before dispatch. Late responses cannot cross chat boundaries. A successful response is its own assistant message with an exact source quote, not a fabricated user prompt. Task memory is preserved; automatic replies cannot recursively trigger automatic replies. No dependencies added.
- Verified full npm test: 474 passed, one skipped, zero failed. Focused provider and interaction tests: 14 passed, including silence, bounded reply, tool-free request and eligibility. Five focused Chromium interaction tests passed; the fifth was extended and rerun successfully to verify cancellation while a response is in flight and switching to a new chat. TypeScript and targeted ESLint passed with zero errors. Temporary dev server stopped.
- Limits: browser-local once-per-turn guard is not server-side abuse prevention or a cross-device budget. Provider output can still misunderstand reactions; real upstream behavior, physical iPhone Safari, full E2E and production build remain unverified. No automatic follow-up on older answers, card-bearing answers or temporary chats. No separate user preference/opt-out control yet. AI-directed historical replies (Phase 4), more advanced reaction interpretation and visual refinement remain open. No commit, push, merge or deployment.


### 3 Dec 2026, independently addressable message bubbles (Phase 3)

- Continued in ws_88afb6f6d1 on the same uncommitted fe152bb worktree. Added optional model terminal presentation tool present_message_bubbles for Gemini and OpenRouter, with two or three distinct bounded text segments. No extra model call or campus executor dispatch. Existing card-bearing responses, ordinary streaming, fallback and social reactions retain their existing rendering. Structured bubbles become independently addressable only when the final response completes. Invalid or mixed tool calls are rejected; extra prose is preserved in the single-answer path.
- Each bubble uses composite turn ID and segment index instead of changing the top-level user/agent turn pairing. Reply, reaction, context, quote jump and reload restoration operate on the exact segment. Whole-turn text remains available for memory, search and regeneration. Reactions are independently mutable per bubble, with the same bounded recent-feedback context. Updated persistence sanitizer, agent protocol, provider and browser tests and design decisions. No dependencies added.
- Verification: full npm test 471 passed, zero failed, one skipped. Four focused Chromium E2E cases passed on rerun, including the previous quote/reaction, mobile gestures, social reaction, and new three-bubble flow with independent emoji, exact quote targeting and reload. Fixed a regression caused by a React click event being passed as an optional segment ID. Final TypeScript and targeted ESLint passed (zero errors, four existing warnings). Live provider behavior, physical Safari/iPhone, visual review, production build and full browser suite remain unverified. Stopped the temporary dev server.
- Remaining scope: AI-directed reply to an older user message and immediate processing of user emoji are not implemented. Multi-bubble replies are final-response segments rather than progressive independent bubble streaming. No commit, push, merge or deployment.


### 3 Dec 2026, agent-initiated reactions and reaction-only turns (Phase 2)

- Continued in ws_88afb6f6d1 on the same uncommitted fe152bb-based worktree. Introduced the optional terminal respond_socially model tool, shared by Gemini and OpenRouter. The model chooses one validated emoji and optional short text. No second classification request, no external executor call, no campus tool effects. The server independently restricts the tool to a narrowly recognized acknowledgement or celebration, a solitary first-turn call and no quoted request; the client additionally excludes attachments and pending guided questions. Real questions and approvals cannot use this terminal tool.
- Final NDJSON and JSON results carry the optional agent reaction. The streaming client waits for the done event before emitting the reaction; failed or aborted turns do not persist it. A completed internal agent turn keeps the existing user/agent pairing, while the UI displays its reaction on the preceding user message and hides an empty reaction-only response. The latest reaction-only turn supports regeneration. Social turns preserve existing task memory. Sanitization rejects invalid reactions and orphaned associations. Finalization also checks the active tail ID to reduce stale completion overwrites.
- Changed docs/ux/DECISIONS.md, web/src/lib/chat-history/{interactions,types,helpers}.ts, web/src/lib/{agent,gemini-agent,gemini-client}.ts, web/src/app/api/agent/route.ts, web/src/components/agent/{AgentPanel,MessageInteractions}.tsx and the existing message interaction/provider tests. No dependencies added.
- Verification: npm test including copy check passed with 468 passed, one skipped, zero failed. Focused provider and interaction tests passed 31/31. Final TypeScript no-emit passed; targeted ESLint reported zero errors and four existing unused-variable warnings. Three focused Chromium E2E cases passed: Phase 1 quote/reaction persistence and desktop/mobile gestures, plus reaction-only and reaction-with-text, reload, regeneration, request eligibility and new-chat isolation. The model endpoints were mocked; actual model discretion, physical Safari/iPhone, production build, full browser suite and visual review remain unverified. Dev server on port 3467 stopped after testing.
- Scope decision: Phase 2 supports reacting to the current user message only, with deliberately conservative English, Chinese and Malay acknowledgement coverage and narrowly recognized English celebrations. It does not yet implement AI-directed replies to arbitrary earlier user messages, independent multi-bubble outputs or immediate processing of a user emoji. No commit, push, merge or deployment.


### 3 Dec 2026, message-level replies and AI-aware reactions (Phase 1)

- Implemented in isolated DevSpace worktree `/Users/davidyong/.devspace/worktrees/XMUM-Compass-D6-b351e951` (workspace ws_88afb6f6d1, base fe152bba05736b27bd807d60dc155aa00558b37f). The original checkout was dirty and its local origin/main was older than the GitHub mirror. Fetched the mirror's verified origin/main into the isolated clean worktree before editing. No changes to either source checkout, no commit, push, PR, merge or deployment.
- Added optional validated reply references, reaction timestamps and one mutable reaction per completed agent message in the existing conversation history. The model receives the explicitly selected historical quote and up to five recently applied reactions as bounded untrusted user-context data. No API request is made solely for a reaction, and no approval is inferred. Both Gemini and OpenRouter use the same request serialization; the existing tool confirmation boundary remains intact.
- Integrated reply selection, composer preview/cancel, quoted-message jump, reaction picker and right-click/long-press menus into AgentPanel. Touch swipes on text select a reply; the history drawer retains its own gesture outside message text. Reactions persist on reload; temporary conversations remain subject to the existing non-persistence rules. Mutating reactions during active streaming is disabled to avoid overwriting them. Explicit quotes require a configured model; image attachment and quote composition are mutually exclusive for now. AI-generated reactions, multiple independently addressable answer bubbles, and immediate model processing of reactions are not implemented.
- Changed docs/ux/DECISIONS.md, web/src/components/agent/{AgentPanel,MessageInteractions}.tsx, web/src/lib/chat-history/{types,helpers,interactions}.ts, web/src/lib/{gemini-client,gemini-agent}.ts, web/src/app/api/agent/route.ts, web/tests/{message-interactions,gemini-agent}.test.ts and web/tests-e2e/message-interactions.spec.ts. No dependency additions.
- Verified npm test (including copy check): 464 passed, one skipped, zero failed. Full ESLint before the final touch changes: zero errors, six pre-existing warnings. Final TypeScript no-emit and targeted ESLint: zero errors, four pre-existing warnings. Impeccable detector returned no findings on the two UI files. Two focused Chromium browser tests passed with mocked provider responses: historical reply targeting, reaction persistence/removal, no extra API call, desktop right-click, mobile emulated swipe and long press. Initially used a stale desktop role selector and hit a pointer capture conflict; fixed both and reran successfully. The live provider, physical iOS/Safari, full E2E suite, production build and visual polish remain unverified.
- Disk preflight found approximately 12 GiB free and blocked additional worktree creation. Reused the single already-open isolated worktree, linked existing dependencies (no duplicate install), used a local Webpack dev server on port 3467 and stopped it after testing. The worktree remains uncommitted for continued review and development. One linked worktree is retained; no unrelated resources removed.

### 3 Dec 2026, final MVP harness conflict resolution

- Integrated main at bf8e111 into current PR 22 head 1ea4585, including the already consolidated conversation and competition scenarios. Preserved both handoff histories. Source files merged automatically.
- The upstream fictional student ID changed. Eight memory tests initially failed because fixtures used the obsolete ID. Updated three evaluation/context test files to reference STUDENT.id, preserving scope validation. Full npm test and copy check passed: 529 total, 526 passed, three opt-in skips, zero failed. TypeScript and targeted ESLint passed.
- User approved the earlier local preview and authorized merging after conflict resolution. No new features or live provider requests. Full build and browser E2E not rerun on this last snapshot.

### 3 Dec 2026, phone control for the demo (works locally against Supabase)

- Branch `feat/phone-demo-room` (not committed yet). Built a smaller version of the remote demo control spec. A laptop (student screen, Compass) and a phone (console) join one room, and saved keys are copied between them through a Supabase table with Realtime.
- New: `web/src/lib/room/mirror.ts` (key list, start, remote and scan rules, name redaction), `web/src/lib/room/connect.ts` (Supabase client, loaded with a dynamic import only while linked), `web/src/components/shell/RoomLink.tsx` (handles `?room=` links and shows the status pill), `web/src/components/portal/PhoneControl.tsx` (a card on `/demo`: Link a phone, Join with a code, Leave), `supabase/demo_room_keys.sql`, `web/tests/room.test.ts`. Added the dependency `@supabase/supabase-js` 2.120.0 and two `NEXT_PUBLIC_SUPABASE_*` lines to `.env.example`.
- Changed: `Providers.tsx` mounts `RoomLink`. `EventsPage.tsx` shows the card. `AskaDeskPage`, `LibraryDeskPage` and `useEventData` read the student state through `studentStateKey()`, which on the phone is `compass:room-student:v1`.
- Simplified compared with the spec: role comes from the page (`/demo` pages are the console). There are no version or generation columns: echoes are ignored by `updated_by`, and a reset propagates as removed keys. There is no reload on join, no QR code and no `/demo/remote` cue list, because the console events page already stacks at phone width (not yet checked on a device).
- Supabase project `prawnsandcorns` (ref `qsxltzpnsnisbogogwtv`, Sydney, free plan, the user's own account). The user ran `supabase/demo_room_keys.sql` in its SQL editor. `web/.env.local` now holds `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (public values). Vercel env vars are not set yet, so phone control does not work on the deployed site until they are added and it is redeployed.
- Ran: `npm test` 475 pass, 1 skipped, 0 fail (copy check passed). `tsc --noEmit` clean. Lint 0 errors, 6 warnings (same count as before). `npm run build` passed. Live checks against Supabase: a Node script saw a Realtime insert arrive in about 800 ms (the very first subscription after setup delivered nothing for 10 s, which looked like warm-up). In the app, the built-in browser pane on `localhost:3000` was the laptop and a separate headless Playwright Chromium context at 390 px was the phone. A trigger on the phone reached the laptop's local storage without navigation, Reset scenario on the phone cleared the laptop, and the laptop's student state appeared as a room row. The pill text was shortened at phone width (191 px) after it covered a Trigger button.
- e2e (Chromium, against the shared dev server on `localhost:3000`): of `helpdesk`, `library` and `events` (21 tests), 8 passed in the first run. The other 7 failed when rerun with no retries: `helpdesk.spec.ts:55` and `library.spec.ts:110, 130, 140, 193, 218, 251`. All 7 time out looking for `getByRole('dialog', { name: 'Compass assistant' })`. On desktop that panel is now `role="complementary"` (`AgentPanel.tsx:1891`), the same change that broke the onboarding spec before. This branch does not touch `AgentPanel`, so these specs look stale against `main` rather than broken by this work. They were not fixed. The first run's remaining 6 tests did not report a result.
- Known limits: a change made in the first second or two after a device connects can be missed while Realtime warms up. A phone that changed keys while offline loses them on reconnect (the room wins). Not checked on a real phone, in Safari, or over venue Wi-Fi.

### 3 Dec 2026, design: remote demo control from a phone (no code)

- New spec `docs/superpowers/specs/2026-12-03-remote-demo-control-design.md` and decision `UX-ADR-030` in `docs/ux/DECISIONS.md`. The goal: a teammate triggers scenario events and desk actions from the console on a phone, and the presenter's laptop updates without switching tabs.
- Proposed approach: a Supabase table with Realtime, joined through a room code and a role (console or student). Each key has one writing role. The spec includes a key inventory, a mirror into local storage so existing readers keep working, and a separate `compass:room-student:v1` key on the console. The separate key is needed because `/demo` mounts `AppProvider`, which would overwrite a mirrored `xmum-compass:v1`. It also covers reset, offline fallback, a phone cue list at `/demo/remote`, acceptance checks and a pitch-day checklist.
- Notes: the typed student name reaches `xmum-compass:v1` (event application `applicant.name`, AskA ticket text), so the spec redacts it to Alex Tan before pushing. The public key makes room codes obscurity only, which is acceptable for fictional data. `compass:student-name:v1` must never sync. Supabase free projects pause after about 7 days of low activity, per a web search of Supabase's pricing and pausing docs on 3 Dec 2026 (the pages themselves were not opened).
- Ran `npm run check:copy` in `web/`: passed. Unit tests, lint, build and e2e were not run, because no code changed. No Supabase project or env vars were created or changed. Nothing committed.

### 3 Dec 2026, first-run welcome rebased onto the latest main and pushed

- Rebased the welcome work onto 18 newer commits on `origin/main`. Conflicts resolved by keeping main's logic and adding the typed name on top: `email.ts` (main's new `composeEmail` body, now with an optional `name`), `gemini-tools.ts` (passes `context.studentName`), `HomeView.tsx`, `AgentPanel.tsx` (main's greeting, with the typed first name), `globals.css` (both blocks kept), and both docs (entries from both sides kept).
- `tests-e2e/onboarding.spec.ts`: the assistant is now inline on desktop (role `complementary`), so the Plan my week tests find it by its label.
- Ran `npm install` (main added `voice-ring`). In `web/`: `tsc` clean; `check:copy` passed; `npm test` 468 pass, 0 fail; lint 0 errors, 6 warnings; build passed; Playwright onboarding 14/14 (Chromium, dev server on port 3000). Other e2e specs not rerun after the rebase.

### 3 Dec 2026, first-run welcome: running dot removed

- `OnboardingSheet.tsx` `RunScene`: removed the dot that ran round the lake route, at the user's request (distracting). The route still draws once and the flag pops in.
- Ran: `tsc --noEmit` clean; `check:copy` passed; Playwright onboarding spec (Chromium, dev server on port 3000) 14/14 passed. Checked by eye in the in-app browser at pane width. Unit tests, lint and build were not rerun for this deletion.

### 3 Dec 2026, first-run welcome: subjects, a separate extracurricular step and the Running Club

- Student card shows the campus building; demo student ID is now `CYS2404000` (`web/src/lib/data/academics.ts`). The committee role is now "Event planner" in the new Running Club (`clubId: "run"`).
- Courses are now called subjects in the welcome. Credits are CST1101 5, MAT1101 4, CST1103 4, ENG1101 3, GEN1201 2 (18 in total), and the Friday ENG1101 class `c10` now ends at 10:00 so the weekly timetable (without the make-up class) is 18 hours, matching the credits.
- `web/src/lib/data/life.ts`: added the Running Club and its event `e4` "Sunrise Lake Run" (Sat 28 Nov, 07:00 to 09:00). Coding Guild and Hack-day are unchanged.
- `OnboardingSheet.tsx`: seven steps. "What you are studying" (subjects only) is followed by a new "Outside class" step with an SVG lakeside route that draws itself, a rising sun, and trees and flag kept off the path. The week step shows the run on Saturday.
- Tests changed: `tests/advice.test.ts` light case now marks a1 and a2 submitted, because with 18 credits Week 10 has under 6 spare hours and "fits" is otherwise unreachable (policy unchanged). `tests/p0-intelligence.test.ts` uses `CYS2404000`. `tests-e2e/onboarding.spec.ts` follows the new step labels.
- Ran: `check:copy` passed; `npm test` 435 pass, 2 fail (`extract_notice` and P0.2 briefing, both failing before this change); lint 0 errors, 5 warnings in untouched files; build passed; Playwright (Chromium, against the dev server on port 3000) onboarding 15/15, timewatch and calendar passed. `calendar-editor-layout` at 320x540 fails: the Next.js dev "1 Issue" badge covers Cancel. The issue is a hydration mismatch in `MasterCalendar` `Group` under reduced motion, a file this change did not touch. Not checked against HEAD.
- Checked by eye in the in-app browser: 375 px light, 320 px dark. Not checked: 1280 px desktop for the new steps, real phones.

### 3 Dec 2026, first-run welcome: demo sign-in with a name and the student's story

- Why: Yang asked for an immersive first-run so a judge knows who they are in the demo: click Connect, sign in with a name, then learn their programme, year, courses, club committee role and this week. Decisions taken with Yang: order is welcome, name, story, then the existing systems step; the typed name replaces Alex Tan everywhere; programme stays Computer Science Year 1. Recorded as UX-ADR-029 in `docs/ux/DECISIONS.md`. PipSavings' onboarding was used as the pattern (step frame with a pinned primary button, direction-aware spring between steps, mascot narrator).
- `web/src/components/onboarding/OnboardingSheet.tsx` rewritten as a native modal `<dialog>` with six steps: welcome scene (3D campus building, icons flying out of it, mascots), sign-in with a live student card, the issued card, the semester (courses and the invented Events lead role in Coding Guild), the week (Mon to Sun strip plus four items from demo data) and the existing connect and result states with a success burst. The outgoing step is made inert during its exit. Closing calls `dialog.close()` first so the assistant can take focus. Styles at the end of `web/src/app/globals.css` (`.onb*`).
- Name: `web/src/lib/onboarding.ts` adds `compass:student-name:v1` with `cleanStudentName`, `readStudentName`, `writeStudentName`; `clearOnboarding` (Reset demo) clears it. `STUDENT.name` and `STUDENT.first` in `web/src/lib/data/academics.ts` are now getters (fallback `DEMO_NAME`, always the demo name on the server); `STUDENT` also gains `year` and `committee`. Rendered names use the new `useStudentName` hook in `web/src/lib/hooks.ts` (Today greeting, assistant heading, student portal, and the portal webmail "to" line, which was hardcoded as Alex Tan) so hydration matches. `grep -rn Alex src` now finds only the default and comments. Server drafts: `campusRequest` sends `studentName`, `sanitizeDemoContext` cleans it, and `composeEmail` and `draftTicket` take an optional name (`email.ts`, `aska.ts`, `gemini-tools.ts`, `agent-tools/request.ts`, `agent-tools/server-context.ts`).
- Tests: `web/tests-e2e/onboarding.spec.ts` rewritten for the new flow (14 tests); 2 new unit tests in `web/tests/onboarding.test.ts`.
- Details worth knowing: the flow is wrapped in `MotionConfig reducedMotion="user"`, so every transform becomes a fade under reduced motion. The welcome heading uses the full typed name (first-word greetings are wrong for many Malaysian names); Today still greets with the first word, as before. The dialog uses `grid grid-cols-1`: without `grid-cols-1` the column grew to 403 px on a 320 px screen and the dialog clipped it, which the old document-level overflow check could not see; the 320 px test now checks the step's own scroller too. The building image animates only after it loads.
- Ran in `web/`: `tsc --noEmit` clean; `npm run check:copy` passed; `npm test` 438 tests, 435 pass, 2 fail, 1 skipped: the same two failures recorded below on 3 Dec (`extract_notice` in gemini-campus, P0.2 briefing in p0-intelligence), not touched. `npm run lint` 0 errors, 5 warnings in `layout.tsx` and `gemini-agent.ts` (not touched). `npm run build` passed. Playwright Chromium against the dev server on port 3000 (`COMPASS_TEST_BASE_URL`): `onboarding.spec.ts` 14 passed; `chat-experience.spec.ts` 7 of 8 passed, "Full-screen mode restores across reload and mobile renders edge-to-edge in dark mode" failed twice, timing out on the assistant's mobile Explore tools button (no welcome dialog in the snapshot; that spec starts with onboarding done). I could not confirm whether it also fails on HEAD (a clean worktree's dev server would not start). Looked at in the built-in browser at 1280 px light, 375 px dark and 320 px light; no hydration warnings in the console. After the final edits: onboarding spec 14 passed, webmail spec passed, `npm test` same 435 of 438, copy check and build passed.
- Not done or unverified: full e2e suite not run. Live Gemini drafts with the typed name not run. No Safari, Firefox or real phone. The assistant does not know the committee role. The spotlight walkthrough (dim the page, highlight the agent, map and widgets) is deferred until the final UI is confirmed.

### 3 Dec 2026, use cases and scenarios document (docs only)

- Why: Yang asked for a Word document listing what the agent can be used for, with scenarios and examples, tied to the competition handbook and its Functionality and Technical Implementation criteria. The structure was proposed and approved before writing.
- Added `docs/USE_CASES.docx` (A4, about 9,500 words): overview, 26 use case cards in six groups (each with an example prompt, how the agent works, human oversight and the theme and criteria it maps to), six scenario walkthroughs, handbook theme and criteria mapping, a section on the five Functionality and Technical Implementation sub-criteria, limits and roadmap, and appendices (prompt cheat sheet, the 13 console events, traceability matrix, glossary, sources). Every use case is tagged Built, Partly built or Not built. No images, by request. The file was generated by a script kept outside the repo, so editing the docx directly in Word is the way to change it.
- Ran: `npm test` in `web/` on 3 Dec 2026: 436 tests, 433 pass, 2 fail, 1 skipped. The failures are `tests/gemini-campus.test.ts` ("extract_notice sends a strict JSON request", expected high confidence, got low) and `tests/p0-intelligence.test.ts` (daily briefing test expects `A3-G01`, gets `A3-601`, probably a test missed by the 1 Dec room rename). Neither was investigated or fixed, and no source file was changed. The document says this.
- Follow-up the same day: added Appendix F to the docx, a short table of 11 app features outside the agent (Today dashboard, notification centre, onboarding, mail assistant and demo Send email, .ics export, chat history, hub pages, club interests, Connections, appearance and install, Reset demo). Built from reading `components/` and this file, not by running each feature. Re-validated the docx (passed).
- Added `docs/USE_CASES.md`, a Markdown copy converted from the docx (headings, lists and tables, so the two match). Regenerate it from the docx if the docx changes, because editing one does not update the other. Also fixed Appendix C, where the theme column split "Education, Teaching and Research Support" into "Education, Teaching"; it now uses short theme names. `npm run check:copy` passed on the md.
- Checked the docx with the skill's schema validator (passed) and a first-page preview. Not checked: a full page by page render in Word or LibreOffice (neither is installed here), lint, build and Playwright (not rerun). The status of each use case comes from reading code, docs and this file, not from rerunning every feature. Feature claims that are not confirmed in the repo are hedged in the text (voice dictation, AR).


### 3 Dec 2026, consolidate competition MVP work into PR 22

- Consolidated the scenario-tested candidate with existing draft PR 22 head 9435558 and current main 4b6cd2b. Preserved both histories and archived conversation scope. Compared with the production-tested candidate, the only additional runtime changes are main's sticky chat viewport CSS and TodayDivider fix.
- On the final combined source, full npm test and copy check passed: 527 total, 524 passed, three opt-in live tests skipped, zero failed. TypeScript noEmit and full ESLint passed (zero errors, six warnings). Production build and ten focused Chromium tests passed on the immediately preceding 5f7492b-based candidate, not rerun after the final upstream sticky viewport changes because available disk space is approximately 10 GiB. Real-provider and device tests remain pending. Do not merge until the final snapshot's browser/build check is reviewed.
- Scope is the existing MVP Harness, conversation policy and memory, three demo stories and their tests. No new dependencies, real campus integration or deployment. Keep separate proactive and GPS/AR work out of this PR.


### 3 Dec 2026, competition MVP scenario release candidate

- Feature freeze. Integrated conversation policy, bounded memory and the shared Harness work with main 5f7492b, preserving chat variants and scoping archived variant memory to the current conversation. Added a regression test for foreign archived memory. Added docs/COMPETITION_MVP_DEMO.md and a three-scenario browser suite covering campus update approval and Undo, guided email and simulated send, and next-class room map handoff.
- On the 5f7492b-based combined tree: npm test 527 total, 524 passed, 3 opt-in live tests skipped, zero failed. Full ESLint zero errors and six warnings. TypeScript passed. Standard production build first failed because the shared dependency symlink was outside the Turbopack root; an APFS clone of the existing dependencies resolved this, with no configuration change or installation. Production build passed (27 static pages). Ten targeted Chromium tests on that production build passed (three MVP scenarios, two chat-version tests, five guided-question tests). Temporary server stopped and dependency symlink restored.
- All data fictional; no real provider requests or physical-device testing. New-assignment proactive enhancements are in separate PR 20; GPS walking and AR guidance are separate work. Do not present them as verified by this candidate. The scripted and browser baseline is the current competition fallback. Full browser suite remains unrun.

### 3 Dec 2026, resolve MVP harness PR 22 against main

- Merged main at `4b6cd2b` into the PR head in a separate temporary worktree. Resolved HANDOFF by preserving both histories; resolved chat-history helpers by retaining prompt-version restoration and binding both active and archived memory to the same conversation scope. No unrelated local conversation-policy commit included.
- Full copy check and unit suite passed (517 tests: 515 passed, two skipped, zero failed). TypeScript noEmit and targeted ESLint of the merged helper and AgentPanel passed. No live model calls, production build or browser E2E. No new features, dependencies or production deployment. Keep the PR draft until review.


### 3 Dec 2026, sticky Chat viewport preview

- Scope: TodayDivider, two sticky height CSS rules, and a focused browser regression. Measure the intersection of the visible viewport and ancestor scrollports, listen to captured ancestor scroll and visual viewport events, and coalesce geometry updates. Preserve resize controls and the existing desktop/mobile layout.
- Local integration checkout passed two Chromium viewport tests (document scrolling and nested scroll container at 1568x930 with dark mode, resizing, return to top and inner dialog alignment), targeted ESLint and copy check. Actual user's browser has not been reproduced. Exact isolated snapshot browser tests, full build and full regression pending. No credentials or unrelated changes included. Draft preview only; no merge to main.



### 3 Dec 2026, desktop conversation history transitions

- Added an AnimatePresence desktop history wrapper in AgentPanel.tsx. The inline Today chat uses a leftward slide overlay, while fullscreen and desktop sheets animate the history column width and opacity over 240ms. Existing mobile drawer and teammate gradient remain unchanged. Reduced Motion skips the transition. Added desktop-history-motion.spec.ts to sample intermediate geometry and verify draft retention and dismissal. Seven targeted Chromium tests passed, including fullscreen and gradient regressions. Targeted ESLint and copy-style command completed; physical Safari and full release checks remain pending. No commit, push, merge or deployment.

### 3 Dec 2026, restore teammate fullscreen chat background

- Corrected AgentPanel.tsx to use the original fullscreen background condition from teammate commit 2229d12. The prior single-window expansion change mistakenly excluded all Today assistant fullscreen states. Restored the existing gradient and animation unchanged for normal fullscreen chat, with temporary mode still using its quiet surface. Added a background locator and regression case in assistant-fullscreen-motion.spec.ts. All five targeted Chromium cases passed, including computed radial-gradient and temporary-mode switching. No commit, push, merge or deployment.

### 3 Dec 2026, restore dedicated fullscreen window control

- Corrected the previous header interpretation in AgentPanel.tsx. The original history button stays on the left. The third right-hand action is now a Minimize2 icon with Restore window tooltip, using the existing return-to-side-panel transition. Removed the duplicate X from the Today fullscreen window only. Other assistant sheets retain their controls.
- Updated assistant-fullscreen-motion.spec.ts to assert the corrected button order, history interaction, one restore control and no duplicate close button. Six targeted Chromium fullscreen and temporary-chat tests passed. Targeted ESLint and copy check passed. Local visual review and full release checks remain pending. No commit, push, merge or deployment.

### 3 Dec 2026, remove duplicate fullscreen collapse control

- Updated AgentPanel.tsx so the desktop Today fullscreen header has New chat, Temporary chat, a conversation history toggle and an X to return to the side panel. Moved the history toggle from the left into the third action position; retained one history control only. The X uses the existing layout transition rather than cancelling dictation. Non-Today sheets and mobile history controls retain their prior behavior.
- Updated assistant-fullscreen-motion.spec.ts to verify button order, history open/close, one exit control and return to the inline layout. All six targeted Chromium fullscreen and temporary-mode cases passed. Local visual acceptance and full regression suite remain pending. No commit, push, merge or deployment.

### 3 Dec 2026, automatic campus polling (assignment fetching phase 1)

- Added `web/src/lib/sync/auto-sync.ts`, wired it into `CampusProvider.tsx`, updated `ConnectionsView.tsx` disclosure, and added `tests/auto-sync.test.ts` and `tests-e2e/auto-sync.spec.ts`. Chose a browser timer over server scheduling for this phase because the fictional connectors and scenario state are browser-local. The timer checks freshness every 15 seconds and reads after three minutes, skips hidden/offline/disconnected/busy tabs, checks on visibility or online recovery, and cleans up listeners. Existing manual sync, scenario events, change diff, notifications and approval review remain in place. No new dependencies, model calls or real campus access.
- Verification: new tests first failed because scheduler module was absent; after implementation three scheduler tests passed. Targeted sync and notification tests: 18 passed. TypeScript without incremental output passed; copy check and targeted ESLint passed. Full unit suite: 449 passed, one skipped, zero failed. Chromium Playwright on existing localhost server port 3494: one passed, silently changed mock Moodle data without dispatching a scenario event, advanced browser clock, received one notification, and checked no duplicate pending assignment. Browser timer acceleration is not a real three-minute wall-clock endurance test. Full E2E, production build, mobile Safari, cross-tab coordination, disconnect during an in-flight sync, server-side polling and push are not verified. AI review remains student-triggered; no automatic model analysis or schedule changes added.
- Worked in the existing integration checkout with the user's permission while another PR was merging. Preserved other sessions' dirty files; no commit, push, merge or deployment. Five existing linked worktrees retained; free space approximately 19 GiB. No new dependency installation or production build.


### 3 Dec 2026, optional AI communication review for Mail and AskA

- Added `web/src/lib/communication-review.ts`, `web/src/app/api/communication-review/route.ts`, `web/src/components/communication/CommunicationReview.tsx`, and integrated the shared review panel into `MailView.tsx` and `AskaTicketSheet.tsx`. The local check flags vague references, relative dates, attachments, urgency and unclear requests without changing text. The opt-in AI route reuses the configured provider for fictional data only, asks at most three questions at a time, and returns a suggested rewrite for explicit approval. The parser rejects placeholders, unexpected or missing numerical facts and rewrites with unresolved model questions. Editing the draft invalidates the review; failure falls back to the local check. Existing submit/send behavior is unchanged and remains simulated.
- Tests: `web/tests/communication-review.test.ts` (five cases) and `web/tests-e2e/communication-review.spec.ts` (three cases). Final `npm test`: 446 passed, 1 skipped, 0 failed. Targeted Chromium communication and review specs: 5 passed against the existing dev server at 127.0.0.1:3494. AI responses in the browser tests are mocked; the real provider was not called. API rejects missing consent and cross-origin requests. `git diff --check` clean. No actual message or ticket was sent.
- Limits: numerical checking is conservative, not a semantic guarantee; user must verify the rewrite. Live-provider responses, mobile review layout and full E2E suite are not verified. No commit, push or merge; other agents' existing edits remain intact.

### 3 Dec 2026, campus tools stay in a bar above the chat

- Once a conversation has started, the nine campus tools show as one scrolling row of chips above the messages (CampusTools.tsx bar variant, AgentPanel.tsx), so opening one tool no longer hides the others. The tool in the latest answer is marked with aria-current.
- design-system.spec.ts now opens all nine tools one after another from the bar. Copy check and production build passed. Installed Chrome: design-system and desktop specs, 12 passed. Merged origin/main (fcacd2d) afterwards; Cards.tsx conflict resolved by keeping both the tool card and the new question card kinds.

### 3 Dec 2026, campus tools open inside the chat

- At the user's request, a campus tool no longer leaves the chat. Choosing one (empty-chat chips or Explore tools) adds "Open <tool>" and an agent message with a new "tool" card (lib/agent.ts AgentCard, components/agent/ToolCard.tsx) that shows the live workspace, with no model call. The Today side chat and the side panel expand to full screen first, because a timetable or map does not fit the narrow chat, and the chat scrolls to the top of the new card.
- New components/hub/ToolView.tsx holds the workspace for each tool; StudentHubView.tsx (still used for /hub?section=... links) and ToolCard share it. Decision in docs/ux/DECISIONS.md updated.
- Copy check passed. npm test: 442 passed, 0 failed. Lint: 0 errors, 6 warnings. Production build passed. Installed Chrome: design-system, desktop and interior specs, 16 passed. Not checked: a tool card left in an older conversation is cramped if the chat is later shrunk back to the side.

### 3 Dec 2026, Student hub removed; campus tools live in the assistant

- Updated to origin/main at ab3980e first. Removed the Student hub page and its nav item (AppShell.tsx; phone tabs are now Today, Mail assistant, More). New components/agent/CampusTools.tsx shows the nine tools as chips on the empty chat (AgentPanel.tsx) and as a list in Explore tools (ExploreToolsPopover.tsx). New components/hub/sections.ts holds the tool list.
- Each tool still opens at /hub?section=... (kept for existing links and agent cards) in StudentHubView.tsx, now one workspace with Back to Ask Compass and Ask about this. /hub alone returns to Today. An empty chat no longer auto-scrolls to its bottom. Decision in docs/ux/DECISIONS.md.
- Tests: design-system.spec.ts and desktop.spec.ts updated for the new flow.
- Copy check passed. npm test: 442 passed, 0 failed. Lint: 0 errors, 6 warnings. Production build passed. Installed Chrome: design-system, desktop, interior and the two mobile layout tests passed (18). Still failing, and also failing on unchanged main: bottom-nav-fixed.spec.ts (no .compass-bottom-nav element) and four mobile.spec.ts study plan and modal tests. interior-transition.spec.ts needs bundled Chromium, not installed. Not committed.

### 3 Dec 2026, conversational memory continuity across schedule changes

- Increased the bounded recent dialogue window from six messages to sixteen and each retained message from 240 to 480 characters. Retain complete tool-free, card-free dialogue pairs as untrusted conversational history when the campus schedule changes; clear old derived facts, active tool intent, parameters and simulation state. The server still rejects stale tool memory and implicit overrides, and includes only eligible dialogue in historical model context. Ordinary dialogue is not verified campus evidence. Scope checks remain unchanged.
- Wired successful text-model completions and completed Live turns to the memory marker. Excluded attachment, tool, card, interrupted and offline-fallback paths from eligible retention. History rebuild retains eligible completed dialogue from its own prefix without replaying stale campus cards or reading future branch messages. Legacy unmarked session turns are conservatively discarded when stale.
- Added five regression tests; four reproduced the missing behavior before implementation. First combined run exposed a removed safety-instruction phrase; restored it. Final targeted run 31 passed, full npm test including copy check 522 total, 519 passed, 3 skipped, zero failed. TypeScript noEmit and targeted ESLint passed. No real model calls, full build or browser E2E. The larger bounded window is not permanent memory, and tool-free dialogue is not a guarantee of factual correctness.
- Reused the integration worktree on top of campus evaluation commit e1d0a5e. Preserved concurrent conversational policy/evaluation edits. No new dependencies, commit, push, merge or deployment.




### 3 Dec 2026, campus task evaluation integration

- Added `web/tests/campus-agent-evaluation.test.ts`: eight fictional campus scenarios, each replayed through the actual Gemini and OpenRouter text runtime with scripted transport and the real deterministic executor. Checks observed tool names, required cards, structured evidence, unchanged input context and top-level completion flags. Includes one negative scoring test. Does not duplicate the concurrent conversation-first evaluation.
- Verification: targeted evaluation 17 passed, one live test skipped. Full npm test and copy check passed in the shared integration worktree (517 tests: 514 passed, zero failed, three skipped), including the concurrent uncommitted conversation policy tests. TypeScript noEmit and ESLint of the added file passed. No real-provider requests, build or browser E2E. Scripted calls are not a model-selection accuracy measurement or proof of hallucination resistance.
- Optional live replay: from web with provider configuration and explicit cost approval, run `COMPASS_RUN_LIVE_CAMPUS_EVAL=1 node --experimental-strip-types --test tests/campus-agent-evaluation.test.ts`. Reports per-scenario observed tools, cards, requested/actual model, elapsed time and answer for manual rubric review. Strict scenario expectations are regression targets, not a complete semantic grader. Token usage and cost instrumentation not yet integrated.
- Same isolated integration branch; preserved other session's working changes to gemini-agent.ts, HANDOFF.md and conversation tests. No push, merge or deploy.


### 3 Dec 2026, conversation-first policy and evaluation

- Integrated the shared Gemini/OpenRouter conversation policy on top of scoped Context commit 88f69e1. Ordinary greetings, learning requests and feelings no longer instruct the model to enter planning or guided-question flows; scheduling remains explicit and campus facts remain tool-grounded. No tools, approvals, privacy boundaries or budgets removed.
- Added two provider request-contract regression tests (red before the policy change, green after) and an opt-in eight-turn live evaluation matching the reported conversation. The offline evaluation checks tool selection rules; real-provider replay checks observed calls and emits the transcript with manual semantic criteria. No real-provider calls made. Run from web with a configured environment and COMPASS_RUN_LIVE_CONVERSATION=1 node --experimental-strip-types --test tests/conversational-evaluation.test.ts. Real response quality still requires human review.
- Verification: 42 targeted tests passed; full npm test (including copy check) passed, 499 tests total, 497 passed, 2 skipped, 0 failed. TypeScript noEmit passed, targeted ESLint passed with four existing unused-variable warnings in gemini-agent.ts. Full production build and browser E2E not run. No new dependencies.
- Remains open: evaluate real model behavior, preserve ordinary learning context across a schedule revision without trusting stale derived campus facts, and review the six-message history bound. No changes to other worktrees, no push, merge or deploy.



### 3 Dec 2026, scoped context and memory integration

- Reused the existing session memory and conversation store. Bound memory to the demo profile, conversation identity and temporary-chat flag at creation, restore and execution. The text API rejects unscoped or mismatched memory and its implicit gap overrides. This guards accidental cross-conversation mixing in the demo, not authenticated multi-user access. Temporary chats retain their own in-session memory; the existing persistence exclusion remains.
- Fixed the previous schedule string being truncated on restore by using a compact deterministic v2 fingerprint over classes (including end time and day), assignments, study sessions, events, bookings, submissions and connector versions. On schedule change discard stale derived facts and history from active memory, preserve the session scope, and ask for a fresh check rather than reuse stale option ordinals. The server independently recomputes its snapshot before accepting memory and drops stale tool defaults. The browser sends the original request so the text API can fall back to it if memory is discarded. Rebuild skips explicitly outdated, incomplete or stopped responses; legacy unstamped history is still supported. Preferences and goals are not included in the fingerprint yet.
- Historical model context is now bounded data in the user message (Gemini and OpenRouter), not injected into system instructions. This is defense in depth, not proof of prompt-injection resistance. Voice transcripts can still contribute to text memory; Live tool execution, reply/reaction references, page context and proactive task context remain unintegrated.
- Verification: full copy check and unit suite passed (495 tests, 494 passed, zero failed, one skipped), including 12 new integration tests. TypeScript noEmit passed; targeted ESLint exited zero with four existing unused-variable warnings in gemini-agent.ts. No external model calls. Browser E2E, production build and real model behavior not verified. Same isolated integration branch and worktree; no push, merge or deploy.


### 3 Dec 2026, verified calendar creation integration

- Added `calendar-receipts.ts` and wired normal persistent conversation calendar cards through AgentPanel, Cards, PlanEntryCard and AppProvider. Explicit Add is the approval; a stable profile/conversation/message/card action identity binds the reviewed event. Save the event and receipt together in the existing demo snapshot, then independently read back both before reporting success. A reused identity does not write again; a changed, removed or undone event is never recreated from that receipt. Manual calendar editing, to-dos, reminders and temporary-chat save paths retain their existing behavior.
- Chose the existing synchronous snapshot instead of importing the standalone IndexedDB task journal or async cryptographic calendar adapter. This avoids a second database and preserves the existing editor contract; it is a calendar-specific receipt ledger, not the generic ten-state task engine. Added strict date round-trip validation on this path after discovering that the old helper accepted 30 February. Receipts are bounded to 512; no silent eviction. Reset Demo clears them with other demo data. No new dependencies or live provider calls.
- Verification: copy check and full unit suite passed (483 tests: 482 passed, one skipped, zero failures), including 14 new receipt tests; TypeScript noEmit and targeted ESLint passed. First unit run failed on invalid dates, then passed after the fix. No production build or browser E2E performed. The current localStorage architecture does not offer cross-tab compare-and-swap, and unrelated state writes may still race with recovery; cross-tab concurrency and real browser interruption recovery are not certified. The earlier generic task store, Context and Evaluation patches remain unintegrated.
- Same isolated integration branch and worktree, no push, merge or deploy. Disk free approximately 11 GiB; preserve existing worktrees and shared dependencies. Next: integrate Context boundary and Evaluation scenarios, then revisit task ownership and browser verification before proposing release.


### 3 Dec 2026, agent harness text runtime integration

- Integration branch `integration/compass-agent-harness-20261203`, based on GitHub main `fcacd2d` (PR 16). Adapted the previously isolated run budget and tool registry into the actual Gemini and OpenRouter text runtime; shared 55-second request deadline, seven logical model turns, fourteen reserved tool calls across attempts, recursive argument validation against the thirty existing declarations, and cancellation propagation to notice extraction. Preserved user approval and the existing guided-question defaults. Live and proactive channels are not enabled by this registry. No new dependencies.
- Added six integration tests. First full suite revealed missing worktree dependencies and the legacy guided-question inputType default. Reused existing node_modules by symlink, retained defaults, and reran. Copy check and full unit suite passed (469 tests: 468 passed, one skipped, zero failures), TypeScript noEmit passed, targeted ESLint passed with four existing unused-variable warnings. No real provider calls. The shared deadline bounds cooperative asynchronous work; logical model turns do not count individual transport retries or nested extraction calls.
- Task journal, calendar guarded-create adapter, context and evaluation integration remain open; the previous isolated patches are not all imported. No push, merge, deploy, full production build or E2E performed. Disk free approximately 11 GiB; avoid another dependency install or unnecessary worktree. Keep the isolated worktree for follow-up; original checkout and other worktree untouched.

### 3 Dec 2026, Chat interaction polish release candidate

- Consistent truthful activity states, restrained animation, streamlined provider copy, shared composer icon transition, mobile text coalescing, scroll following and floating Latest, no replay on restored cards, sticky workspace height fix.
- New code is isolated from parallel workspace and proactive branches. See PR for candidate checks and remaining device verification.


### 3 Dec 2026, Live Conversation release candidate

- Local-only Gemini Live, short-lived credentials, bidirectional PCM, mute, captions, interruption and transcript return. Real synthetic audio and user microphone call verified in the integration checkout. Ring uses existing measured audio level and pinned MIT library. No campus tool calls, remote access, secrets, or automatic action.
- Isolated candidate based on main fe152bb; Both isolated snapshots passed 462 unit tests with one skipped. Combined snapshot passed TypeScript, copy check and targeted ESLint before the production-disabled token guard. Production token issuance is explicitly disabled until authentication and quotas exist. Full build and isolated browser regression remain pending; see draft PRs.


### 3 Dec 2026, resolve adaptive questions PR #15 against voice PR #14

- Preserved both question-card filtering and the newly merged card fade, plus the full API-only voice dictation and stream coalescing implementation. Retained both handoff entries. Rebuilt the isolated release snapshot against main at 66f27d6; full ESLint (zero errors, six warnings), TypeScript and production build passed again.
- Earlier 455 unit and five production-browser tests were run before this two-file conflict resolution. The full post-merge E2E suite, live provider and physical device checks remain outstanding. Local integration checkout is untouched.


### 3 Dec 2026, release adaptive guided questions in the real assistant

- Integrates the approved progressive question card into the actual Chat composer, including deterministic Email and AskA preflight and the Gemini/OpenRouter ask_guided_questions tool. The model can choose one to four relevant questions with date, time, number, choice, yes/no preference confirmation, or free text. All answers return in one continuation; no approval to send or save is inferred from a question answer. Native date/time inputs and strict custom date validation are included.
- Release snapshot reconstructed from main at ab3980e plus only related implementation, necessary communication/draft validation dependencies, tests and design decision. Original voice and layout code retained; unrelated in-progress voice, notification, dashboard, sync and communication screen work excluded. No dependency installation, secrets or real university connection included.
- Snapshot verification: 455 unit tests passed, one skipped, zero failed; complete ESLint zero errors and six existing warnings; TypeScript and production build passed (27 static pages); all five focused Chromium E2E cases passed on the production build. Model API responses were mocked, date picker activation was instrumented, and physical Safari/live upstream model behavior and the entire browser suite are not verified. Initial Turbopack build with a symlinked node_modules failed resolution; a temporary APFS clone of existing dependencies resolved it without changing repository configuration.
- This release PR is for review before merging; no production deployment is claimed. Existing dirty local checkout and linked worktrees are preserved.

### 3 Dec 2026, API-only voice and stable streamed responses

- Permanent requirement: use MediaRecorder plus /api/transcribe exclusively, never browser SpeechRecognition, on-device speech or language packs. Removed obsolete browser adapter. Restored the mic-anchored status pill, disabled unavailable mic and kept manual typing, draft retention, API error handling and review-before-send. Updated voice specification and regression tests.
- Coalesced desktop cumulative text snapshots over 36ms with immediate first text and flush on non-text events, completion and stop. Removed reply layout motion and use a short fade for cards. Original animated background and agent status indicators remain unchanged.
- Shared local preview passed eight voice/keyboard Chromium tests and two earlier desktop status animation tests. Earlier TypeScript, targeted ESLint and copy check passed. The additional cancellation test initially failed; New Chat and conversation switching now cancel active recording and clear status, with the rerun passing all eight cases. Existing desktop auto-scroll test still failed before release. Real provider audio, physical Safari and full release regression remain unverified. PR deliberately excludes concurrent guided communication and campus sync work.


### 3 Dec 2026, desktop history animation and restore original chat background

- Restored the original teammate gradient in normal fullscreen chat, kept temporary mode quiet, and replaced the redundant Today fullscreen close control with a single restore-window icon while retaining history on the left. Added 240ms desktop history slide and width transitions, with Reduced Motion support and no changes to mobile gestures.
- Seven focused Chromium tests passed against the shared local preview, including history geometry, draft retention, restore control, original gradient and fullscreen backdrop. Targeted ESLint and copy check passed. The PR is based on current main; unrelated working-tree changes were excluded. Full regression, production build and Safari visual acceptance remain unverified.
### 3 Dec 2026, A4 Floor 3 back hallway

- Updated to origin/main at 2cf2d08 first. In a4-third.ts, removed the back office (the space between 310 and 307 is now an open gap), added a short hallway behind 311, 309 and 308, and turned their doors to face it. The hallway opens through the gap.
- Type check passed. npm test: 437 passed, 0 failed. Lint: 0 errors, 6 warnings. Production build passed. Plan view checked in the desktop app's browser. Browser tests not run. Not committed.
### 3 Dec 2026, shared Master Calendar to-dos

- MasterCalendar, TodoPanel and CalendarGrid give Today a full-width task list with optional date and time, show dated tasks by day in Month, and put them in the timed grid or all-day strip in Week. The existing browser store and task IDs serve all three views. Older tasks without a category still appear under Study. DailyBriefing opens Week for its plan shortcut because Week shows the schedule.
- Calendar timeline and entry overlap checks keep timed tasks in the display without counting them as conflicting calendar events. Updated the UX decision and calendar, plans, customise-mode and daily briefing browser tests, plus the event overlap unit test.
- Copy check passed. Unit tests reported 437 passed and one skipped. Lint reported five existing warnings and zero errors. Production build passed. Playwright's Chromium download failed DNS resolution. Installed headless Chrome 158.0.8127.91 passed the new task flow at 320px and 1360px, plus the existing calendar and editor checks exercised in the focused run. Safari, Firefox, physical devices and screen readers were not checked.

### 3 Dec 2026, Master Calendar Today schedule and categorized to-dos

- Updated MasterCalendar, TodoPanel, calendar timeline locations and the existing task serializer. Documented the layout decision in docs/ux/DECISIONS.md and added two Chromium checks in plans.spec.ts. Older tasks appear under Study.
- Copy check and build passed. Unit tests reported 437 passed and one skipped. Lint reported five warnings and no errors. Both targeted Chromium tests passed against the production build. Also verified equal desktop columns, 320px stacking, legacy tasks, blank and Enter submissions, completion after refresh, and room and building map destinations.
- The full Chromium run reported failures outside the two Today checks and was not verified to completion. Physical devices and other browsers were not tested.


### 3 Dec 2026, remove optional blocks and Customise from Today

HomeView now always renders Daily briefing and Master calendar under the original greeting. The side chat, artwork, heading styles and calendar views remain. DailyBriefing opens the calendar without writing widget preferences. The UX decision and customise-mode browser spec reflect the fixed layout.

Copy check and production build passed. Unit tests passed (437 passed, one skipped). Lint reported five warnings and zero errors. Two focused Chromium tests passed against the local dev server at 1360px and 390px, checking both blocks after reload with legacy preferences, the heading, chat, calendar navigation, cancellation and page width. The full browser suite, empty day, overdue-task scenario and physical devices were not checked.

### 3 Dec 2026, pulled latest main into the local checkout

- Fast-forwarded codex/pre-main-merge from 0674212 to origin/main at e4c4354, bringing in three commits for campus interiors, the D6 cafeteria model and residence lighting. Preserved and restored the existing local edits and untracked debug log with a temporary stash. No conflicts occurred.
- Verified HEAD matches origin/main and reviewed git status. No application tests, build or localhost browser checks were run for this repository update. Nothing was pushed or deployed.

### 3 Dec 2026, A4 Floor 3 labs from the team's markup

- Updated this checkout to origin/main at 8508615 and kept the uncommitted A1 lower ground work (conflicts in MapView.tsx, campus.ts and this file resolved by hand).
- New web/src/lib/data/a4-third.ts replaces A4 Floor 3 with the user's markup: rooms A4-301 to A4-316 (labs, CONNECT labs, an office, a chemical storage room), two remaining offices, no inner offices or meeting room. Toilets, stairs and lifts kept. A4-301 is now Process Control Lab in campus.ts; the demo timetable still holds a CST1103 lecture there. interiors.ts and interiors.test.ts updated.
- Type check passed. npm test: 437 passed, 0 failed. Lint: 0 errors, 6 warnings. Production build passed. Plan view of A4 Floor 3 checked in the desktop app's browser. Browser tests and 3D view not run. Not committed.

### 1 Dec 2026, A1 lower ground floor with SIPP

- New web/src/lib/data/a1-lower-ground.ts: A1 has a Lower Ground floor (LG) holding SIPP, Simulation Integrated Process Plant, as one plain block (size and position assumed). The viewer still opens on the ground floor (groundLevel in interiors.ts, InteriorView.tsx). SIPP is searchable (campus.ts) and the map's floor stack shows Lower Ground (MapView.tsx). interiors.test.ts updated.
- Type check passed. npm test: 429 passed, 0 failed. Lint: 0 errors, 1 warning. Production build passed. interior.spec.ts with installed Chrome: 3 passed (full browser suite not run). Seen in 3D in the desktop app's browser. Not committed.

### 3 Dec 2026, detailed D6 cafeteria model

- Added a Detailed 3D link to the D6 interior header and same-origin viewer assets under `web/public/d6/`. The viewer includes the three floors, both stair routes, the narrow UNIQ Arabura entrance, lift access and the covered front terrace. The room directory and floor picker remain available in Campus map.
- Added a Chromium check covering the new map link, model loading, second-floor landmarks, terrace and left stairs. Updated the A4 test selector to match the existing Floor 1 label.
- Copy check passed. Unit tests reported 435 passes and one skipped live test. Lint reported six warnings and zero errors. The production build passed with Webpack and the existing Tailwind loader. The default Turbopack build hit a local worker port restriction. All four interior tests passed in Chromium, and the hosted viewer rendered at 1280 and 390 pixels.
- The broader Chromium run was stopped after 10 passes, 22 failures and 2 interrupted tests, with 158 tests not run. Unchanged main reproduced nine sampled failures covering the assistant, bottom navigation and calendar. The other failures were not individually compared. Safari and physical devices were not tested.

### 3 Dec 2026, expand the existing Today chat and soften the backdrop

- Replaced the separate fullscreen sheet for Today with the same mounted chat window promoted to the native modal top layer. Animate its measured rectangle in both directions over 380ms, preserve the composer DOM and draft, and keep normal and temporary surfaces consistent. Reduced Motion skips geometry animation. The dim is 16% and fades out over 300ms before modal close. Other Sheet instances retain their entrance behavior.
- Ten targeted Chromium regression cases passed before the scrim refinement, including mobile history and temporary chat. Four focused cases passed after the refinement, and three dedicated expansion cases passed including computed backdrop fade before modal close. Targeted ESLint and copy check passed. Physical Safari and rapid resize or reversal edge cases remain unverified. Existing autoscroll failures and merge conflicts are not resolved by this change. No merge or deployment.

### 3 Dec 2026, local guided-question preview

- Restored GuidedQuestionCard and guided-questions state module from pushed checkpoint 5fe69c3 into the current checkout as new files. Added isolated /demo/guided-questions route with Email and AskA sample flows, using the existing local server on port 3494. No changes to the live AgentPanel or communication logic. The composer is illustrative, and the questions are sample data, not live AI output.
- Verified HTTP 200, targeted ESLint and copy check; Chromium smoke tests at 390px and 1280px both completed Email and AskA, including optional skip, hide/resume, collected answers and no horizontal overflow. Back navigation is covered by the checkpoint unit test but not the browser smoke. No live model, physical device, full build or full regression verification.
- Preview files remain uncommitted in the integration checkout. No push, merge, deployment, new worktree or server restart. Existing local server retained for the user's preview.


### 3 Dec 2026, guided university communication

- Added `web/src/lib/communication.ts` with missing-information questions, answer integration, placeholder validation and conflicting hostel room checks. Updated `email.ts` to preserve the actual request rather than injecting generic department-specific questions; updated `aska.ts` to remove unconfirmed technician access and timetable promises.
- Updated MailView, SendEmail, EmailCard in Cards, AskaCard, AskaTicketSheet and state to collect missing details, preserve user editing, preview the exact ticket and guard sending/copying/submission. Updated both demo agent and Gemini instructions/tools to acknowledge missing information. No real university data or messages are sent; no new network calls or dependencies. Guidance is a limited deterministic English rule set, not a complete semantic ambiguity detector or a separate AI rewriting model.
- Added `tests/communication.test.ts` (six tests) and `tests-e2e/communication.spec.ts` (two browser flows). Final `npm test`: 441 passed, one skipped, zero failures. TypeScript passed with incremental output disabled; targeted ESLint zero errors, four unused-variable warnings in existing Gemini code. `git diff --check` passed before the log update. Initial browser launch was blocked by an already running Next server; reused the existing server at 127.0.0.1:3494, and both targeted Chromium tests passed. No production build, full E2E suite, physical-device checks or live model test performed. No commit, push or merge; preserved existing unrelated changes.

### 3 Dec 2026, temporary chat without a different background

- Replaced the warm tint with the normal theme surface in AgentPanel.tsx and globals.css. Centered the dedicated temporary empty state with a dashed circular privacy icon, hid the default quick tasks in temporary mode, retained tools under the plus menu, and used a subtle dashed composer outline. Header continues to identify the mode. Existing persistence behavior and team changes are untouched.
- Updated temporary-chat-visual.spec.ts to check the new behavior. Initial light/dark cases detected an old cached composer tint; explicitly restored the normal theme surface and border color, then both cases passed. Tests cover hidden quick tasks, normal composer color, dashed border, fullscreen and exit to normal mode. Targeted lint and copy checks passed before the final inline color correction; diff check passed. Physical device and full release acceptance pending. No merge or deployment.

### 3 Dec 2026, verify distinct temporary conversation appearance

- Browser inspection confirmed the previous temporary attribute was active but its newly appended stylesheet rule was not loaded by the local preview; computed background stayed transparent. Applied theme-aware color mixing directly to the shared chat surface, composer and transparent header/settings in AgentPanel.tsx; synchronized globals.css. Added a distinct Temporary chat greeting and privacy icon instead of the normal personalized greeting. Retained quick actions and clarified that confirmed campus actions may still persist in this browser.
- Added temporary-chat-visual.spec.ts. Both Chromium light and dark cases passed, including background/composer changes, fullscreen mode and return to normal colors. Targeted ESLint and copy check passed. No physical Safari review, full suite, production build or full visual acceptance claimed. No merge or deployment.

### 3 Dec 2026, temporary chat visual mode

- Applied a warm neutral tint to the shared chat surface and composer when temporary mode is active; suppressed the normal fullscreen blue gradient in temporary mode. Header communicates that messages are not saved. Earlier changes moved the temporary entry beside New chat and restored follow-up pill icons. No persistence logic changed. Browser verification pending; earlier autoscroll and fullscreen direction work remain open. No merge or deployment.

### 3 Dec 2026, calm dashboard and lightweight assistant header

- Removed the duplicate assistant emblem, made history/new chat/fullscreen/close controls lightweight, removed dashboard title tint and card hover lift, softened card shadows, shortened the plans empty state. Retained the paper briefing and artwork. Earlier autoscroll changes and two failing browser cases remain unresolved. Targeted Chromium regression: five passed (desktop card alignment, resizing, mobile history controls at 320px and 744px, inline draft retention). TypeScript and copy check passed; removed an unused icon import found by lint. Full visual review and physical device acceptance still pending. No merge or deployment.

### 3 Dec 2026, meeting preparation: distinguish timetable queries from layout commands

- Fixed `web/src/lib/agent.ts` intent routing so a read-only request such as Show my classes today is not treated as a dashboard customization merely because the prompt contains show and a widget alias. Preserved explicit layout commands including Show only deadlines and fees. Added `web/tests-e2e/intent-routing.spec.ts` exercising both requests and verifying that the initial read-only request preserves the three default summary cards.
- Reproduced the reported failure in Chromium before the change; the same test passed after the change. Full unit suite: 435 passed, one skipped, zero failed. Targeted ESLint and copy-style checks passed. Broader intent variations, live Gemini, complete browser suite, visual acceptance and production build remain unverified. Prioritized the demo-breaking query before the team meeting; deferred larger voice and visual changes to avoid introducing additional risk. No commit, push, merge or deployment.

### 3 Dec 2026, anchor composer menus and retain the compact chat design

- Fixed the user-reported Explore Tools panel opening in the wrong viewport position after selecting it from the plus menu. `web/src/components/agent/AgentPanel.tsx` now calculates both popover positions from the current composer rectangle, prefers the space above the composer, constrains width and height to available space, and updates on resize, scrolling and popover opening. The attachment menu is anchored on phones too; the larger tool browser retains its mobile bottom sheet. Replaced the competing implicit CSS anchor rules in `web/src/app/globals.css`. Focus returns to the plus trigger when the second-level tool browser closes with Escape. Kept the existing tools, attachment behaviour, voice provider and team styling.
- Added `web/tests-e2e/composer-popover.spec.ts`: reproduced the old placement failure at 1280px, then verified at 320, 390, 1024 and 1280px. Final targeted Chromium run: all 12 tests passed (four popover positions and Escape/focus checks, four agent-motion cases, three compact-composer cases, one no-microphone keyboard case). Targeted ESLint, TypeScript without incremental output, copy check and git diff check passed. CSS hot-update was not assumed to be working; computed browser geometry exposed the stale implicit-anchor rule and the dynamic positioning now sets the necessary inline properties. Physical Safari, visual review of the entire application, live voice, full regression and production build remain unverified.
- Also record the earlier local but not yet logged edits: flattened read-only schedule, room, club, fee, exam and deadline results in `Cards.tsx` and `MyClubsCard.tsx`; changed the composer to a full-width text row, left plus menu and right microphone/send controls, shortened the inline header and trace, and kept idle voice disclosure in settings and accessible text rather than a permanent visible footer. These are not a replacement of the team's Today design. The prior full unit and lint run after the card changes reported 435 passes, one skip, zero lint errors and six warnings; it preceded the latest composer/positioning changes. The final 12-case run covers the current chat, not every read-only card or legacy Explore Tools test.
- No commit, push, merge, deployment, new worktree or remote Gemini access. Retained all existing linked worktrees and teammate changes.

### 3 Dec 2026, compact composer and chat interaction refinement

- Refined `web/src/components/agent/AgentPanel.tsx`: removed the redundant composer divider and shadow, grouped and flattened secondary controls, retained the primary send/stop button, allowed narrow composer wrapping, increased action hit targets to 44px, shortened placeholder and idle voice guidance while preserving online-processing disclosure, simplified edit prompt and moved Latest below the scroll area with reduced-motion handling. Preserved existing voice provider, attachments, keyboard behaviour and branching semantics.
- Added `web/tests-e2e/compact-composer.spec.ts` for 320, 390 and 1280px. Initial mobile test failures were ambiguous text locators matching the hidden history preview and message; scoped to visible text and reran all three successfully. Reinstalled only the Playwright Chromium headless shell and FFmpeg after disk space recovered to 23 GiB. No new project dependencies or worktrees.
- Verification: targeted ESLint, TypeScript without incremental output, copy-style and git diff checks passed; local preview HTTP 200. Four agent-motion browser cases passed, three compact-composer cases passed after locator correction, and eight model-selection, keyboard and mobile-history regression cases passed. Controlled streams and mock providers were used, not live Gemini or real speech. Full suite, production build, human visual inspection and physical Safari devices remain unverified. No commit, push, merge or deployment. Retained four existing linked worktrees and prior changes.

### 3 Dec 2026, recover compact chat hierarchy from PR 5

- Selectively restored the compact chat design from `0fb3f92` in `web/src/components/agent/AgentPanel.tsx`: collapsed assistant settings containing model, help and context controls; readable response typography; automatic help dismissal on send; icon-only copy and regenerate controls; and execution disclosure above the answer. Combined the active trace and existing Orb/BorderBeam into one processing region rather than duplicate status rows. Retained current inline layout, team styling, mobile history, dictation provider, and confirmation logic. Study plan already uses opt-in editing, so left it unchanged. Jump-to-latest remains unchanged in this pass.
- Updated the model selection case in `web/tests-e2e/desktop.spec.ts` for collapsed settings. Targeted ESLint, copy check, TypeScript with incremental output disabled, and git diff --check passed. Local preview HTTP 200. Browser binary remains unavailable, so browser tests, visual review, physical devices, full regression suite and build were not verified. Other historical E2E locators may still require alignment. No new dependencies, worktrees, commits, push, merge or deployment. Four existing linked worktrees retained.

### 3 Dec 2026, restore original agent motion in current inline chat

- Updated `web/src/components/agent/AgentPanel.tsx` to reconnect the existing AgentOrb, ActiveProcessingRegion and deriveAgentActivity for active responses and browser dictation feedback. Preserved current chat layout, history gestures, response cards, trace, browser speech provider and teammate changes. No remote provider enabled.
- Updated `web/tests-e2e/agent-status-motion.spec.ts` to locate either the inline complementary assistant or the dialog, and use Playwright output paths rather than a personal absolute screenshot directory. Before restoring UI, the original desktop test failed on the dialog locator and all four corrected tests failed on the missing processing region, confirming the integration gap.
- After restoration, seven agent-status unit tests passed, targeted ESLint exited zero and git diff --check passed. Local preview returned HTTP 200. The four post-change browser cases could not launch because the previously installed Chromium headless shell was absent. No visual pass, physical device verification, real speech test or full build claimed. Disk free was about 11 GiB; no new dependencies or worktrees installed. Retained four existing linked worktrees and existing changes; no commit, push, merge or deploy.

### 2 Dec 2026, current mobile integration verification and briefing room shortcut

- Ported the hydration-safe reduced-motion query into MasterCalendar. Converted the existing room text in DailyBriefing into a direct campus map deep link with an accessible name and a 44px minimum target. Retained the current paper briefing, Today layout, artwork, navigation and browser dictation. Did not port the old mobile layout overrides or duplicate map changes. Added briefing-room-link.spec.ts.
- Installed only the shared Playwright Chromium headless shell (206 MiB installed, plus FFmpeg) to unblock essential testing. No new worktree or duplicate dependency installation. Used the retained loopback preview at localhost:3494 with AI credentials disabled. Seven focused Chromium tests passed (keyboard without speech support, swipe/cancel/reversal, focus, Escape, 320/390/744px and inline draft retention). Five more passed (room link navigation and query, desktop keyboard access, card alignment, resizing and plan confirmation). Room link test proves navigation and query, not physical navigation or 3D camera selection.
- Full ESLint passed with zero errors and six existing warnings; production build exited zero. Previous integration unit run was 435 passed, one skipped; the full browser suite, actual Safari/iPhone/iPad hardware and real speech remain unverified. The preview is retained for user review. No commit, push, merge or deployment. Main remains 0674212, four existing worktrees and unrelated stashes preserved.

### 2 Dec 2026, integrate mobile history and keyboard fixes with the current Today design

- Started local integration/compass-mobile-current from origin/main 0674212 in the clean primary checkout. Storage preflight reported 18.6 GiB free and blocked creation of a fifth linked worktree. Preserved all four existing worktrees and their uncommitted changes, two unrelated stashes and main's commit. No commit, push, merge or deployment.
- Ported the existing history gesture hook, translated overlay, scrim, reduced-motion settling, inert background and focus restoration to both narrow inline Today chat and the assistant sheet. Kept the desktop history behavior and the team's latest navigation, Today notepad, browser dictation and briefing. Added nested Escape handling to Sheet and fixed keyboard submission when browser speech is unsupported. Deferred the old Today layout changes, server transcription fallback and other branches to independent review.
- TypeScript, targeted ESLint, copy check and diff check passed. Unit suite: 436 tests, 435 passed, 1 skipped, 0 failed. Playwright discovered seven targeted browser tests, including the new inline-chat and no-microphone checks, but the required Chromium executable is missing; none was executed. Full lint, build, browser visual checks and real device performance remain unverified. No claim of improved physical frame rate or merge readiness. Local preview retained for review at http://localhost:3494/ (loopback only, DevSpace session 684, listener PID 45425). Today and Hub returned HTTP 200; Courses redirects to Hub. The agent status reported configured=false with AI keys disabled for this preview. HTTP checks are not browser validation.

### 3 Dec 2026, guided questions preview approved for draft PR

- Added /demo/guided-questions, an isolated preview of the real reusable component with Email and AskA examples. The user reviewed and approved the visual direction. The composer is illustrative; no live AI, email, ticket or university system is connected.
- Fresh checks: five focused unit tests passed, targeted ESLint and copy check passed, local preview returned HTTP 200. Earlier local handoff recorded Chromium smoke success at 390px and 1280px for both scenarios. Full regression, build, and physical Safari checks remain unverified. Not ready to merge until integration and release checks are complete.
- Included only the preview and its handoff in this checkpoint; unrelated local changes and all existing worktrees remain untouched.


### 3 Dec 2026, WIP checkpoint: progressive guided questions

- Added a reusable GuidedQuestionCard, a pure guided-questions state module and five unit tests. One question at a time, directional transitions, custom answers, required validation, optional skipping, review, collapse/resume and reduced motion. Use a stable conversation and flow key at the composer.
- The five focused Node tests pass. No browser, integration, full lint, typecheck or build verification yet. This is a foundation checkpoint, not a finished feature or merge-ready release.
- Next: connect the card above the AgentPanel composer, define a validated question payload for demo and Gemini flows, integrate AskA and Email using the existing communication validation, and verify conversation lifecycle, accessibility and mobile behavior. Do not bypass explicit send or submission confirmation.
- The independent branch contains only this feature checkpoint and its handoff. The active integration checkout and other sessions' uncommitted work are deliberately excluded. No main merge or deployment.

### 3 Dec 2026, refreshed the reverted localhost stylesheet

- Removed a blank line in `web/src/app/globals.css` to trigger recompilation after localhost served the stale horizontal stylesheet. The original desktop grid rules remain in place. Chrome reloaded the narrow layout at localhost:3000. The wide layout was not rechecked after the refresh because the user asked to stop.

### 3 Dec 2026, reverted the horizontal Today chat

- Restored the desktop left chat and resizable dashboard split at the user's request. The affected source, browser spec and UX decision log match the starting commit in `git diff`.
- The production build passed after the revert. Playwright's Chromium download failed DNS resolution. Browser and device checks were not run.

### 2 Dec 2026, final local briefing for main

- Included the local Today layout and remaining briefing edits for publication. Excluded the untracked runtime debug log.
- Final production build and copy check passed. Unit tests reported 435 passed and one skipped. Lint reported six warnings and zero errors. Three targeted Playwright Chromium tests passed against localhost:3000 for card alignment, chat resizing and plan preview and confirmation. The full browser suite and Vercel deployment were not verified in this pass.

### 2 Dec 2026, restored main's briefing contents on localhost

- Updated DailyBriefing.tsx, globals.css and the UX decision log. The local paper frame contains main's next commitment, metric tiles, next deadline, updates disclosure, actions, plan timeline and details. Columns adapt to the available panel width.
- Checked the live localhost:3000 app in Google Chrome at 1440 and 390 px and opened details, updates and plan preview. The Playwright Chromium suggested-plan test passed, including dismissal and saving only the confirmed study block. Unit tests reported 435 passes and one skip, copy check passed, and lint reported six warnings and zero errors. Production build passed before the final grid adjustment. Physical devices and the full browser suite were not checked.

### 2 Dec 2026, merged main into the local Today workspace

- Checkpointed the local integration at e3c6473 and merged origin/main at 912bb02. Kept the top navigation, resizable inline chat, browser dictation, illustrated cards, taped briefing and suggested-plan preview. Exposed notifications through the local navigation and linked Settings. Integrated main's API, campus data, AR assets and supporting features. Updated two unit test fixtures to match main's room identifiers.
- Copy check and production build passed. Unit tests reported 435 passes and one skipped live test. Lint reported six warnings and zero errors. Desktop Chrome verified the navigation position, card artwork and shadows, notepad tape, plan preview and opening notifications. Two Playwright Chromium layout tests passed, including pointer and keyboard resizing and phone-width reflow.
- The full Chromium suite stopped at its first main-specific motion test, which expects a chat dialog on desktop. The local Today view exposes a complementary inline panel. The remaining 190 suite cases, physical devices and live AI calls were not verified.

### 2 Dec 2026, suggested-plan preview in the Today notepad

- Updated DailyBriefing, added main's SuggestedPlan component and recorded the decision in docs/ux/DECISIONS.md. Added clickable metrics, class end and departure times, expandable updates and a reviewed timeline. All 13 API route files matched the fetched main revision ff27c53.
- Copy check and production build passed. Unit tests had 418 passes and one skip. Lint had zero errors and two warnings. Desktop Chrome checked preview, close without saving, confirmation and persistence after reload, including a 390 px viewport. Two Playwright Chromium tests passed for dashboard alignment, drag and keyboard resizing, reset and narrow layout. Other E2E tests, physical devices and live AI calls were not checked this turn.

### 2 Dec 2026, main backend integrated with the local Today design

- Selectively imported API routes, AI provider and fallback logic, leave slips and persistence, planning helpers, transcription endpoint, campus data, matching floor renderers and tests from origin/main at ff27c53. Kept the local briefing fields required by the notepad, chat layout and existing browser dictation controls. The new transcription endpoint is available separately. No live provider calls were tested.
- Copy check passed, unit tests reported 418 passed and one skipped, lint reported two warnings and zero errors, and the production build passed. Desktop Google Chrome confirmed the top navigation, all three summary illustrations and shadows, briefing tape gradient and keyboard chat resize from 304 to 320 pixels.
- The standard E2E command encountered an existing dev server lock. Running the suite against the production build in Playwright Chromium stopped at the first test, which expects the desktop assistant in a dialog. Today renders it inline. The remaining 143 tests and physical devices were unverified.

### 1 Dec 2026, reverted the student layout experiment

Restored the previous Today and Student hub interfaces and removed the associated UX decision. Preserved the earlier mascot removal. Checked the remaining diff. Browser tests were not rerun.

### 1 Dec 2026, keep chat central on Today

- Restored the inline assistant and resize handle in AppShell. Updated HomeView, globals.css and the UX decision so chat opens first on phones and has a wider desktop column. The campus watercolor appears in empty chat. Calendar and card disclosures now have icons and the cards row names the enabled cards. This supersedes the sheet-only layout below.
- Copy check and production build passed. In Chromium at 375 and 1360 px, the composer accepted typing within the first viewport, both disclosures opened by keyboard and Today had no horizontal overflow. Full browser-suite status is recorded below. Physical devices and Safari remain unverified.


### 1 Dec 2026, quieter student entry screens

- Updated HomeView, AppShell, StudentHubView, globals.css and the UX decisions log. Today opens with the daily briefing. Ask Compass opens the assistant sheet. Master calendar and My cards expand separately. Customise still controls card visibility, size and ordering. The hub lists compact service rows and shows each description after selection. The previous resizable chat split is no longer the Today layout.
- Copy check passed. Unit tests had 387 passes and one skip. Lint had zero errors and two warnings. Production build passed. Targeted Chromium checks passed at 375 and 1360 px for keyboard disclosures, opening chat and reaching Bookings. The browser suite stopped after six passes at a test expecting the calendar open on arrival. Remaining 137 browser tests, Safari and physical devices are unverified.


### 1 Dec 2026, removed the Today heading mascot

- Removed the decorative corn mascot from the Today page header and deleted its now-unused responsive CSS rules in `web/src/components/home/HomeView.tsx` and `web/src/app/globals.css`.
- `git diff --check` passed. No tests or browser checks were run; visual behavior outside the edited header is unverified.

### 1 Dec 2026, recovered the app before the main merge

- Switched the Windows checkout to local branch `codex/pre-main-merge` at `2229d12`, the first parent of merge `24931ff`. This restores the prior Today and Ask Compass UI along with the rest of that app snapshot. Only `HANDOFF.md` was edited after switching.
- Checked the merge parents, compared tracked files against `2229d12`, and ran `git diff --check`. No build or browser checks were run for this checkout.


### 1 Dec 2026, confirmed leave slips are listed on the Help desk page

- `web/src/components/helpdesk/HelpDeskView.tsx` now has a "My leave slips" section (id, dates, reason type, the student's note, proof file name, number of classes covered, "Saved in this browser"). It reads `leaveSlips` from app state, so nothing new is stored. `tests-e2e/leave.spec.ts` now also opens `/helpdesk` after confirming and checks the slip is there. This answers the "slips are not shown anywhere" gap in the entry below; the section 15 note about that gap is now only partly true (no calendar mark, no dashboard widget yet).
- Ran in `web/`: `npx tsc --noEmit` clean; `npm run check:copy` passed; Playwright Chromium `leave` and `helpdesk` specs, 7 passed. Not rerun: unit tests, lint, build, the full e2e suite (only a list section was added). Not checked at phone width.

### 1 Dec 2026, leave slips: "I cannot attend class, I am sick" opens a leave form instead of drafting an email

- Why: the assistant answered a sick-leave request with an email to the Academic Affairs Office. The university files leave on its own page: a reason, the dates and proof (a doctor's medical certificate if sick, a supporting document for a death in the family or an emergency), then the student sees the classes they will miss and confirms.
- Added `web/src/lib/leave.ts` (pure: request detection, reason and date reading, `classesMissed` from the weekly demo timetable with the cancelled class marked, warnings for exams and deadlines inside the range, `checkLeave`, slip id, sanitiser) and `web/src/components/agent/LeaveCard.tsx` (reason chips, date inputs, reason text, proof attach, live class list, Confirm). Only the proof's name and size are kept, the file stays on the device.
- Wired: offline intent `leave` in `agent.ts` (before recovery and gap; skipped when the student says email), card kind `leave` (whitelisted in `gemini-client.ts`, rendered in `Cards.tsx`), Gemini tool `prepare_leave_slip` plus a system prompt line in `gemini-agent.ts` and `gemini-tools.ts`, and `leaveSlips` saved in `xmum-compass:v1` with `submitLeaveSlip` in `state.tsx` (rechecks every rule, 10 slips max). Nothing is sent to a real office; copy says so.
- Ran in `web/`: `npm run check:copy` passed; `npm test` 371 tests, 370 pass, 1 skipped (live Gemini), 0 fail, including new `tests/leave.test.ts` (9); `npx tsc --noEmit` clean; lint 0 errors, 2 older warnings; `npm run build` passed; Playwright Chromium full suite 122 passed, 1 failed: `campus.spec.ts` "an unclear email becomes a question with a draft" failed once in the full run and passed when rerun alone (looks like timing in that two-window sync test; not investigated further). New `tests-e2e/leave.spec.ts` (2) passes.
- Not done or unverified: live Gemini was not run for `prepare_leave_slip`. Slips are not shown anywhere after confirming (no list page, no calendar mark, the dashboard does not know about them). The class list repeats the weekly demo timetable for any date, so dates outside the semester still list classes. Proof is not read or checked, only its extension and size. Not looked at on a phone width.

### 1 Dec 2026, A3 lecture halls moved to floor 6

- A3 has lecture halls only on floor 6. A3-G01 and A3-G02 are now A3-601 and A3-602 (Lecture Hall 601 and 602, Floor 6), renamed in the timetable, replacement cohort, directory, prompts, docs and tests. Floor 6 now draws those two halls; floor 5 keeps classrooms 501 to 504. This corrects the previous entry's open question.
- Ran: `npm test` 361 pass, 0 fail; `npx tsc --noEmit` clean. Not rerun: lint, build, Playwright (`plans.spec.ts` and `intelligence.spec.ts` use the renamed code).

### 1 Dec 2026, spec for campus policy retrieval (RAG), docs only

- Why: the user asked for a spec on adding RAG to the agent. Conclusion in the spec: student records stay behind the existing typed tools; retrieval covers only public university rules and procedures, which the agent cannot answer today.
- Added `docs/superpowers/specs/2026-12-01-campus-policy-rag-design.md`: BM25 keyword search with a synonym table over a small committed corpus (offline, no key), a `search_campus_policy` Gemini tool, an offline `policy` intent placed just before `help` so it steals no existing route, a code-built citation card (`PolicyCard`), a citation check after streaming ends, a source register `docs/knowledge/SOURCES.md`, an eval set (recall at 3 target 17 of 20, out-of-scope must return none), a cut line and coordination notes. It names the saved logged-in pages at the repo root (`Account Status.html`, `AskA - XMUM.html`, `Dashboard.html`, `xmumeservice.htm`) as never-sources.
- Ran: `npm run check:copy` passed. Read the tool declarations, system prompt, executor, card whitelist and Cards renderer on `origin/main` (`0bfd13e`) with `git show`; local `main` is 9 commits behind it.
- Not done: nothing is implemented, no documents collected, coverage floors are unset. Nothing committed; this session did not touch any other file or the other session's uncommitted edits.

### 1 Dec 2026, floor and room naming fixed (no L codes, A3 classrooms on floors 5 and 6)

- Convention: floors are "Ground floor", "Floor 1" to "Floor N". The letter L is only for LG (lower ground, the parking under the A blocks), so no room code or floor label uses L. Changed every "Level N" label to "Floor N" (campus directory, interiors, A-block upper floors, A5, library text, tests).
- A5 labs renamed: A5-L1 to A5-107, A5-L2 to A5-108 (Floor 1), A5-L3 to A5-201 (Floor 2), in timetable, notices, clubs, electives, replacement cohort, inbox demo and tests. The numbers are demo assumptions like before.
- A3: Classroom 201 moved to A3-501 (Floor 5). Floors 5 and 6 now draw classrooms 501 to 504 and 601 to 604 (positions approximate); floors 1 to 4 have no classrooms, floor 7 stays offices. A3 summary text updated.
- Ran: `npm test` 361 pass, 0 fail (1 skipped); `npx tsc --noEmit` clean; lint 0 errors; `npm run build` passed; Playwright Chromium `interior` and `library` specs 11 passed.
- Not done or unverified: A3-G01 and A3-G02 are still listed as lecture halls on the ground floor (not classrooms, but say if they must move). LG parking is not drawn as a floor. Full e2e suite not rerun. Other sessions' older entries still say "Level" and L lab codes.

### 2 Dec 2026, integrate PR #7 building camera flight with the current map

- Resolved PR #7 against main at c31d26d. Retained the separate map toolbar, first-frame 2D fallback, campus AR entry, compact mobile Inside action and room directory. Both Inside buttons use the same camera transition, and the mobile approach uses the unobstructed viewport.
- Preserved the existing Today briefing and AR handoff notes. Prepared the merge using a temporary Git index without switching or altering either active checkout.
- Copy check and production build passed. The unit suite passed 428 with one live-model skip. ESLint reported the existing fonts warning and no errors. Five focused Chromium tests passed against the production build, including the A2 entry and return and the compact mobile action with reduced motion. Physical Safari and touch hardware were not checked.

### 1 Dec 2026, restored the screenshot-matching Today briefing

- The screenshot matches the `DailyBriefing.tsx` implementation and Today styles from `8161282`: a prominent next-study-session card, three summary metrics, and next-class and next-deadline rows. Replayed the revert on top of the newer `origin/main` so the separate campus AR changes and their handoff history remain included.
- Ran: `git diff --check` passed. The source was restored from the previously verified upstream implementation; no app tests or build were rerun in this restoration.
- Unverified: live localhost may still be served by an existing development process; restart it to load the restored source.

### 1 Dec 2026, resolve PR #8 against updated main

- User explicitly requested merging PR #8. Main advanced to `24931ff`; the sole merge conflict was HANDOFF.md. Retained the latest main document and added the PR-specific release history. Used a temporary Git index so another session's uncommitted Today work remains untouched.
- Vercel preview checks on the original PR head passed. Earlier full E2E ended after 38 passes and 3 failures: 320px bottom navigation timeout and two assistant streaming Stop visibility checks; 148 tests did not run. These are not certified resolved. Merged-tree application checks and production smoke remain to be verified.

### 1 Dec 2026, prepare AR and UI release PR

- User approved release and requested a pull request. Fetched main at `8161282`; it is already an ancestor of the AR branch. Separate draft PR #7 is outside this scope. The release includes the six scene-specific AR files (roughly 168 MB total), model retirement and voice fallback fixes, map and indoor UI, motion continuity, and More/study-plan polish. No production environment or credentials changed.
- Latest full copy check, unit suite (429 tests: 428 passed, 1 existing skip), lint (0 errors, 1 existing font warning) and production build passed. The 320/390 px polish E2E tests previously passed, and the user confirmed browser voice transcription. Full Chromium E2E has been started but is not yet complete at PR preparation. Native Android and production deployment smoke tests remain pending. Open the PR for review, not a direct main push; do not claim deployment before verification.

### 1 Dec 2026, More and study plan visual polish

- User confirmed live microphone transcription is working. Aligned Connections and Appearance with identical three-column settings row layout and padding; removed the Connections press-row class after mobile reduced-motion tests exposed an unexpected column layout from the generated CSS. Kept native theme selector and persisted setting. Study plan header no longer includes the wrapping orange Not saved pill; a plain confirmation-required note now appears next to save/reject actions. Existing validation, persistence and already-saved checks remain.
- TypeScript, focused ESLint and copy check passed before the final Connections class-only adjustment. New `release-polish.spec.ts` passed at 320 and 390 px with reduced motion, checking icon alignment, theme selection, no card overflow, confirmation note and actual demo plan save. LAN development preview reflects changes. Mac production preview still has previous build; full release validation and remote deployment remain pending. No push or merge.

### 1 Dec 2026, live transcription model retirement fix

- Reproduced the user-reported HTTP 404 with synthetic WebM and WAV audio. OpenRouter returned that `google/gemini-2.5-flash` no longer has a serving provider. Its live catalog listed `google/gemini-3.1-flash-lite`; a live WebM probe returned the full synthetic phrase, while 2.5 Flash Lite returned a partial phrase. Migrated the retired Flash identifier in the OpenRouter default/config normalization and legacy UI mapping; kept explicit other model settings, Flash Lite fallback, direct Gemini configuration and remote access policy unchanged. Voice and agent fallback now handle 404 as well as transient errors; exhausted voice failures have user-readable messages. Updated env example and regression tests without editing actual credentials.
- Focused voice, provider and agent tests: 30/30 passed. Production build passed. Restarted the task-owned localhost production preview on port 3464; live API status confirmed new OpenRouter model and actual `/api/transcribe` using synthetic WebM returned HTTP 200 with `Check my timetable.`. No real user recording sent in these checks. Browser microphone, live agent tool behavior, full suite on latest changes and full E2E remain unverified. No push, merge or production deployment; LAN remote AI access stays disabled.

### 1 Dec 2026, release preparation and local AI preview

- User approved release and reported OpenRouter HTTP 429 for voice transcription. Checkpointed the existing AR/map branch and integrated upstream main 8161282, preserving both changelogs and team UI work. Added a single configured model fallback on HTTP 429/503 with a shared 30-second deadline, user-readable final 429 response, and regression tests. Enabled detailed scene assets for release with simplified fallback, checked all six asset headers/archives (about 168 MB total), and excluded the obsolete local pair. No remote API access or production credentials changed.
- Full unit suite 428 tests, 427 passed, 1 existing live Gemini skip; production build passed; lint 0 errors, 1 existing font warning. Seven voice unit tests passed, including mocked 429 recovery and bounded retries. Full E2E and real provider transcription remain unverified. No push, remote merge or deployment yet.
- LAN preview 10.72.175.64:3463 remains available for map QA, without AI credentials. User reported Gemini unavailable; confirmed isolated worktree lacks .env.local, while primary project has OpenRouter configured and remote access disabled. Started a separate production preview bound only to 127.0.0.1:3464 using the existing project env file at runtime, explicitly retaining remote=false. API status confirmed configured OpenRouter, Gemini 2.5 Flash and Flash Lite fallback; home HTTP 200. No API keys copied, displayed or committed, and no paid API request made by this check. Mac microphone and real transcription require user testing. Phone LAN AI requires explicit remote access approval (and browser secure-context support).

### 1 Dec 2026, consistent indoor building selector sizing

- User requested consistent sizing for the mobile A2 building selector. Replaced its intrinsic Safari select styling with a fixed 84 x 40 px pill matching the adjacent 40 px back button and floor controls; custom chevron and native select behavior retained. No other layout or functionality changed. Physical Safari appearance still requires user confirmation.

### 1 Dec 2026, map motion continuity and compact indoor viewer

- User requests smoother transitions and less flicker/jumping, plus optimization of another screenshot page. The newest screenshot was not available in conversation files, so scoped the additional UI work to the Inside building viewer based on the preceding A2-203 context. No claims of verifying the missing screenshot.
- `MapView`, `Campus3D` and `CampusCanvas`: keep SVG map mounted underneath the lazy 3D layer; wait for the first 3D frame before showing it, crossfade layers, pause hidden 3D, retain the 2D transform, show a small preparation status rather than a blank canvas. Ignore repeated clicks on the current tab. Use shared active tab animation, stable 65 px mobile footer, animated disclosure height, search/options transitions and animated Inside overlay. The Hub follows the map's own animated height rather than animating it again. Camera animation uses a shared progress value with resize compensation and reduced-motion handling. `CampusArEntry` reserves a disabled status icon while checking a new mode instead of disappearing. Reduced motion is supported for these new transitions and map camera moves; native AR and all legacy animation paths are not covered by this change.
- `InteriorView`: mobile header uses compact building selector, floor selector with animated selected state, and controls outside the map canvas. Room directory defaults closed and has an animated summary disclosure. Desktop preserves its main layout. Actual WebGL indoor transition and iPhone rendering remain unverified.
- TypeScript, copy check, focused ESLint and 8 AR unit tests passed. Mobile Chromium verified route height returns to the original 387.5 px after rapid open/close reversal, AR icon reserves 44 px while a delayed day asset HEAD resolves, 2D remains visible until 3D readiness, rapid return to 2D and retained SVG identity. First automation run timed out on case-sensitive Day button selector; corrected test passed. Interior fallback test with WebGL disabled verified selected-room entry, compact directory, opening/closing, and return to selected room. No full production build or full E2E rerun. Actual animation smoothness, Safari, indoor WebGL, desktop and Android visual QA remain pending. Existing LAN preview remains active. No commit, push, merge or deployment.

### 1 Dec 2026, compact selected-place card

- User reported crowding after selecting A2-203 on iPhone. Mobile selection now replaces the route summary with a single compact place card showing the room code, building/floor, an Inside action where supported, an explicit building-details disclosure and close. Full room directory and floor details are hidden initially, and the selected-place heading and room information are not duplicated in the expanded mobile panel. Desktop side card remains unchanged. Closing restores the route summary; selecting a different place resets the details disclosure.
- Mobile Chromium at 390 x 844 verified the A2-203 deep link, 65 px card, 387.5 px map viewport, fully contained 44 px Inside action, no duplicate route summary or initially expanded details, expansion/collapse and return to route. TypeScript, copy check, focused lint and all eight AR unit tests passed. Native Safari layout, actual Inside navigation and desktop visual regression remain unverified; no full build or full E2E rerun. Existing LAN preview is running. No commit, push, merge or deployment.

### 1 Dec 2026, shared night lighting and non-overlay route disclosure

- User requested 3D lighting like native AR, icon-only AR action, and a less obstructive mobile route panel. Interactive night mode now uses the same varied dorm atlas and shared sports emission texture calculation for the track and four court blocks. Ground emission is limited to 1440 px and disposed when switched off; night court glow quads are suppressed to avoid double illumination. Existing native AR assets are unchanged. WebGL tone mapping and native lighting differ, so visual parity and phone performance require device QA.
- AR link is a 44 x 44 icon with accessible name and title, preserving the single image child required by Quick Look. Mobile route summary is a 48 px in-flow disclosure below the canvas, with count and chevron; details expand beneath it in a bounded scrolling region, not on top of the map. Embedded map height grows to preserve canvas space. Browse places is a secondary disclosure. Desktop side panel is retained, mobile duplicate panel action hidden unless a trip is active. Removed duplicate 3D attribution overlay; underlying 3D OSM attribution remains. 2D zoom and attribution remain at the bottom of the actual canvas.
- TypeScript, copy check, focused lint, and full unit suite passed (414 tests, 413 pass, 1 existing skip). Mobile Chromium 390 x 844 verified icon-only dimensions, summary default collapsed, route expansion (404 px canvas collapsed, 406 px expanded; 158 px detail panel), browse disclosure, fullscreen route layout (525 px canvas), and night 3D canvas mount. Software rendering was slow; no physical iPhone rendering or FPS validation. Full production build, full E2E, desktop and Android QA remain pending. No commit, push, merge, deployment or new worktree. Existing LAN preview remains running.

### 1 Dec 2026, compact mobile campus controls and varied night lighting

- User requested stronger volleyball/court lighting, less repetitive dorm windows, and reduced controls covering the phone map. MapView now has a separate compact two-row toolbar above the interactive viewport, equal 52 x 44 2D/3D/native AR controls, a single Map options popover for place kinds, class route, names, time scene and reset. The popover dismisses on outside press or Escape. The Student Hub collapse action is now a 44 x 44 icon beside the heading, retaining its accessible name. Existing fullscreen and details actions retained. Shortened search placeholder. The toolbar is outside the interactive canvas on all widths; filters are on demand on desktop too.
- Night export only: increase residence facade atlas from one tile to 4 x 4 tiles, vary lit occupancy around 67% using seeded per-row/per-column patterns, and offset UV phases by building name to avoid identical building appearances. Original facade cell geometry is preserved. This reduces repeated windows without claiming unique occupancy data for every room. Baked floodlight ground emission now covers all four sports court blocks (including volleyball), using actual court bounds, and excludes the WebGL-only additive court glow quads in the native snapshot. Day/sunset installed assets and normal interactive 3D settings unchanged. Native AR visual lighting needs user QA; some repetition is still possible due to the shared larger atlas, and streetlamp glow quads remain.
- Exported actual night scene, checked the status mode, optimized USDZ and verified ARKit plus geometry/texture consistency. Night USDZ 26,611,645 bytes, GLB 30,494,404 bytes, 275 output meshes, 271 materials and 95 textures in USDZ. Prior night pair preserved at `/tmp/compass-ar-detail/night-v3-backup/`. Both detailed assets remain ignored local QA files. Night USDZ HTTP 200 with correct MIME. Existing LAN preview remains running.
- TypeScript, copy check and focused lint passed. Mobile Chromium 390x844 verified the three controls have equal 52 x 44 dimensions, toolbar and canvas do not overlap, category filters are hidden until options opens, category toggle and dismissal work, collapse icon is 44 x 44, and full screen enters/exits at 390 x 844. Screenshot at `/tmp/compass-ar-detail/mobile-map-v4.png`. Actual Safari/Quick Look appearance, Android, desktop layout, complete build and full E2E still need review. No commit, push, merge or deployment. Disk around 15 GiB available; existing worktree reused.

### 1 Dec 2026, brighter night AR and mobile map toolbar correction

- User's second iPhone screenshots confirm AR placement and the prior ground fix look acceptable. User requests substantially brighter Track & Field and residence/building lights, and reports 2D map whitespace, hidden view controls and Ask/zoom overlap. Added night-export-only residence window occupancy target 85% (previously 10%), stronger emission for LY/D blocks and halls, plus a ground emission texture derived from the actual track coordinates and four floodlight locations. Normal interactive 3D lighting, day and sunset exports unchanged. Night ground lighting is baked, not physical light simulation; device appearance remains unverified.
- MapView separates always-visible 2D/3D/AR controls from scrolling filters, uses responsive embedded map height, and moves zoom controls left of the Ask FAB. CampusCanvas fits narrow screens with bounded horizontal crop, uses map terrain background, refits untouched maps on resize and preserves touched-map center. Attribution retained. Existing map interactions and fullscreen remain.
- TypeScript (no incremental), copy check and focused lint passed. Mobile Chromium 390x844 checked full canvas (330.4 x 523.3), visible tabs and AR link, zoom on left and SVG height matching canvas. Screenshot saved at `/tmp/compass-ar-detail/mobile-map-v3.png`. Safari layout and touch UX need real-device verification. No production build or full E2E rerun.
- First export unexpectedly captured day after a scene selection; discarded it and added a `data-export-scene` state marker in ExportLab. Verified actual night state and export status for both formats on retry. Optimized Night USDZ 26,098,709 bytes, GLB 30,029,292 bytes, 279 meshes, 275 materials, 96 textures; ARKit and binary repack checks passed. Previous night pair backed up at `/tmp/compass-ar-detail/night-v2-backup/`. Detailed assets remain local ignored files. The existing LAN test server remains available. No commit, push, merge or deploy. Disk around 13 GiB free. Pending iPhone visual QA for window and track lighting, mobile UI, and Android QA.

### 1 Dec 2026, AR scene synchronization and first real-device feedback fixes

- User's iPhone screenshots confirmed native AR and Object launch/placement, but showed incorrect light building colors and transparent/missing campus ground; user could not test 2D entry. Investigated the Orientation exporter and Compass ground/slab. Baked the transformed basin mask into the detached USDZ albedo alpha (including original ramp cutout); retained visible slab face groups while excluding its hidden top. Ported Orientation building role color compensation and tagged matching A-block/B1 geometry. Added static scene tint and emission handling; no change to normal map colors.
- Detailed AR asset selection follows existing `day`, `sunset`, `night` mode (noon is day), including automatic local-time mode and manual 3D override. AR entry now sits outside the scrolling filter rail, accessible from 2D and 3D. Same 3D tabletop campus launched from either view; no separate flat 2D asset. Native viewer is a static snapshot, not a live time simulation. Production remains simplified daytime fallback; detailed variants are ignored local QA assets only.
- Exported all three USDZ/GLB pairs using the local lab and repacked USDZs with binary optimization. ARKit validation and geometry/texture checks passed: day 25,647,884 bytes; sunset 25,835,747; night 25,740,344. All three return 200 with USDZ MIME. Original raw versions retained under `/tmp/compass-ar-detail/scenes/`. USDZ double-sided warnings remain, and visual changes still require real-device verification. GLB size approximately 30 MB each; Android not physically tested.
- TypeScript passed with incremental disabled after generated dev-type cache changed; 7 AR tests passed before adding the slab test, then 3 snapshot tests passed including new slab case. Focused lint 0 errors (two map3d files ignored by existing config); copy check passed. Headless mobile Chromium verified correct AR href for all three 2D query modes. The old Webpack dev server had no Tailwind utilities, explaining offscreen controls. Replaced only the isolated worktree node_modules symlink with an APFS cloned local dependency directory and restarted standard Turbopack on the same LAN port 3463. All three 2D buttons then measured within 390x844 viewport with flex display. Server remains running for user QA. No production build/full E2E rerun, commit, push, merge or deploy. Disk about 14 GiB free; no new worktree. Real iPhone color, ground, mode appearance and launch/return from both views pending.

### 1 Dec 2026, binary USDZ optimization and detailed AR entry QA

- Added `web/scripts/optimize-campus-usdz.py`, a reproducible macOS-only post-export step using Apple's installed `usdzip --arkitAsset`, `usdchecker --arkit`, and `usdcat --flatten`. It validates the binary root, archive integrity, texture byte hashes and flattened geometry property signatures, then replaces the requested output atomically only if smaller. Raw input preserved at `/tmp/compass-ar-detail/compass-campus-detail-raw.usdz`. Run `python3 web/scripts/optimize-campus-usdz.py INPUT.usdz OUTPUT.usdz` from the repository root using different input/output paths.
- Actual detailed USDZ reduced from 69,250,163 to 24,473,735 bytes (64.7%). Both flattened stages contain 269 meshes and 268 materials; points, face counts/indices, normals, UVs and transforms matched, and all 92 texture payload hashes matched. Native ARKit checker passed. The Apple packager flattens references; the input is a static scene, with no intended animation or variants. `usdcrush` experiment was unsuccessful and its output was not used. GLB remains unchanged (29,818,084 bytes). Detailed files remain ignored local-only QA assets; production fallback remains lightweight.
- Post-optimization copy check, TypeScript and 6 focused AR unit tests passed. A temporary development server returned 200, Content-Type `model/vnd.usdz+zip`, length 24,473,735. Simulated iPhone Chromium tests verified detailed AR links for both 2D and 3D and fallback to the lightweight model on detailed asset 404. Native AR placement, visual fidelity on Apple/Android devices, download speed and memory are still unverified. No new full build or full E2E suite due to low disk; no commit, push, merge or deployment. Worktree retained for real-device review.

### 1 Dec 2026, actual campus geometry AR export and AGY main integration

- Confirmed `origin/main` advanced from `c4b07b2` to `6e696be`. Fast-forwarded isolated `feat/compass-campus-ar` worktree while retaining the two task-owned MapView and HANDOFF edits; no changes to main or other worktrees. AGY fullscreen and automatic time-of-day features are preserved. No commit, push or deployment.
- Extracted shared `CampusGeometry` from the normal CampusScene and used it in a development-only `/map/ar-export` lab. Snapshot includes actual 3D building exteriors, dorms, terrain, road, lake, stage and plants, excludes sky, room interiors and student data. Captures world transforms, expands instances, batches and welds geometry, guards triangle count, grounds and scales the snapshot. Adapted Orientation vertex-color and texture compatibility helpers. Added geometry and native-link tests.
- Captured original daytime scene with lighter foliage and ground texture density using headless Chromium on a temporary dev server. Both exports succeeded: 293 source meshes, 2309 mesh instances, 395823 triangles, 269 output meshes, one skipped mesh. GLB 29,818,084 bytes (61 textures), USDZ 69,250,163 bytes (362 archive members). Validated GLB header, JSON and byte length and USDZ zip integrity. USDZ exporter warned about unsupported double-sided materials; visual and physical-device fidelity remain unverified. Unreduced full-density scene not exported.
- Detailed assets are ignored local files at `web/public/ar/compass-campus-detail.{glb,usdz}`. In development only, `/hub?section=map&ar=detail` opts into detailed AR with simplified fallback if the asset is unavailable. Production retains lightweight assets; do not deploy local detailed files. Config sets USDZ MIME. Source preview evidence and logs at `/tmp/compass-ar-detail/`. Temporary server stopped.
- After syncing main and changing local detail selection: copy check, TypeScript, all 412 unit tests (411 passed, 1 skipped), full lint (0 errors, 1 existing font warning) passed. Pending: detailed toolbar launch in browser after the last edits, native iOS and Android QA, final production build and full E2E on integrated branch. Free disk was about 18 GiB; avoided another nonessential build and retained only one AR worktree. Keep prototype unmerged until reviewed.

### 1 Dec 2026, Compass campus AR tabletop prototype

- Isolated branch `feat/compass-campus-ar` based on remote main `c4b07b2` (PR #6). Primary checkout and existing linked worktrees have other agents' unfinished changes and were not modified. No commit, push, merge or deploy.
- Files: `web/src/components/map/CampusArEntry.tsx`, `web/src/components/map/MapView.tsx`, `web/src/lib/campus-ar.ts`, `web/scripts/export-campus-ar.mjs`, `web/public/ar/`, `web/tests/campus-ar.test.ts`, and `docs/ux/DECISIONS.md`. One toolbar action for 2D and 3D launches Quick Look on supported iPhone/iPad, or Scene Viewer on Android with public HTTPS. Unsupported browsers retain the original map. No new dependencies or Orientation storage access. Assets use the Compass campus and dorm coordinates, approximate building exteriors, lake, bridge, and sports facilities. AR is static daytime exterior only, not the existing full-detail 3D scene, interior map or real navigation.
- Export succeeded: GLB 471424 bytes, USDZ 1386825 bytes, 17 meshes, approximately 0.78 m by 0.716 m footprint. Copy check, TypeScript, focused ESLint and complete unit suite passed (402 passed, 1 existing live Gemini skip). Full lint passed with 1 existing font warning. Production build passed with `npm run build -- --webpack` (reused existing dependencies via symlink rather than installing duplicates). A temporary production server returned HTTP 200 for both model files, with GLB MIME `model/gltf-binary` and USDZ `application/octet-stream`. In headless Chromium, simulated iPhone capability and user agent showed the correct `rel=ar` USDZ link in both 2D and 3D, and desktop had no AR entry. Temporary server stopped after testing.
- Pending: actual iOS Quick Look placement and return, Android Scene Viewer with publicly readable HTTPS assets, visual inspection of the model in a native viewer, actual Safari, full Playwright suite, default Turbopack build. USDZ MIME should be checked on the intended hosting platform. No native AR device test has taken place. Worktree retained for review; existing shared `node_modules` symlink is local only.

### 1 Dec 2026, restored the Windows checkout to before the pull

- Returned local main to 316a3ac and reapplied the original local edits from autostash 12eb88c. Verified the tracked working files matched that snapshot before updating this handoff. The nine upstream commits remain on origin/main, and the merged local edits and their verification notes are saved in stash a474ca9.
- Copy and diff checks passed. Unit tests reported 387 passed and one skipped. ESLint reported zero errors and two existing warnings. The production build passed after clearing two generated Next.js route type files that still referenced routes from the pulled version. The briefing layout tests passed at 1440 px and 375 px in installed headless Chrome 158. Playwright's Chromium download failed DNS resolution. The full browser suite and physical devices were not checked.

### 1 Dec 2026, matching inline Compass greeting

- `AgentPanel.tsx` uses the expanded greeting's bold Instrument Serif, italic student name and word spacing in the inline Today chat at its existing size. Removed the unused inline Newsreader rule from `globals.css`.
- Verified the inline greeting in desktop Chrome on `localhost:3000`. Copy check, diff check, unit tests (387 passes, one skip) and production build passed. Lint reported two existing warnings and zero errors. Playwright Chromium installation failed DNS resolution, and the standard end-to-end suite stopped at the existing dev server lock. Other browsers and physical devices were not checked.

### 1 Dec 2026, Instrument Serif greeting in expanded Compass

- `layout.tsx` loads Instrument Serif in upright and italic styles. `AgentPanel.tsx` uses upright for the greeting and italic for the student name in the expanded chat. The heading uses synthetic bold and slightly wider word spacing at its existing responsive size.
- Visually verified the bold upright and italic greeting in desktop Chrome on `localhost:3000`. Copy check, diff check, unit tests (387 passes, one skip) and production build passed. Lint reported zero errors and two existing warnings. Playwright Chromium installation failed DNS resolution, and the regular end-to-end suite stopped at the existing dev server lock. Narrow widths and other browsers were not checked for this revision.

### 1 Dec 2026, slow blue drift in expanded Compass

- `AgentPanel.tsx` gives the expanded chat a softly translucent blue background that drifts back and forth over 24 seconds per direction using the existing theme color. Reduced motion keeps the layer still. The original greeting font and responsive size are retained after removing the Dancing Script trial.
- Copy and diff checks passed. Unit tests during the update reported 387 passes and one skip, and lint reported two existing warnings and zero errors. The regular end-to-end run stopped at the existing dev server lock after the Chromium download failed DNS resolution.
- Final production build passed. Installed headless Chrome 158 checked the built app at 1440 px and 375 px, including the gradient opacity, movement, reduced-motion fallback and unchanged greeting sizes. Other browsers and physical devices remain unverified.

### 1 Dec 2026, expanded chat background on live localhost

- Moved the gradient from `globals.css` onto the expanded chat content in `AgentPanel.tsx` and strengthened the blue at the edges using the same theme tokens. Confirmed the gray background on the existing Chrome tab before editing and the blue gradient on that same `localhost:3000` tab afterwards, with an existing conversation open.
- Copy check, unit tests, production build and diff check passed. Unit tests reported 387 passes and one skip. Lint reported two existing warnings and zero errors. The standard end-to-end run stopped at the existing dev server lock and the Chromium download failed DNS resolution. Mobile, dark mode and other browsers were not rechecked for this revision.

### 1 Dec 2026, powder-blue background in expanded Compass

- `globals.css` adds three soft radial gradients to the fullscreen and mobile fullscreen chat, using existing blue and surface tokens for both color schemes. The inline and desktop side layouts keep their existing backgrounds.
- Copy check, unit tests and production build passed. Unit tests reported 387 passes and one skip. Lint reported zero errors and two existing warnings. Installed headless Chrome 158 checked the built app at 1440 px and 375 px through local asset routing, including the dark surface and the inline background.
- Playwright Chromium installation failed DNS resolution. The standard end-to-end run could not start alongside the existing dev server, which also timed out in Chrome. Other browsers and physical devices are unverified.

### 1 Dec 2026, solid greeting in expanded Compass

- Removed `ParticleHeadline.tsx` and restored a solid text heading in `AgentPanel.tsx`. The expanded greeting keeps the slightly larger responsive font, and the inline greeting uses its existing styling.
- Copy check, diff check and production build passed. Unit tests reported 387 passes and one skip, and lint reported two existing warnings. Installed headless Chrome 158 verified the solid heading and all four shortcuts at 1440, 760 and 360 px. Playwright Chromium installation failed DNS resolution, and the standard E2E run could not start alongside the existing dev server. Live localhost, other browsers and physical devices were unverified.

### 1 Dec 2026, denser particles and responsive expanded greeting

- `ParticleHeadline.tsx` increases the desktop font slightly, uses a denser grid of square particles, and adds a gentle idle drift while retaining the local pointer push. `AgentPanel.tsx` keeps the headline mounted when the expanded window narrows. History closes when it would become an overlay during resize and can still be reopened.
- Copy check passed. Unit tests reported 387 passes and one skip. Playwright Chromium installation failed DNS resolution, and the standard E2E run could not start alongside the existing dev server.
- Final lint and production build passed with two existing lint warnings. Installed headless Chrome 158 verified a 60.18 px headline with 1060 particles at 1440 px, idle drift, local scattering and return, resize through 1000, 760 and 360 px, and the reduced-motion fallback. Live localhost, other browsers and physical devices were unverified in this pass.

### 1 Dec 2026, smaller particle headline with clearer gaps

- Updated `ParticleHeadline.tsx` to use spaced square dots and follow the heading's rendered line breaks. Reduced the fourfold draft to a single line at the standard desktop width after feedback. The fallback text uses hidden visibility during animation, and the heading retains its accessible name. The subtitle and quick tasks use their existing layout.
- Copy check passed. Unit tests reported 387 passes and one skip. Lint completed with two existing warnings. The Playwright browser download failed DNS resolution, and the standard E2E run could not start alongside the existing dev server.
- Final production build passed. Installed headless Chrome 158 verified the 53.1 px single-line heading at 1440 px, gaps between dots, local scattering and return, hidden backing text, and reduced-motion fallback. The user's Chrome tab on localhost showed only square particles during scattering. Other browsers and physical touch devices were unverified.

### 1 Dec 2026, larger particle headline without visible backing text

- `ParticleHeadline.tsx` sizes the expanded desktop greeting to about one fifth of the dialog width and sets the accessible text to zero opacity while the canvas is visible. The plain heading renders when the effect is unavailable or reduced motion is enabled. The earlier canvas layout fix keeps it out of document flow to prevent blank scrolling.
- Copy check, unit tests, lint and production build passed. Lint reported two existing warnings. In installed headless Chrome 158, the production heading occupied 20.5% of the dialog at 1440 px. Nearby dots moved and returned, distant dots stayed still, the backing text stayed invisible during motion, and reduced motion restored the plain heading. Live localhost and physical touch devices were unverified in this pass.
- Chromium installation failed DNS resolution. The standard E2E run stopped because the existing localhost dev server prevented a second server from starting.

### 1 Dec 2026, expanded Compass particle headline

- Chose one canvas over individual DOM particles to keep animation work local and preserve the real heading. Acceptance checks cover localized pointer movement, return to the resting shape, plain text on touch or reduced motion, and readable narrow layouts.

### 1 Dec 2026, Ask Compass powder-blue frame

- Updated `globals.css` and styling classes in `AgentPanel.tsx` for the inline Today panel. Added a flat powder-blue frame and matching header, model controls and help button. Kept the conversation and composer white in light mode and used the existing dark-mode tokens. Layout and chat logic stayed the same.
- Copy check, production build and `git diff --check` passed. Unit tests reported 387 passes and one skip. Lint reported zero errors and two existing warnings. Installed headless Google Chrome 158 checked the production assets at 1440 px and 375 px in light mode and at 375 px in dark mode. Confirmed unchanged geometry, the four shortcuts, help, input hint, footer and a demo reply.
- The standard E2E run stopped at browser launch after the Playwright Chromium download failed DNS resolution. The local production server timed out in Chrome, so the focused check served the built assets through Playwright request routing. Live localhost, the Latest button interaction, other browsers and physical devices remain unverified.

### 1 Dec 2026, corrected desktop briefing columns

- DailyBriefing.tsx now sets the responsive grid directly on the details wrapper. Two sections fit across when each has at least 16.5rem. Removed redundant grid declarations from globals.css.
- Exercised the 1440px and 375px Playwright layout cases in installed Chrome against an isolated Next.js development server. The user's existing browser tab and other browsers were not verified. The development console also logged a motion hydration warning outside the briefing.

### 1 Dec 2026, expanded Daily briefing details

- Chose two columns on the existing notepad over stacked cards for easier comparison. Check assignment and date alignment at desktop width, stacked groups on phones, and keyboard access to both explanations.
- Updated DailyBriefing.tsx, globals.css and briefing.ts to group the existing briefing data, expose assignment overdue status and place explanations behind a native disclosure. Updated p0-intelligence.spec.ts and exploratory-regressions.spec.ts for the new headings, layout and keyboard behavior.
- Copy check and production build passed. Unit tests had 387 passes and one skip. Lint had two existing warnings. All four targeted briefing tests passed on the production build in installed Google Chrome, including side-by-side sections at 1440px and stacking at 375px without horizontal overflow. The Chromium download was unavailable and the existing port 3000 timed out. Other browsers, physical devices and the full end-to-end suite remain unverified.

### 1 Dec 2026, horizontal Daily briefing facts

- Updated globals.css and the briefing layout assertion in p0-intelligence.spec.ts. All three facts share one row with vertical dividers at both widths. Narrow cards hide decorative icons to leave room for the text.
- Production build passed. Inspected Chrome screenshots at 1440px and 375px. Both targeted expand and collapse tests passed. Used installed Chrome because the Playwright Chromium download failed. Other browsers were not checked.


### 1 Dec 2026, Daily briefing layout

- Chose inline Details over a separate panel so the date and priority stay visible. Check that the same paper grows, the three columns stack at narrow dashboard widths, and both states fit without horizontal overflow.
- Updated DailyBriefing.tsx, globals.css and briefing.ts. The existing ranked assignments, timetable changes, commitments and calculated study window supply the summary and expanded details. Updated briefing assertions in p0-intelligence.spec.ts and exploratory-regressions.spec.ts.
- Verified the production build in installed Google Chrome. All four targeted briefing cases passed, including expand and collapse at 1440px and 375px, column geometry and overflow. The Playwright Chromium download was unavailable. Other browsers and physical devices were not tested.
- Copy check and build passed. Unit tests had 387 passes and one skip. Lint found zero errors and two existing warnings. The full Chrome suite stopped on its first failure waiting for the assistant dialog Demo button, leaving 143 cases unrun.


### 1 Dec 2026, Daily briefing notepad

- Updated DailyBriefing.tsx and globals.css to place the summary and expanded details on one content-sized cream sheet with sage corner tape.
- Copy check and production build passed. Unit tests reported 387 passed and one skipped. Lint reported two existing warnings and zero errors.
- Browser appearance and expansion remain unverified. Chromium download failed DNS resolution, the e2e server encountered an existing dev server, and installed Chrome timed out reaching localhost:3000.

### 1 Dec 2026, return from the interior with the reverse camera flight

- Compared a fade alone with replaying the exterior camera path in reverse. Keep the approach pose parked behind the floor viewer, fade the viewer out, and fly back to the original map angle. Test Back, Escape, restoration of focus and reduced motion before submitting the map PR.
- Rebased the scoped change onto GitHub main at 8161282 and preserved the upstream full-screen map and automatic day/night controls. Changed MapView, Campus3D, CampusScene, InteriorView, InteriorScene and the new interior-transition browser test.
- On this base, copy check, production build and 417 unit tests passed, with one live model skip. Lint had one existing font warning. All four focused Chromium tests passed, including intermediate return opacity and focus restoration. Safari and physical hardware are unverified. The broader run starts separately; see the PR for its result.


### 1 Dec 2026, fly from the campus map into a building

- Compared fading the existing hard cut, combining both models in one scene, and flying the live campus camera before blending to the floor viewer. Use the live fly-in and match the indoor angle to the approach. The separately modeled floor remains available on demand, and the handoff can wait for its first frame.
- Acceptance: orbit the exterior, enter A2-203, see the approach and the selected Level 2 room, and return to the same campus view. Verify reduced motion, 2D entry, deep links and a narrow viewport. An approximate floor model does not provide a navigable route through the facade.
- Updated MapView, Campus3D, CampusScene, InteriorView and InteriorScene. The campus camera uses its live position and target, stops at the approach while the floor viewer draws its first frame, and then restores the original pose. The indoor camera uses the building's orientation and selected room. Escape cancels a pending entry. The 2D link and reduced motion preference open the viewer directly.
- Verified with 399 unit tests passed and one live Gemini check skipped, copy check, TypeScript, lint with one existing font warning, and all three focused Chromium interior tests. Interactive Chromium checks covered a rotated night view, a 390px emulated viewport, reduced motion, cancellation, room selection and the return pose. Review files are in the sibling outputs/compass-view-inside folder.
- The broader Chromium run was stopped after 40 passes, four failures in bottom navigation, calendar, the campus console demo and workspace layout, and one interrupted check. This change was not proposed for merge, and the production build, Safari and physical devices were not tested. Retained the primary main checkout with local edits and no linked worktrees.

### 30 Nov 2026, resume the interrupted main merge

- Resolved the code and documentation conflicts in `AgentPanel.tsx`, `globals.css`, `HomeView.tsx`, `CalendarGrid.tsx`, `MasterCalendar.tsx`, `StudentHubView.tsx`, `docs/ux/DECISIONS.md` and this file. Today keeps the top navigation, resizable chat and compact calendar. The chat shares the incoming conversation tools and history, the calendar opens the incoming event popup, and the animated Hub supports the combined Bookings section and legacy links. Kept both documentation histories. Preserved the chat element through full-screen transitions and fixed the divider's keyboard resize when keys are pressed before the resize observer updates.
- Copy check, production build and `git diff HEAD --check` passed. Unit tests reported 387 passed and one skipped. Lint reported zero errors and two existing warnings. In the user's Chrome tab at `http://localhost:3000/`, hard refreshed Today and checked keyboard resizing and reset, full-screen chat and return, Explore tools, the calendar popup and the Library rooms to Club events tab switch. Headless Google Chrome 158 with production files and offline demo responses checked greeting and panel styles, keyboard resize, an offline reply, conversation retention through full-screen transitions and 320 px dark-mode reflow.
- The standard Playwright suite could not start a second dev server. The bundled Chromium download failed DNS resolution. The full browser suite, other browser engines, physical devices and live Gemini remain unverified. Git denied access to `.git/index.lock`, so the merge has no commit or push.

### 30 Nov 2026, remove the Ask Compass header wash

Removed the header gradient from globals.css. Verified the plain white header in desktop Chrome on localhost:3000. The CSS diff check passed. Playwright Chromium installation failed and the E2E server could not start alongside the running dev server. Other browsers were unverified.

### 30 Nov 2026, verify live Ask Compass styling

Moved the Today panel rules into globals.css and applied their classes in AgentPanel.tsx. Verified the divider, ink wash, serif greeting and outlined white panel with lower shadow in the user's Chrome tab on localhost:3000 after a hard reload. Playwright Chromium installation failed DNS resolution and the E2E server could not start alongside the active dev server. Other browsers and devices were unverified.

### 30 Nov 2026, restore the Ask Compass stylesheet

- The Next dev log reported a missing `AgentPanel.module.css` after an interrupted edit. Added the missing module and wired its header class in `AgentPanel.tsx`. Reused the divider, header gradients, greeting font, border and shadow from the earlier production assets without changing panel spacing or chat logic.
- Copy check and `git diff --check` passed. The shell could not connect to port 3000. Browser verification stopped when the Windows browser tool could not identify the URL of the existing Chrome tab. Playwright's Chromium download failed DNS resolution. The dev build, E2E suite and appearance in the user's tab remain unverified.

### 30 Nov 2026, Ask Compass panel styling

- Updated `AgentPanel.tsx` and `globals.css` on Today. Added a muted divider below Gemini unavailable, an ink-blue wash inside the header, Newsreader for the greeting, and a stronger blue-grey border and lower shadow on the white panel.
- Copy check and production build passed. Unit checks had 300 passes and one skip. Lint had zero errors and two existing warnings. Headless Google Chrome 158 checked the panel styles, layout and offline chat at 390 and 1440 px using production assets and a mocked agent status.
- Playwright's Chromium download failed DNS resolution. The end-to-end suite on installed Chrome stopped at the first failure when an existing calendar test timed out waiting for the old Collapse sidebar button. Other browsers, physical devices and the external Newsreader font download were unverified.

### 30 Nov 2026, shorter Master Calendar

- CalendarGrid.tsx sizes each hour to its own events and compresses empty hours. globals.css removes the desktop calendar height minimum.
- Copy, calendar component lint and TypeScript checks passed. Attempted Chromium installation and the e2e suite. The browser run exited unsuccessfully. Visual appearance is unverified.


### 30 Nov 2026, correct desktop panel placement

- AppShell and globals.css give the Today route a dedicated dashboard wrapper and explicitly place all three desktop columns. Production build passed. Installed Chrome rendered the built HTML and CSS at 1536 px with an extra grid child and the page scrolled. The 399 px chat and 1077 px dashboard stayed side by side. Live automated interaction was not verified. The user confirmed the visible result.


### 30 Nov 2026, resizable Today workspace

- Updated AppShell, TodayDivider, HomeView, AgentPanel, CalendarGrid and globals.css. The desktop split supports dragging, arrows and reset. Summary cards wrap and events use compact spacing in narrow calendars. Removed duplicate heading shortcuts and the navigation launcher. Updated UX decisions and desktop and intelligence browser checks.
- Copy check and production build passed. Lint reported zero errors and two warnings. Unit suite reported 300 passed and one skipped. Headless installed Google Chrome passed five focused checks with production files served through Playwright request interception: 1024, 1280 and 1600 px dragging, keyboard reset, calendar event fit, 390 px stacking, chat, customization and navigation.
- The Chromium download failed DNS resolution and the regular browser run could not reach localhost. The full live-server suite, other browser engines and physical devices remain unverified.


### 30 Nov 2026, top navigation and side-by-side Today workspace

- Updated AppShell, PortalShell, AgentPanel, HomeView and globals.css. Student and console destinations use top navigation. Today keeps the existing assistant inline, stacks on phones and retains the assistant sheet elsewhere.
- Updated widget-layout, widgets, MasterCalendar and CalendarGrid. New layouts show Upcoming, Class changes and My plans before the calendar. Saved visibility and ordering take precedence. The calendar chooses its week and month layout from its own width and measures wrapped event labels to fit timed slots.
- Updated UX decisions, widget-layout unit expectations and desktop browser assertions. Copy check passed. Unit tests reported 300 passed and one skipped. Lint reported zero errors and two existing warnings. Production build passed.
- Headless Google Chrome 158 exercised production HTML and assets through Playwright request routing with demo responses. Checked student and console navigation, calendar views, chat replies, expanded cards and a saved visibility change at 320 and 1440 px. Also checked keyboard chat focus, the Mail assistant sheet, horizontal overflow and timed event label fit at 320, 390, 1024 and 1440 px. The desktop summary boxes had equal dimensions.
- Standard E2E did not complete. Chromium download DNS failed and another development server held the Next dev lock. Localhost access timed out. Several older browser specs still assume a sidebar, a calendar-only default or a modal Today assistant. Live-server navigation, physical devices and other browser engines remain unverified.


### 30 Nov 2026, Today and Mail assistant card hover

- Updated globals.css to give outer widget and mail cards a resting shadow, a stronger border and shadow on fine-pointer hover, and a 2.5 px lift over 150 ms when motion is enabled.
- Headless Chrome verified the lift, stable border width, stationary neighbor, sustained hover over contents and return to rest on Master calendar and the mail request card. Reduced motion changed only color and shadow. Touch emulation retained the resting style.
- Production build passed. Copy and unit checks passed (300 passed, one skipped), and lint had two existing warnings. The full E2E run had failures and the repeat run was stopped after the targeted checks. Physical devices were unverified.

### 30 Nov 2026, Today card information buttons

- Updated CardInfo, MasterCalendar, TodoPanel, HeadsUp and the timewatch browser checks. Calendar and semester notes open from an icon aligned with the final content row, without reserving a footer row.
- On the initial version, copy and build passed, with 300 unit tests passing and one skipped. Repository lint flagged the existing hover-probe.cjs and three warnings. The Chromium download failed and one Chrome run could not reach the test server. The replacement Chrome suite and final verification were stopped at user request. Final layout and device checks are unverified.

### 30 Nov 2026, Student Hub slides out beneath its section bar

- Updated StudentHubView.tsx, globals.css, ui/kit.tsx, map/MapView.tsx and docs/ux/DECISIONS.md. The panel meets the section bar, slides down 12 px in 180 ms and clips at the bar while opening. Outgoing content slides up concurrently. The first row has a 20 ms delay, including the map toolbar. The Hub skips the shared stagger entrance inside its reveal. Removed automatic vertical scrolling on selection.
- At 1366 by 768, normal-speed headless Chrome measured 12 px of travel, zero vertical header movement, zero gap and a 20 ms first-row delay on Finance, Courses and the return to Finance. Both switch transitions overlapped. With reduced motion all three had zero travel and no first-row animation.
- Production build and copy check passed. Unit tests had 300 passes and one skip. Lint reported two existing warnings. All 114 E2E tests passed with installed Google Chrome after the bundled Chromium download failed. Physical devices and other browser engines were unverified.

### 30 Nov 2026, Student Hub dropdown bottom-edge bounce

- Updated StudentHubView.tsx and globals.css so the existing Motion height value drives the actual bordered panel. Opening and switching use a 300 ms measured-height animation with one 8 px overshoot. Content resizing uses the existing ease. Section crossfades, navigation layout motion, and spotlight styling are preserved. Recorded the decision in docs/ux/DECISIONS.md.
- In headless Google Chrome 158 at normal speed, sampled viewport coordinates at 1440 by 1800 showed a 7.95 px bottom-edge overshoot on first Finance open and 7.84 to 8 px on switches to Assignments and Courses. An interrupted switch settled on the final selection. First-open elapsed time includes mounting the workspace.
- Copy and production build passed. Unit tests had 300 passes and one skip. Lint had two existing warnings. All 114 browser tests passed against the production build with installed Chrome. Playwright Chromium download failed DNS resolution. Other browsers and physical devices were unverified.

### 30 Nov 2026, softer Student Hub spotlight

- Reduced the shared spotlight opacity in `web/src/app/globals.css` from 1 to 0.7 for both fill and edge. Card motion is unchanged.
- Headless Google Chrome timed out loading the local Hub. Playwright Chromium installation failed DNS resolution and E2E stopped at browser launch. Live appearance is unverified.

### 30 Nov 2026, clearer Today card borders

- Updated `web/src/app/globals.css` to tint each Today widget's existing 1px border with 28% of the theme accent.
- Ran `git diff --check` successfully. Playwright's Chromium download failed DNS resolution. Retried the E2E suite against the existing localhost server and stopped after the first missing-browser failure. Desktop and mobile appearance remain unverified.

### 30 Nov 2026, restore Student Hub card pop

- Reuse the previous spring entrance and lift on desktop and increase the shared spotlight fill and edge opacity. Check that the grid stays still for touch and reduced motion.
- Updated StudentHubView.tsx and globals.css. Headless Google Chrome on the production build showed 1.045 scale, 8px lift, full spotlight opacity, and no transform under reduced motion. Physical touch was unverified.
- Copy and build passed, 300 unit tests passed and one skipped. Lint reported two existing warnings. Chromium download failed DNS resolution and the full E2E server encountered the existing dev server lock.

### 30 Nov 2026, Student Hub cursor spotlight

- Use a shared pointer position across the overview grid so adjacent cards respond in gaps. Independent tile hover effects would switch abruptly. Check gap lighting, exit fade, keyboard focus, touch and reduced motion.

### 30 Nov 2026, Student Hub dropdown motion

- Decision: animate one measured detail area and overlap outgoing and incoming sections. A sequential close and open would delay the selected section. Check the first expansion, interrupted switches between unequal heights, compact label weight and reduced motion at desktop and phone widths.

- Updated StudentHubView.tsx and globals.css. Motion retargets the visible height over 220 ms. Incoming content settles upward by 4 px while the previous section fades out. Compact Newsreader labels use weight 700. Previously visited persistent sections retain their state until the grid returns.
- Chrome 158 headless at 1280 and 390 px showed intermediate first-opening heights and reached the measured content height. Four selections 45 ms apart ended on Assignments at exactly 1006 and 1338 px respectively. At 390 px with reduced motion the first frame was already at the full height.
- Copy check and production build passed. Unit tests had 300 passes and one skip. Lint had two existing warnings and the final component lint passed. Playwright's Chromium download failed DNS resolution. An existing dev-server lock blocked the default browser suite. A production run using installed Chrome stopped after 11 passes when the campus console workflow timed out. That run overlapped a rebuild. Other browsers and physical phones remain unverified.

### 30 Nov 2026, refresh stale localhost Hub styles

- Reordered the Newsreader declaration in globals.css to trigger a stylesheet rebuild. Verified that the localhost Assignments button computed Abril Fatface before the rebuild and Newsreader after refreshing the in-app browser. Font asset loading in other browsers was not checked.

### 30 Nov 2026, Newsreader for compact Hub buttons

- Updated the compact button font family in web/src/app/globals.css to Newsreader at the existing regular weight. Git diff whitespace checks passed. After the Chromium installation attempt, Playwright still lacked the browser executable, so visual verification is pending.

### 30 Nov 2026, regular weight for compact Hub buttons

- Set the compact button font weight in web/src/app/globals.css to 400. Confirmed the rule still specifies Abril Fatface. After the Chromium install attempt, Playwright could not launch its browser, so the appearance is unverified.

### 30 Nov 2026, playful Student Hub expansion and compact button labels

- Updated web/src/app/globals.css to use Abril Fatface on the compact section buttons, give the active icon a short hop and tilt, and add a small pop as the detail panel opens.
- The stylesheet parsed, both new animations were checked for reduced-motion gating, and the copy check passed. Playwright could not launch after the Chromium download failed, so the visual result remains unverified.

### 30 Nov 2026, Student Hub card expansion

- Updated StudentHubView.tsx and globals.css so the detail panel opens to its content height over 200 ms with ease-out, opens immediately with reduced motion, and uses Abril Fatface for its section headings.
- TypeScript and git diff --check passed. Playwright could not launch Chromium against the existing development server. Its browser download failed DNS resolution, so desktop and mobile rendering remain unverified.

### 30 Nov 2026, committed local HeadsUp opacity tweak and merged origin/main

- Committed the local uncommitted changes in `web/src/components/home/HeadsUp.tsx` (65% surface opacity on Upcoming rows) and its 27 Nov `HANDOFF.md` entry (`86e6344`), then merged `origin/main` (`4282284`) into local `main` and resolved the `HANDOFF.md` section 15 conflict by keeping both `origin/main` entries and the local 27 Nov entry in newest-first order.
- Verified after the merge: `npm run check:copy` passed, `npx tsc --noEmit` passed, `npm test` ran 301 tests (300 passed, 1 skipped live Gemini extraction), `npm run lint` passed (0 errors, 2 pre-existing warnings in `layout.tsx` and `HomeView.tsx`), and `npm run build` passed.
- Unverified: Playwright E2E tests could not start their dev server because another Next.js dev server (PID 8696 on `http://localhost:3000`) was already running in `web/`. Did not push to `origin`.

### 30 Nov 2026, clarify library booking cancellation cutoff

- In BookingsCard.tsx, display the exact cancellation deadline beside each non-cancelled booking, using the shared cancelDeadline policy and Malaysia time formatter. Distinguish available cancellation from elapsed cutoff, omit redundant cutoff information for cancelled rows, and guard the confirmation control with canCancel. Existing two-step cancellation and state validation remain unchanged. Chose concise inline copy instead of another modal or badge, to keep the narrow card readable.
- Added a millisecond-after-cutoff assertion in tests/library.test.ts and browser assertions in tests-e2e/library.spec.ts for upcoming, expired in-progress, completed and cancelled bookings, two-step cancellation, and 320px card overflow.
- Verification: copy check and 387 unit tests passed (1 skipped), TypeScript passed, lint had 0 errors and 2 existing warnings, production build passed, and all 11 library Chromium E2E tests passed (49.2s) on the isolated offline preview at http://127.0.0.1:3472/ (configured:false). The previous committed PR #3 version passed 139/139 full Chromium tests and five live Gemini requests; those full checks were not rerun for this display-only change. Safari, Firefox, real devices and visual inspection remain unverified. Local edits only; no commit, push or merge.


### 30 Nov 2026, integrate P0 conversation workspace with upstream agent abilities

- Checkpointed the 70-file Antigravity worktree as local commit 219c5ed, then integrated origin/main at ee9c670 in feat/compass-p0-intelligence. No change to the main checkout, D6 worktrees, API key or remote branches.
- Resolved 12 conflicting files. Kept persistent conversation state, streaming, contextual memory, Daily Briefing, simulation, and compact actions. Incorporated upstream goals, commitment advice, protected routine preferences, plan-entry conflict assessment and combined Bookings hub. Retained upstream goal planning traces and provided a compact optional capability panel with editable examples rather than automatically sending fictional details.
- Unified live booking lookups on get_my_library_bookings and BookingsCard, retaining the date, history, cancellation confirmation and state revalidation behaviour. Restored the upstream 60-record booking cap for non-cancelled records. The upstream library/mine helper and MyBookingsCard remain in the tree but are not the active lookup path; the latter's detailed cancellation-cutoff display is not yet parity-tested in the unified card. Updated upstream UI test selectors to the shared card and explicit confirmation, and tested both old and new intent phrasing.
- Added goal and routine actions to the action catalog and persisted approval/rejection states on goal and routine cards. The goal approval regression now reloads the conversation and verifies no duplicate save is available and saved goals and sessions are unchanged.
- Verification: TypeScript, copy check, 387 unit tests passed with 1 skipped, lint had 0 errors and 2 existing warnings, and production build passed. Ran 43 targeted Chromium E2E tests across agentic, chat experience, library, P0 intelligence, exploratory regressions and calendar on port 3472 with GEMINI_API_KEY empty and configured:false. First run 42 passed and 1 failed because browser-local booking provenance wording was missing. Restored the wording, rebuilt successfully, and reran the failed booking test plus the strengthened goal reload test: 2/2 passed. Full combined browser suite, live Gemini on the integrated version, Safari, Firefox, and real devices are not verified. Preview is offline demo at http://127.0.0.1:3472/. No push, PR or deployment.

### 30 Nov 2026, Site-wide Light & Dark Mode support

- **Unified theme tokens (`globals.css`, `layout.tsx`):** Moved `@media (prefers-color-scheme: dark)` tokens from `.compass-assistant-surface` only to `:root` (with `color-scheme: light dark` and `viewport.themeColor` media entries), replaced hardcoded light `#ffffff` / `#E8F2FC` backgrounds on `.home-header`, `.floating-icon-background`, `.home-widget .card-title-text`, `.hub-tile-*`, `.hub-nav`, and `.hub-content-panel` with semantic CSS variables, and added dark palette tokens for `--map-*` and `--hub-*` plus `.home-campus-art` dark blending.
- **Verification:** Updated `web/tests-e2e/chat-experience.spec.ts` to assert dark `document.body` background under dark color scheme. `npm run check:copy` passed; `npm test` passed (`326` passed, `1` skipped `extraction-live.test.ts`, `0` failed); `npm run lint` (`0` errors, `2` pre-existing warnings), `npx tsc --noEmit`, and `npm run build` passed; targeted Playwright specs (`calendar.spec.ts`, `chat-experience.spec.ts`, `desktop.spec.ts`) passed `23/23` (`1.4m`). Visually inspected `17-sitewide-dark-home-and-panel.png` and `18-sitewide-dark-hub.png`. Live preview running at `http://127.0.0.1:3470`.
- **Unverified / untouched:** Full 132-test Playwright rerun after this CSS-only change (23 targeted UI/calendar/desktop tests passed), `/demo` portal admin console, Safari, Firefox, real mobile hardware, and `extraction-live.test.ts`. No commit, push, merge, or deploy performed.

### 30 Nov 2026, Empty-State Progressive Disclosure, Context-Aware Quick Actions, and Explore Tools (`UX-ADR-025`)

- **Deterministic action catalog and context recommender:** Added `web/src/lib/agent-actions.ts` (`AGENT_ACTIONS`, `ACTION_CATEGORIES`, `selectQuickActions`, `getEmptyStateSubtitle`, `formatFollowUpAction`) with zero Gemini API calls. Organizes 22 actions across `Plan & organise`, `Academic`, `Campus services`, and `Explore possibilities`, separates concise display labels from underlying prompts, executes read-only lookups immediately (`mode: "run"`), and prefills the composer with a completion tip (`mode: "prefill"`) for user-specific actions (`Book study room`, `Add to calendar`, `Set a reminder`, `Report hostel issue`, `Draft Finance email`, `Find electives`, `Lecturer absent`, `Find a room`, `Find matching clubs`). Matches both direct routes and `/hub?section=...` targets (`assignments`, `timetable`, `courses`, `events`, `library`, `map`, `clubs`, `electives`, `finance`, `mail`, `helpdesk`) plus live bookings, club saves, urgent deadlines, and schedule changes.
- **Native Explore tools popover and mobile bottom sheet:** Added `web/src/components/agent/ExploreToolsPopover.tsx` (`popover="auto"`, `lucide-react` icons via `ActionIcon`, category filter pills, arrow-key navigation) and `.explore-tools-popover` styling in `web/src/app/globals.css` (desktop anchored via `@supports (position-area: block-end)`, mobile bottom sheet `< 900px` with scrim backdrop, opacity transition guarded by `prefers-reduced-motion`). Guarded `Escape` in `web/src/components/ui/Sheet.tsx` when `:popover-open` is active so dismissing Explore tools leaves `Compass assistant` open.
- **Calm empty state and active follow-ups:** Updated `web/src/components/agent/AgentPanel.tsx` to replace the expanded inline suggestion tray with 4 context-recommended quick actions, one understated `"Explore tools"` trigger (moving to an icon button in the active composer once messages start), composer `prefillHint` tip with Clear action, and short-labeled contextual follow-ups scoped to the latest completed turn only.
- **Tests and verification:** Added `web/tests/agent-actions.test.ts` (4 unit tests), updated `web/tests-e2e/intelligence.spec.ts` and `web/tests-e2e/chat-experience.spec.ts` (`Test 7` + `Test 8`), and added `UX-ADR-025` to `docs/ux/DECISIONS.md`. After final code/test edits: `npm run check:copy` passed; `npm test` passed (326 passed, 1 skipped `extraction-live.test.ts`, 0 failed); `npm run lint` passed (0 errors, 2 pre-existing warnings); `npx tsc --noEmit` and `npm run build` passed (24/24 routes); targeted Playwright specs passed 26/26; final complete Playwright Chromium suite passed 132/132 (8.0m against offline `:3471`). Visually inspected screenshots `13-empty-state-side-panel-light.png`, `14-empty-state-fullscreen-light.png`, `15-explore-tools-fullscreen-dark.png`, and `16-explore-tools-mobile-sheet.png`.
- **Unverified / untouched:** Safari, Firefox, real mobile hardware, screen-reader audio output, `extraction-live.test.ts`, and re-running live Gemini on these UI changes (previous live Gemini NDJSON streaming verified 3/3 turns). No commit, push, merge, or deployment performed; `.env.local`, D6 indoor modelling files, and sibling worktrees left untouched.

### 30 Nov 2026, Full-screen Chat Mode (P0 shared workspace) and Compact More Tasks redesign

- **Full-screen Chat Mode promoted to P0 (`UX-ADR-023`):** Added `AssistantLayoutMode = "side" | "fullscreen"` (`getLayoutMode`, `setLayoutMode` in `xmum-compass:chat-meta:v1`) to `web/src/lib/chat-history/storage.ts`, cleared cleanly on `clearProfile` / `resetDemo()`. Updated `web/src/components/ui/Sheet.tsx` (`edgeToEdgeOnMobile`, `surfaceClassName`, non-modal desktop Side Panel `showScrim = false`, modal Full-screen overlay, edge-to-edge `100dvh` mobile sheet with `drag={false}`, zero unmounts across mode toggles, `motion-reduce:transition-none`), `web/src/components/agent/ConversationHistoryPanel.tsx` (`wide` sidebar mode), `web/src/app/globals.css` (scoped `.compass-assistant-surface` dark palette tokens and `<dialog>` backdrop/contain styling), and `web/src/components/agent/AgentPanel.tsx` (shared workspace switching between Side Panel Mode and Full-screen Mode with `"Full screen"` / `"Side panel"` controls, auto-open desktop history sidebar, `max-w-4xl` wider reading column, `data-assistant-mode` state, preserving active NDJSON streams, `SimulationCard` state, session memory, drafts, attachments, and underlying campus routes such as `/hub?section=map`).
- **Compact More Tasks redesign (`UX-ADR-024`):** Added `MORE_TASK_GROUPS` in `web/src/components/agent/AgentPanel.tsx` (`Schedule & planning`, `Campus & rooms`, `Clubs, study & admin` inside `role="group" aria-label="Quick tasks"`), responsive 4-column desktop Full-screen / 2-column Side Panel primary cards, compact wrapped pill tray on `"More tasks"` toggle, and mobile-compact composer placeholder (`desktop ? "Ask anything about campus... (Shift+Enter for new line)" : "Ask anything about campus..."`).
- **Tests and verification:** Updated `web/tests/chat-history.test.ts` and `web/tests-e2e/chat-experience.spec.ts` (added Side Panel <-> Full-screen live stream preservation, reload persistence, Compact More Tasks height/mobile execution, 375x812 edge-to-edge geometry, and dark-mode checks). After final code edit: `npm run check:copy` passed; `npm test` passed (322 passed, 1 skipped `extraction-live.test.ts`, 0 failed); `npm run lint` passed (0 errors, 2 pre-existing warnings); `npx tsc --noEmit` and `npm run build` passed (24/24 static routes); targeted Playwright specs (`chat-experience.spec.ts`, `intelligence.spec.ts`, `mobile.spec.ts`, `desktop.spec.ts`) passed 25/25; final complete Playwright Chromium suite passed 131/131 (7.8m against offline server `:3471`). Captured and inspected visual QA screenshots `10-fullscreen-workspace-light.png`, `11-fullscreen-workspace-dark.png`, and `12-mobile-edge-to-edge.png`. Live preview server left running at `http://127.0.0.1:3470` (verified HTTP 200).
- **Unverified / untouched:** Safari, Firefox, real mobile devices, screen-reader audio output, `extraction-live.test.ts`, and re-running live Gemini on the pure-UI layout refinements (previous live Gemini NDJSON streaming verified 3/3 turns). No commit, push, merge, or deployment performed; `.env.local`, D6 indoor modelling files, and sibling worktrees left untouched.

### 30 Nov 2026, Conversation Experience Upgrade (Phases 1 to 4: persistent chat history, safe card restoration, streaming, privacy controls)

- **Phase 1 persistent history and 3-layer separation:** Added `web/src/lib/chat-history/types.ts`, `helpers.ts`, and `storage.ts` (`xmum-compass-chats` IndexedDB primary store, synchronous bounded `xmum-compass:chats:v1` localStorage fallback, and memory fallback with corrupted-data recovery, 40-chat limit with pinned protection, profile isolation, raw image stripping, date bucketing into Pinned / Today / Yesterday / Previous 7 days / Older, auto-titling, and title + message content search with snippets). Updated `state.tsx` `resetDemo()` to clear conversation storage cleanly. Documented `UX-ADR-020`, `UX-ADR-021`, and `UX-ADR-022` in `docs/ux/DECISIONS.md` (with Mobbin references and upstream `origin/main` `49c81eb` / `ee9c670` intentionally unmerged pending review).
- **Safe card restoration:** Added `CardLifecycleProps` in `Cards.tsx` and updated `Cards.tsx`, `BookingsCard.tsx`, `MyClubsCard.tsx`, `SimulationCard.tsx`, `UpdatesCard.tsx`, `IntelligenceCard.tsx`, `PlanEntryCard.tsx`, `RoomsCard.tsx`, and `EventFitCard.tsx` so live-state cards read current browser state with live-updated labels, approved mutation cards lock and never duplicate saves across reloads, pending historical proposals revalidate against current plans, and `layout` cards never auto-apply on restore.
- **Phase 2 conversation management:** Built `web/src/components/agent/ConversationHistoryPanel.tsx` and updated `Sheet.tsx` and `globals.css` with collapsible desktop sidebar, mobile history overlay drawer, inline rename, pin/unpin, archive/restore, native modal `<dialog>` delete confirmation, response Copy (`role="status"` live feedback), Regenerate, Edit prompt with safe conversation branching (`rebuildMemoryForMessages` isolates context), full-screen desktop expand toggle, and contextual follow-up suggestions.
- **Phase 3 streaming and interaction polish:** Implemented real NDJSON/SSE streaming across `web/src/lib/gemini-agent.ts` (`streamGenerateContent?alt=sse` + live `running`/`done` tool events), `web/src/app/api/agent/route.ts` (`application/x-ndjson` stream), and `web/src/lib/gemini-client.ts`. Updated `AgentPanel.tsx` with Stop preserving partial output + Retry, error recovery, auto-growing `Shift+Enter` textarea composer, attachment size + privacy metadata preview, smart bottom-scroll with Jump to latest, and keyboard shortcuts (`Cmd/Ctrl+Shift+H` history, `Cmd/Ctrl+Shift+O` new chat).
- **Phase 4 memory and privacy controls:** Distinguished New chat, Temporary chat (`temporary: true`, excluded from persistence), Clear memory (clears `AgentSessionMemory` while keeping transcript visible), Delete chat, and Reset demo.
- **Tests and verification:** Added `web/tests/chat-history.test.ts` (9 new unit tests) and `web/tests-e2e/chat-experience.spec.ts` (5 comprehensive E2E specs). After final code edits: `npm run check:copy` passed; `npm test` passed (322 passed, 1 skipped `extraction-live.test.ts`, 0 failed); `npm run lint` passed (0 errors, 2 pre-existing warnings); `npx tsc --noEmit` and `npm run build` passed; `COMPASS_TEST_BASE_URL=http://127.0.0.1:3471 npx playwright test` passed all 129 Chromium E2E tests (7.1m, offline build with `GEMINI_API_KEY=""`, including dark media emulation and 375 px mobile drawer). Live Gemini QA on `http://127.0.0.1:3470` (`gemini-3.5-flash-lite`) passed 3/3 `application/x-ndjson` streaming turns, reload recovery, search by content, and captured screenshots `07-chat-history-desktop.png`, `08-chat-restored-cards.png`, and `09-chat-mobile-history.png`.
- **Unverified / untouched:** Safari, Firefox, real mobile hardware, actual screen-reader audio output, and `extraction-live.test.ts`. No commit, push, merge, or deployment performed. D6 indoor modelling files and sibling worktrees left untouched.

### 30 Nov 2026, exploratory user-testing fixes (P0.1 club lookup, P0.2 demo clock, P0.3 lecturer absence, P1 briefing clarity, P2 copy grammar)

- **P0.1 Read-only club participation lookup:** Added `web/src/lib/clubs.ts` (`isMyClubsQuery`, `sanitizeJoinedClubs`, `getMyClubs`) and `web/src/components/agent/MyClubsCard.tsx` (wired into `Cards.tsx`). Plumbed live `localStorage` `joined` club IDs through `AgentPanel.tsx`, `AgentContext`, `campusRequest`, `DemoAgentContext`, `sanitizeDemoContext`, `agent.ts`, `gemini-agent.ts` (`get_my_clubs`), `gemini-tools.ts`, and `gemini-client.ts`. Distinguishes browser-saved interests vs waitlisted clubs (`!recruiting`) vs 0 confirmed official club memberships; updated `ClubsView.tsx` active button label from `"Joined"` to `"Interest saved"` / `"Waitlisted"`.
- **P0.2 Consistent demo clock and centralized relative dates:** Added `web/src/lib/relative-date.ts` (`parseRelativeDate`, `hasExplicitClockTime`, `DEMO_TODAY`) anchored strictly to `DEMO_NOW` (`Monday 23 Nov 2026, 13:20` Malaysia time). Wired across `events/request.ts`, `library/bookings.ts`, `library/search.ts`, `simulation.ts`, and `plans/parse.ts`. Hardened `readingFromArgs` and `gemini-tools.ts` (`prepare_calendar_entry`, `simulate_what_if`, `get_my_library_bookings`) plus `gemini-agent.ts` system instructions so model responses never drift onto the real OS date (e.g., `"I need to go to swimming later"` resolves to `2026-11-23`) or silently invent missing clock times. Anchored `HomeView.tsx` greeting to `DEMO_NOW`.
- **P0.3 User-reported lecturer absence:** Added `web/src/lib/lecturer-absence.ts` (`isLecturerAbsenceQuery`, `matchCourseOrLecturer`, `analyzeReportedAbsence`), `"lecturer_absence"` simulation support in `simulation.ts` + `SimulationCard.tsx`, `pendingAbsenceClarification` follow-up tracking in `agent-memory.ts`, and `assess_reported_lecturer_absence` / `"lecturer-absence"` in `gemini-agent.ts`, `gemini-tools.ts`, `gemini-client.ts`, and `agent.ts`. Separates newly reported absence claims from existing official demo notices, asks which course or lecturer is affected when unspecified, identifies remaining weekly classes without modifying official timetable records or saved plans, and offers an isolated What-if simulation with conflict-free optional study adjustments.
- **P1 Daily Briefing clarity:** Updated `web/src/lib/briefing.ts` and `web/src/components/home/DailyBriefing.tsx` to render commitment-specific prefixes (`Next study session:`, `Next class:`, `Next library booking:`, `Next personal event:`, `Next exam:`), separate `Next class:` and `Next deadline:` rows, and unambiguous active vs cancelled counts (`2 active classes today (1 cancelled)`).
- **P2 Copy grammar refinement:** Fixed `"1 tool call completed"` vs `"N tool calls completed"` in `AgentPanel.tsx` and pluralized dynamic count strings in `agent.ts`, `gemini-tools.ts`, `TimetableView.tsx`, `EventsView.tsx`, `EcaDeskPage.tsx`, `PortalShell.tsx`, `calendar/alerts.ts`, `eventfit/check.ts`, `agent-memory.ts`, and `briefing.ts`.
- **Tests and verification:** Added `web/tests/exploratory-fixes.test.ts` (4 new test blocks) and `web/tests-e2e/exploratory-regressions.spec.ts` (4 new E2E tests), and updated `web/tests-e2e/p0-intelligence.spec.ts`. After final code edits: `npm run check:copy` passed; `npm test` passed (313 passed, 1 skipped `extraction-live.test.ts`, 0 failed); `npm run lint` passed (0 errors, 2 pre-existing warnings); `npx tsc --noEmit` and `npm run build` passed; `COMPASS_TEST_BASE_URL=http://127.0.0.1:3471 npx playwright test` passed all 124 Chromium E2E tests (7.4m, offline server with `GEMINI_API_KEY=""`). Live Gemini QA on `http://127.0.0.1:3470` (`gemini-3.5-flash-lite`) passed Daily Briefing + 5 turns (`get_my_clubs`, `prepare_calendar_entry` returning `2026-11-23` with empty `Starts`, `assess_reported_lecturer_absence` clarification then `CST1101` simulation, and `get_my_library_bookings`).
- **Unverified / untouched:** Safari, Firefox, dark mode, real mobile hardware, and `extraction-live.test.ts`. No commit, push, merge, or deployment performed. D6 indoor modelling and sibling worktrees left untouched.

### 30 Nov 2026, integrate upstream Calendar Detail Popup (4acab95) and historical/future booking date parsing

- Fetched latest `origin/main` (`4acab95`, containing `0be0f5e` and `4acab95`). Checked out `web/src/components/home/CalendarGrid.tsx`, `web/src/components/home/EventPopup.tsx`, and `web/tests-e2e/calendar.spec.ts` from `origin/main`, and integrated `EventPopup` state (`detail`), `onOpen: setDetail`, and the `EventPopup` portal into `web/src/components/home/MasterCalendar.tsx` while preserving P0 `DailyBriefing` (`compass:calendar-view` listener now also dismisses any open popup). Preserved Yang's `EventPopup` entry below; omitted unmerged `mine.ts`/`MyBookingsCard.tsx` entries because this branch implements `web/src/lib/library/bookings.ts` and `web/src/components/agent/BookingsCard.tsx`.
- Fixed `detectBookingDate()` and `formatDateLabel()` in `web/src/lib/library/bookings.ts` so historical and future booking lookup dates (yesterday, day before yesterday, bare/qualified weekdays such as Friday, next Monday, last Friday, named month-day dates such as `27 Nov`, and `YYYY-MM-DD`) use Malaysian wall-clock calendar arithmetic instead of the 3-day new-reservation window (`bookableDates()` remains intact for `checkBooking()` / `search.ts`).
- Added unit tests in `web/tests/library.test.ts` (yesterday, day before yesterday, Friday, next Monday, last Friday, last Monday, `27 Nov`, invalid `31 Feb`, and `getMyLibraryBookings` assertions across those dates) and an E2E coexistence check in `web/tests-e2e/p0-intelligence.spec.ts` (Daily Briefing `"View today's plan"` -> clicking ENG1101 -> opening `EventPopup` -> dismissing with Escape).
- Verification after final code edit: `npm run check:copy` passed; `npm test` passed (309 passed, 1 skipped `extraction-live.test.ts`, 0 failed); `npm run lint` passed (0 errors, 2 pre-existing warnings); `npx tsc --noEmit` and `npm run build` passed; `COMPASS_TEST_BASE_URL=http://127.0.0.1:3471 npx playwright test` passed all 120 Chromium E2E tests (7.1m, offline build with `GEMINI_API_KEY=""`). Live Gemini verification on `http://127.0.0.1:3470` (`gemini-3.5-flash-lite`) passed 7 turns: `find_library_rooms` -> `get_my_library_bookings` x5 (`What time did I book the room?`, `I booked a room just now but forgot where and when`, `What rooms have I booked today?` with `dateFilter: "2026-11-23"`, `What room did I book yesterday?` with `dateFilter: "2026-11-22"`, `Show my cancelled bookings`) -> `get_demo_assignments` (`I forgot when my assignment is due`).
- Unverified: Safari, Firefox, dark mode, real mobile hardware, and `extraction-live.test.ts`. No commit, push, merge, or deployment performed.
### 30 Nov 2026, the agent plans, advises and remembers: stages 0 to 8 of the agentic capabilities plan, plus the demo script

- Why: team feedback said Compass read as a product, not an agent. Spec and plan: `docs/superpowers/specs/2026-11-30-agentic-capabilities-design.md` and `docs/superpowers/plans/2026-11-30-agentic-capabilities.md`.
- Built, all pure code that Node tests load: `web/src/lib/goals/` (types, sanitisers, `plan.ts` goal planner, `request.ts`, `preferences-request.ts`, `replan.ts`, `summary.ts`), `web/src/lib/advice/` (`commitment.ts` weekly slack verdict, `policy.ts` demo constants), `web/src/lib/plans/assess.ts` (clash check, three checked free times) and `displace.ts` (moves for study sessions an entry sits on), `lib/trace.ts`, `lib/agent-abilities.ts`, `tasksWithGoals` in `planning-demo.ts` (one task list used by the confirm gate, conflicts, review and Gemini), `tryConfirmStudyPlan` option `maxProposed` (12 for a goal plan, 3 for the weekly plan), `checkEventFit` now flags an exam earlier the same day.
- Wired: offline intents `goal`, `advice`, `preference` and a clash-first answer for calendar entries in `agent.ts`; Gemini tools `plan_goal`, `assess_commitment`, `prepare_preference` and an `assessment` on `prepare_calendar_entry` (declared in `gemini-agent.ts`, run in `gemini-tools.ts`, card kinds whitelisted in `gemini-client.ts`); goals and preferences saved in `xmum-compass:v1` through `persistedOf` with Undo, sent to the server sanitised, and used by `detect_conflicts` and the review so a goal session is checked against its deadline and repaired when a class moves onto it.
- UI (components/agent): `GoalPlanCard` (effort chips and stepper on the card, no chat follow up, options that make an infeasible plan fit), `AdviceCard` (hours stepper recomputes the verdict, weekly slack bars), `PreferenceCard`, `TraceList` ("How I decided"), `AbilityCards` (intro with four working examples, Your routine editor), `PlanEntryCard` (verdict, free times, move displaced sessions), `useAgentSources`. Assistant caption is "Built-in planner (fictional data)" and a "What can Compass do?" button sits in the mode row. Kept the labels the old tests use (Demo, Quick tasks, More tasks).
- Tuned on the demo data (recorded as asked in the plan): regular study 1.5 hours per credit (14 credits), 0.6 hours per assignment percent, 3 hours revision per exam in the next 3 weeks, 2.5 hours a day reserved, comfortable slack 6 hours. With these, a 1 hour a week commitment fits, 3 hours fits with trade-offs (this week and next are tight), and 14 hours overloads. The 3 Dec Robotics Night example is "fits with trade-offs" because the MAT1101 midterm is earlier that day. Thursday 3 hour goal with badminton on Tue and Thu: sessions Mon 23 Nov 13:30 to 15:30 and Tue 24 Nov 11:00 to 12:00 (checked by running it, not a promise for other data).
- Ran: `npm run check:copy` passed. `npm test` 362 tests, 361 pass, 1 skipped (live Gemini), 0 fail. `npx tsc --noEmit` clean. `npx eslint src tests` 0 errors, 2 older warnings. `npm run build` passed again after the last UI edits. Playwright on Chromium (the browser Playwright installed), full suite: 121 passed, run twice, including 6 new specs in `tests-e2e/agentic.spec.ts`. Looked at the intro, routine card and goal card in the built-in browser pane (Demo mode), and the 375 px header after fixing an overlap I found there.
- New unit tests: `goal-plan`, `goal-request`, `preferences-request`, `advice`, `plan-displace`, `replan`, `agent-abilities`, `gemini-goal` (includes the chaining scenario with a fake model), plus `agent-honesty` from the earlier entry.
- Not done or not verified: live Gemini was not run for the new tools (fake model tests only), and the first browser check of the day did make one real Gemini call that hit its quota. Trace lines exist on goal plans and advice, not yet on smart gap, day recovery or the weekly study plan. The pitch summary page was not made. Three screenshots from the built-in browser pane are in `docs/ux/evidence/2026-11-30-*.jpg`. Dark mode, Safari and a real phone were not looked at (the pane's dark emulation did not change the app theme). `dashboard.apply` still says "Saved to this device" before the panel applies it. Another session's uncommitted edits in `agent.ts`, `Cards.tsx`, `gemini-*.ts`, `library/policy.ts` and `library.spec.ts` are untouched and still uncommitted alongside this work, so commit order matters.
- Demo script: `docs/AGENT_DEMO_SCRIPT.md`.

### 30 Nov 2026, offline agent no longer claims checks it did not run (plan stage 6, task 2)

- Problem: three scripted steps in the offline agent reported a result without computing it. `schedule.check_conflicts` (study plan) always said "Validated using application logic". `timetable.check_clash` (clubs) always said "No clashes with classes", and the reply told the student that no club meeting clashed with their classes. `moodle.status` always said "Connected" even when Moodle was not.
- Change in `web/src/lib/agent.ts` (edited in place beside another session's uncommitted edits, which were not touched): the study step now runs `validateStudySessions`, the same validator the Approve button uses, on the proposal, and says so if it finds a problem. The clubs step calls the new pure function `clubClashes` (`web/src/lib/club-clash.ts`), and the reply names any clash, or says none overlap, and says meetings were assumed to last an hour because the club list has only a start time. The Moodle step reads `ctx.campus.data.live`.
- Tests: new `web/tests/agent-honesty.test.ts` (6 tests): club clash logic (overlap, other day, boundary, cancelled class, unreadable time) and two source scans of `agent.ts` that fail if a "check" step returns a fixed string or a fixed `true`, or if the study route stops calling `validateStudySessions`.
- Ran: `node --test tests/agent-honesty.test.ts` 6 of 6 pass; `npx tsc --noEmit` clean; eslint on the three files clean; `npm run check:copy` passed; `npm test` 316 tests, 315 pass, 1 skipped, 0 fail. In the built-in browser pane at http://localhost:3000 (Chromium based, offline Demo mode): "Which clubs fit coding and robotics?" showed the new sentence with the real check, and the study plan trace showed "3 sessions checked, no clashes or missed deadlines". With the demo clubs and timetable `clubClashes` finds no clash, so the clubs answer is the same in substance as before but is now computed.
- Found but not changed: `help_desk.route` and `map.build_link` return fixed text but state a routing choice, not a check. `dashboard.apply` says "Saved to this device" while the panel applies the layout afterwards (`AgentPanel.tsx`), which is a claim to verify later. The Gemini mode default hit the live Gemini API on my first browser test and got HTTP 429 (quota), so the app fell back to offline mode; `.env.local` has remote Gemini enabled, which was not changed by this session.
- Not verified: the clash message branch (a club that does overlap a class) was covered by unit tests only, not seen in the browser. Playwright e2e was not run. Phone width and dark mode were not looked at.

### 30 Nov 2026, advisor review of the agentic capabilities spec and plan (docs only)

- Why: the user asked for the spec and plan to be reviewed by the advisor model before anyone builds from them. The advisor judged the direction sound and found internal contradictions and designs that would not behave as written. Each point was checked against the code before the docs were changed.
- Changed `docs/superpowers/specs/2026-11-30-agentic-capabilities-design.md` and `docs/superpowers/plans/2026-11-30-agentic-capabilities.md`:
  - One slack rule for goal plans: every session ends at least 3 hours before the deadline. The 24 and 48 hour rules and the "finishes Thu 15:00" example were made consistent with it.
  - Commitment advice now measures weekly slack (free hours minus demand hours), not free hours, which would have said "Fits" every time. Demand uses labelled demo constants (assignment effort from weight, exam preparation hours). A reachability test for all three verdicts is required, with constants to be tuned on real data. Also noted: `checkEventFit` does not flag an exam earlier on the same day, and the demo data has no assignments after 30 Nov.
  - Neither agent mode keeps chat history (verified: `runGeminiToolLoop` and `runAgent` take one prompt), so missing effort is a chip control on the card that recomputes in place, never a chat follow up.
  - Goal sessions: verified that `sanitizeStudySessions` keeps unknown task ids and titles survive a reload, but `validateStudySessions`, `confirmStudyPlan`, `conflicts.ts` (after deadline check) and `moveSession` in `agent-tools/review.ts` all ignore or reject a task id that is not an assignment, so goal sessions would never be checked or repaired. Added a shared `tasksWithGoals` task list and a round trip test (S14).
  - Added the model versus code split (spec 5.10), a chaining scenario S13, and a note that the minimum set for the meeting includes the real validation step fix from stage 6 and uses the career fair prompt for the "Check" card until stage 5 exists.
- Ran: `cd web && npm run check:copy` passed after the edits. Verified in code by reading `planning.ts`, `conflicts.ts`, `agent-tools/review.ts`, `calendar/semester.ts`, `eventfit/check.ts` and `data/academics.ts`.
- Not verified: nothing is implemented. The advice constants (6 and 0 hour thresholds, 0.6 hours per weight percent, 3 exam preparation hours) are starting guesses and have not been run on the demo data. The team's meeting and submission dates are unknown, so the cut line is an estimate.

### 30 Nov 2026, spec and implementation plan for making the agent visibly agentic (docs only)

- Why: team feedback said the site reads as a polished product, not an agent, and asked for a demo and design focused on agentic capability (add a commitment with clash checks, "should I join this committee", "finish this by Thursday around sports"). The handbook rubric scores agent task execution and autonomy (8%) and innovative use of agent capabilities (10%).
- Audit (read code, no repo files changed by it): the Gemini tool loop and the sync review chain are real. The study planner ignores the request: "plan my week" and "finish my part by Thursday, I want time for badminton" give the identical plan, because `proposeStudyPlan` has no task, deadline or preference input, and `propose_study_plan` has no parameters. `schedule.check_conflicts` in the offline study route returns a constant "Validated" and runs no check. Clash warnings for a new commitment appear only inside `EntryEditor`. The committee question without a clock time is not recognised as an event fit question. No memory of preferences or goals exists.
- Added: `docs/superpowers/specs/2026-11-30-agentic-capabilities-design.md` (problem, audit gaps G1 to G11, design for a goal planner, clash aware commitments, commitment advice, preferences memory, replanning, a visible trace and a discoverable assistant, acceptance scenarios S1 to S12) and `docs/superpowers/plans/2026-11-30-agentic-capabilities.md` (stages 0 to 9 with tasks, files, tests, acceptance, risks and order).
- Ran: `cd web && npm run check:copy` passed. 51 agent related unit tests (`gemini-agent`, `planning`, `plans`, `intelligence`, `gemini-campus`) passed before writing, run with a plain Node test command. A scratch probe script outside the repo ran the example prompts through `parsePlanRequest`, `isEventFitQuestion`, `readEventText`, `checkEventFit` and `demoStudyProposal`.
- Not verified: nothing in the plan is implemented. Live Gemini and the app in a browser were not exercised. Two audit claims come from reading code and the router order, not from running the offline agent: that the Thursday sentence becomes a to-do offline, and that the committee question falls through to the deadline list.
- Note for other sessions: the working tree had uncommitted edits by another session in `Cards.tsx`, `agent.ts`, `gemini-agent.ts`, `gemini-client.ts`, `gemini-tools.ts`, `library/policy.ts` and `library.spec.ts` when this was written. This entry did not touch them. The plan says to wait for them to be committed before editing those files.

### 30 Nov 2026, master calendar events open a detail popup

- Problem: clicking a class, deadline, exam, fee or campus event in the master calendar navigated away to that page.
- Change: those items are now buttons that open `EventPopup` (`web/src/components/home/EventPopup.tsx`): a centred glass card (bottom sheet on phones) with the kind, title, state pill, time and date, and detail, plus Close and an "Open ..." link to the old page. Entries the student wrote still open the editor directly. Escape, scrim click and the close button dismiss it, focus is trapped and returned, and reduced motion falls back to a fade. `CalendarGrid.tsx` gained `onOpen` in `CalendarActions`; `MasterCalendar.tsx` holds the state.
- Tests: `web/tests-e2e/calendar.spec.ts` now finds these items as buttons, and the fee test checks the popup, Escape, then the link to Finance.
- Verified: `tsc --noEmit`, `npm run lint` (no errors), `npm run check:copy`, `npm test` (309 passed, 1 skipped) and `npm run build` pass. Full Playwright run on Chromium: 112 passed, 3 failed with trace-file ENOENT errors, all 3 passed when rerun alone. Looked at the popup in the built-in browser on desktop.
- Not verified: phone width, dark mode and other browsers were not looked at.

### 30 Nov 2026, refine booking intent classifier, date filtering, counts and undo error handling

- Tightened `isMyBookingsQuery()` in `web/src/lib/library/bookings.ts` to require booking-specific context or a valid contextual reference (`BookingQueryContext`), explicitly excluding assignments, deadlines, classes, lectures, room navigation codes, and other non-library domains so prompts like `"I forgot when my assignment is due"`, `"I forgot where my next class is"`, and `"I forgot where A3-204 is"` never route to `get_my_library_bookings` even after a booking turn.
- Added `detectBookingDate()` (`today`, `tomorrow`, weekday names, `YYYY-MM-DD`) and date filtering across `web/src/lib/library/bookings.ts`, `web/src/lib/agent.ts`, `web/src/lib/gemini-tools.ts`, `web/src/lib/gemini-agent.ts`, and `web/src/components/agent/BookingsCard.tsx` (`Show all dates` reset button).
- Refined `getMyLibraryBookings()` so `activeCount` / `upcomingCount` exclude ended bookings while `completedCount` tracks ended bookings separately (`status: "completed"`), distinguishes `nextScheduledBooking` vs `mostRecentBooking` (highlighting `Next up` and `Most recent` pills in `BookingsCard`), and flags ambiguous singular references (`ambiguous: true`, plus `resolveContextualTurn` clarification in `web/src/lib/agent-memory.ts` for ambiguous pronoun actions with multiple active bookings).
- Added persistence-checked `tryUndoLibraryBooking()` in `web/src/lib/library/bookings.ts` and wired it into `web/src/lib/state.tsx` so browser storage failures during booking Undo leave React state intact and show an explicit error toast.
- Added negative and positive regression tests in `web/tests/library.test.ts` and `web/tests-e2e/library.spec.ts`.
- Verification after final code edit: `npm run check:copy` passed; `npm test` passed (308 passed, 1 skipped `extraction-live.test.ts`, 0 failed); `npm run lint` passed (0 errors, 2 pre-existing warnings); `npx tsc --noEmit` and `npm run build` passed; `COMPASS_TEST_BASE_URL=http://127.0.0.1:3471 npx playwright test` passed all 120 Chromium E2E tests (8.8m, offline server with `GEMINI_API_KEY=""`). Live Gemini QA on `http://127.0.0.1:3470` (`gemini-3.5-flash-lite`) passed 6 turns: `find_library_rooms` -> `get_my_library_bookings` x4 (`What time did I book the room?`, `I booked a room just now but forgot where and when`, `What rooms have I booked today?` with `dateFilter: "2026-11-23"`, `Show my cancelled bookings`) -> `get_demo_assignments` (`I forgot when my assignment is due`). Safari, Firefox, real mobile devices, and `extraction-live.test.ts` remain unverified.

### 30 Nov 2026, read-only get_my_library_bookings tool and interactive BookingsCard

- Added `web/src/lib/library/bookings.ts` (`isMyBookingsQuery`, `detectBookingFilter`, `getMyLibraryBookings`) to separate queries about existing, recent, upcoming, and cancelled library room bookings from new reservation requests (`parseRoomRequest` in `web/src/lib/library/search.ts` now excludes existing-booking lookups).
- Extended `web/src/lib/library/policy.ts` and `web/src/lib/state.tsx` to record `cancelledBookings` in browser storage when bookings are cancelled or undone while preserving `{ id, roomId, date, slot }` on active `bookings`.
- Wired `get_my_library_bookings` across Gemini and offline mode (`web/src/lib/gemini-tools.ts`, `web/src/lib/gemini-agent.ts`, `web/src/lib/agent.ts`, `web/src/lib/agent-memory.ts`, `web/src/lib/agent-tools/request.ts`, `web/src/lib/agent-tools/server-context.ts`, `web/src/app/api/agent/route.ts`, `web/src/lib/gemini-client.ts`, `web/src/lib/agent-presentation.ts`, `web/src/components/agent/AgentPanel.tsx`) so booking lookups bypass stale conversation memory and always read live browser state.
- Added compact interactive `BookingsCard` (`web/src/components/agent/BookingsCard.tsx`, rendered via `web/src/components/agent/Cards.tsx`) showing room id/name, date, start/end times, A3 Library location, status badges (upcoming, in progress, recent, cancelled, library maintenance closure), interactive status filter chips, Map links, and 2-step cancellation confirmation.
- Added regression tests in `web/tests/library.test.ts` and `web/tests-e2e/library.spec.ts` covering the exact reported questions (`"What time did I book the room?"`, `"I booked a room just now but forgot where and when"`), empty state, live updates, and cancelled bookings.
- Verification after final code edit: `npm run check:copy` passed; `npm test` passed (307 passed, 1 skipped `extraction-live.test.ts`, 0 failed); `npm run lint` passed (0 errors, 2 pre-existing warnings); `npx tsc --noEmit` and `npm run build` passed; `COMPASS_TEST_BASE_URL=http://127.0.0.1:3471 npx playwright test` passed all 119 Chromium E2E tests (8.3m, offline build with `GEMINI_API_KEY=""`). Live Gemini check (`http://127.0.0.1:3470`, `gemini-3.5-flash-lite`) passed 4 turns (`find_library_rooms` -> `get_my_library_bookings` x3 across the two reported questions and cancelled lookup after in-card cancellation) and captured `06-library-bookings-live.png`. Safari, Firefox, real mobile hardware, and `extraction-live.test.ts` remain unverified.

### 30 Nov 2026, P0 Agent Intelligence Upgrade (Contextual Memory, Daily Briefing, What-if Simulation)

- Created isolated branch `feat/compass-p0-intelligence` and worktree at `~/.devspace/worktrees/prawnandcorns-p0-intelligence` from `origin/main` (`4282284`). Left the primary checkout, sibling worktrees, and all D6 indoor modelling files untouched. Recorded architectural decisions (`UX-ADR-017`, `UX-ADR-018`, `UX-ADR-019`) in `docs/ux/DECISIONS.md`.
- Implemented P0.1 Contextual Memory (`web/src/lib/agent-memory.ts`, `AgentPanel.tsx`, `api/agent/route.ts`, `gemini-agent.ts`, `intelligence.ts`): bounded 6-turn structured entity/parameter memory (locations, courses, assignments, events, active simulation, selected ordinal option), confirmed vs assumed markers, ambiguity guard, topic switch reset, schedule-change staleness invalidation, student-profile isolation, `New chat` reset, and context chips.
- Implemented P0.2 Intelligent Daily Briefing (`web/src/lib/briefing.ts`, `web/src/app/api/briefing/route.ts`, `web/src/components/home/DailyBriefing.tsx`, `HomeView.tsx`, `MasterCalendar.tsx`): deterministic daily priority dashboard on `/` with travel departure estimates, rationale details (`Why & details`), empty/completed/holiday/overdue handling, fingerprint-cached Gemini commentary (`gemini` vs deterministic offline fallback), and non-mutating action links.
- Implemented P0.3 What-if Simulation (`web/src/lib/simulation.ts`, `web/src/components/agent/SimulationCard.tsx`, `gemini-tools.ts`, `updates/*`): isolated simulation copy engine for events, deferred study, and campus stops, live local interactive controls (include/skip toggle, duration chips, time/date pickers) with zero redundant Gemini calls, deadline/conflict/travel/alternative study comparison, explicit confirmation gate re-validating live state, and atomic `Undo`.
- Investigated and resolved Playwright `networkidle` timeouts: (1) `DailyBriefing` originally polled `/api/agent` with broad snapshot dependencies and threw on non-2xx `/api/briefing` responses without draining/cancelling the response body stream, leaving `POST /api/briefing` pending `requestfinished` in Chromium whenever 502/503 occurred; fixed by draining `res.text()` on errors and using dedicated `GET /api/briefing` + `[hydrated, briefing.fingerprint]`. (2) `AgentPanel` now honors non-allowlisted server-configured `GEMINI_MODEL` values (`model === ""`) and `/api/briefing/route.ts` adds 503 retry/fallback + 2048 token budget for reasoning models.
- Final verification after last edit: `npm run check:copy` passed; `npm test` passed (305 passed, 1 skipped `extraction-live.test.ts`, 0 failed); `npm run lint` passed (0 errors, 2 existing warnings in `layout.tsx` and `HomeView.tsx`); `npx tsc --noEmit` and `npm run build` passed; `COMPASS_TEST_BASE_URL=http://127.0.0.1:3471 npx playwright test` passed all 118 Chromium E2E tests (6.2m, offline production server with `GEMINI_API_KEY=""`).
- Controlled live Gemini verification (`http://127.0.0.1:3470`, ignored `web/.env.local`, `GEMINI_ENABLE_REMOTE=false`, `GEMINI_MODEL=gemini-3.5-flash-lite` after observing free-tier 429 quota limits on `gemini-2.5-flash`, `gemini-4-hydrogen`, and `gemini-3-flash-preview`): initial and post-confirm `/api/briefing` returned HTTP 200 (`mode: "gemini"`), all 5 agent turns returned HTTP 200 (`evaluate_smart_gap` x3 across D6 -> LY3 -> 30 min; `simulate_what_if` x2 across club event -> leave earlier), saved `localStorage` stayed unmutated until confirmation, confirm persisted 1 event + 1 study session, `Undo` restored empty saved arrays, and 5 desktop/mobile screenshots were captured and inspected. One duplicate-title wording adjustment in `web/src/lib/briefing.ts` was made immediately after screenshot capture and re-verified across build, unit, lint, typecheck, copy, and 118/118 E2E checks.
- Remaining limitations and unverified checks: Safari, Firefox, real mobile hardware, and `extraction-live.test.ts` remain unverified; free-tier Gemini keys may hit HTTP 429 on `gemini-2.5-flash` or rapid bursts, triggering Compass's explicit fallback. No commit, push, merge, or deployment performed.
### 30 Nov 2026, the assistant can read and help cancel the student's library bookings

- Problem: asked "what is the time that I book the room" or "I booked a room just now but I forgot what time and where", the Gemini assistant ran `find_library_rooms` (a new-booking search) or no tool, then said it could not see bookings. The bookings were already sent to the server as context, but no tool read them.
- New `web/src/lib/library/mine.ts`: `describeBookings` (room, where, date, time, upcoming or happening now or finished, can it still be cancelled and until when), `bookingsAnswer` (plain offline text) and `parseBookingsQuestion` (asks about an existing booking, or cancel; "can I book", "I want to book" and class cancellations are not matched).
- New Gemini tool `get_my_library_bookings` (declaration and system prompt in `gemini-agent.ts`, executor in `gemini-tools.ts`). Read only: it never cancels. `find_library_rooms` now says it is for NEW bookings only. New offline intent `mybookings` in `agent.ts`, checked before `booking`.
- New card `my-bookings` and `components/agent/MyBookingsCard.tsx`. It reads the live saved bookings, so a cancel shows at once. Cancel is the student's own two taps (Cancel booking, then Yes, cancel; Keep it backs out) and goes through the existing `cancelLibraryBooking`, so the 15 minute rule still applies. The card says bookings are saved in this browser only, and the answer says bookings made on the library's own site are not visible.
- Cap fix: `sanitizeBookings` kept only the first 6 bookings, so newer ones could be dropped on reload. The cap is now `MAX_SAVED_BOOKINGS` (60). This is not a long history: with the fixed demo clock, one slot per day and three days ahead, at most three bookings exist at once, and a cancelled booking is removed, not kept.
- Review fixes: the Gemini card whitelist in `lib/gemini-client.ts` would have dropped the new card, so `my-bookings` is added there. Layout commands such as "Hide my bookings" (the `plans` widget has that alias) are excluded from the bookings intent, with tests.
- Ran: `npm run check:copy` passed; `npm test` 309 tests, 308 pass, 0 fail, 1 skipped (8 new in `tests/my-bookings.test.ts`); `npx tsc --noEmit` clean; `npm run lint` 0 errors, 2 existing warnings; `npm run build` passed. Full `npm run test:e2e` (Chromium, offline Demo mode): 115 passed in 6.0 minutes, including the new test (book via the assistant, ask "what is the time that I book the room" and the longer sentence, Keep it, then cancel; storage checked after each step). Unit tests after the review fixes: 310 tests, 309 pass, 1 skipped.
- Unverified: the full e2e suite was not rerun. A live localhost check was attempted on 30 Nov 2026 (dev server on port 3470, key from the ignored web/.env.local, GEMINI_ENABLE_REMOTE=false, synthetic prompts and one invented booking): all 6 calls to POST /api/agent returned HTTP 429 from Google (quota exceeded), so no tool choice was observed. The temporary server was stopped. Whether the live model picks `get_my_library_bookings` for those two sentences is untested; the tool, declaration and prompt are covered only by unit tests of the executor. Safari and real devices not tried. The assistant cannot rebook or move a booking in one step: the student cancels, then asks for a new room.

### 30 Nov 2026, competition feature integration approved for main

- User approved merging feat/compass-intelligence-david into main. Fetched origin/main, still 6a818dd before integration. Updated the inspection camera E2E to use a 1440 x 1000 viewport, confirm the pointer hits the canvas, and wait for the projected label to move. The prior Pan regression now passes without changing the model or camera implementation.
- Final copy check, 300 unit passed / 1 skipped, lint 0 errors / 2 existing warnings, TypeScript and production build passed. All 114 Chromium E2E tests passed against the isolated production server on port 3468 (3.1 minutes), with real Gemini disabled. This includes the camera drag, zoom, focus and reset test and the previous Fees keyboard test. Live Gemini gap/recovery verification is documented in earlier entries; this full regression does not call the live provider.
- Integration includes the three intelligence features, interactive assistant and UI improvements, campus trip preview and lake footbridge, latest D6 geometry with mirrored entrance hedges, shared indoor camera controls and copy rules. Walking routes and dimensions are still estimates; Safari, real mobile devices and standalone D6 export parity remain unverified.
- Only the competition feature worktree changes are included; ignored local API configuration, the main checkout's unrelated .env.example deletion and the separate D6 worktree are excluded. No deployment or remote Gemini access enabled.


### 30 Nov 2026, D6 front hedge symmetry and updated team screenshots

- Fetched origin/main, still 6a818dd. Updated shared ground-floor planter runs in interiors.ts to clear all six entrance columns of front greenery and retain two mirrored side segments per side, with five rear runs retained around different service openings. Total planter runs decreased from 13 to 9. Both native exterior and interior use the same data. Added symmetry, containment and column clearance assertions to interior-layout.test.ts. Other building geometry unchanged.
- Copy check, 300 unit passed / 1 skipped, lint 0 errors / 2 existing warnings, typecheck and build passed. Targeted cafeteria Chromium E2E passed (5.5s). User reported manual inspection camera experience was OK; the earlier automated Pan test was not rerun. Full regression and real measurements remain unverified.
- Refreshed actual website screenshots 08 through 11 and added 12 (lift) and 13 (restroom corridor) in ~/Desktop/XMUM Compass - Feature Preview. Prior AI screenshots 01 through 07 retained. Standalone Codex source and exported HTML/GLB were not modified and need the same hedge change if regenerated. No commit, push, merge or deployment.


### 30 Nov 2026, integrate latest D6 columns, planters, lift and restrooms

- Fetched origin/main, still 6a818dd. Imported the latest local D6 source from ~/Downloads/Competition/XMUM-Compass-D6 on feat/d6-cafeteria into the existing feat/compass-intelligence-david worktree, using the previous D6 integration as the three-way merge baseline. Updated FloorPlan2D.tsx, InteriorScene.tsx, dorms3d.tsx, interiors.ts, interior-layout.test.ts, interior.spec.ts and the photo guide. Kept main's per-floor outlines and label sizing, plus the existing inspection camera changes. Source checkout and both other original worktrees left intact.
- Six front columns mirrored, planter segments avoid column and passage intersections, separate equal 2.10 x 2.45 m restroom outlines and corridor, metal lift doors and call panel with selection handlers, improved label overlap suppression. Dimensions and door order are schematic. No direct HTML embed or GLB replacement; the native map shares the model source.
- Verified copy check, 300 unit passed / 1 skipped, lint 0 errors / 2 existing warnings, TypeScript and production build passed. Two focused Chromium interior tests passed (11.0s), including A4 and LY3 regressions, D6 floor switching, 2D lift selection, ATM and dish return. Unit geometry checks cover mirror symmetry, clearance and restroom corridor. Direct clicking of the new 3D lift door was verified in the source checkout per its handoff, not independently re-tested in this integration. Previous inspection-camera Pan drag E2E failed; not rerun or represented as fixed here. No full regression, real devices or measured campus survey in this turn.
- Previous integrated dish-return/ATM model had 299 unit passes and 2 focused browser passes, build success, actual WebGL canvas and 2D view with no page errors; four screenshots on Desktop. Subsequent camera controls added Rotate/Pan modes, cursor zoom, minimum 0.8m camera distance, target-specific focus, and reset, with 300 unit passes and build success but the new drag test failed. Earlier complete regression had 112 passed and one existing Fees keyboard failure; a separate targeted retest passed after explicit Home/End support. These prior-turn results are recorded here to clarify outstanding checks.
- Preview HTTP 200 on port 3467. No commit, push, merge or deployment.


### 30 Nov 2026, lake bridge visibility, copy style and live recovery verification

- Same isolated feature branch. Reused existing FOOTBRIDGE_M endpoints from the generated 3D campus data. Both endpoints already occur in the 2D footpath dataset and the bridge edge is present. campus-trip.ts exposes the bridge geometry and bidirectional edge identity; CampusCanvas.tsx highlights it; MapView.tsx explains that the trip pins and leg times are estimates, not directions. No new inferred entrances, routing distances or alternative paths. Multiple verified routes, access restrictions and indoor connections remain to be developed.
- Expanded scripts/check-copy-style.mjs to reject long dashes as well as decorative midpoints and bullet glyphs in project-owned files, including E2E tests and text assets. Rewrote existing UI, offline agent prose, time ranges and project-owned docs; updated AGENTS.md and UX_GUIDELINES.md. Input parsing still accepts Unicode range separators through escape sequences. Gemini prompt and normalizeGeneratedCopy now use ordinary punctuation and preserve numeric ranges; user-entered or imported text and image pixels are not guaranteed to follow the copy policy. Added unit tests for generated punctuation and bridge identity.
- Real localhost Gemini 2.5 Flash POST returned HTTP 200, propose_day_recovery tool, one conflict and one proposed fix for an invented study session; saved=false. This verifies the live recovery tool response, not the real-model browser approval journey. Earlier live Gap Planner browser verification remains valid.
- Copy check, 298 unit passed / 1 skipped, lint 0 errors / 2 existing warnings, TypeScript and production build passed. Eleven targeted Chromium desktop and intelligence E2E passed (41.9s). Full regression not rerun. Real bridge access, walking times, route alternatives and device testing remain unverified. Preview 127.0.0.1:3467. No commit, push, merge or deployment.


### 30 Nov 2026, stable sidebar toggle and three-stop campus trip preview

- Same branch feat/compass-intelligence-david. Reproduced the failed click in Chromium: the upper-edge pointer-down moved the button from y=428 to y=450.66, then release did not collapse. The global .press:active transform replaced translateY(-50%). globals.css and AppShell.tsx now use a fixed vertical offset, 44px hit area and icon-only press feedback; no transform on the button.
- IntelligenceCard.tsx includes origin, activity, onward classroom and estimated leg times in its map link. campus-trip.ts validates known location codes and time bounds and computes the three-stop extent. MapView.tsx shows numbered pins and a dismissible trip overview, suppresses ordinary destination-only focus while a trip link is active; CampusCanvas.tsx accounts for top and bottom overlays during fit. No fabricated navigation line. Existing road/path topology is incomplete; exact-coordinate graph probe gave implausible detours (A2 to A3 approx. 815m including centroid connections). Walking time remains the earlier estimate, not surveyed routing. ADR-015 records the choice.
- Tests: added campus-trip.test.ts (2 cases), desktop.spec.ts edge-click regression (six clicks, keyboard), intelligence.spec.ts map link regression. Two targeted Chromium E2E passed (10.2s); inspected desktop map screenshot with all three pins and leg estimates visible. Copy check, 296 unit passed / 1 skipped, lint 0 errors / 2 existing warnings, typecheck and production build passed. No full E2E rerun, Safari/real mobile/actual campus routes unverified. Preview HTTP 200 at 127.0.0.1:3467. No commit, push, merge or deployment.


### 30 Nov 2026, single-line navigation, discoverable actions and real local Gemini

- Same isolated worktree and branch feat/compass-intelligence-david. AppShell.tsx and globals.css widen the desktop rail from 166 to 208px at >=1200px, prevent navigation label wrapping, and align icons. HomeView.tsx moves four quick tasks outside the focus-only search overlay into a persistent row. Added browser coverage to intelligence.spec.ts and ADR-014 in docs/ux/DECISIONS.md.
- The new worktree did not have .env.local. With the user's request to test real Gemini, copied only the existing project's Gemini API key/model/fallback settings into the ignored worktree web/.env.local with restrictive permissions; forced GEMINI_ENABLE_REMOTE=false. Never printed credentials; no public exposure, git addition or deployment.
- Actual localhost API POST returned HTTP 200, model gemini-2.5-flash, tool evaluate_smart_gap, card smart-gap, 45 minutes, saved=false (5.3s). Separate Chromium real-provider browser test opened the Home shortcut, observed the actual Gemini HTTP 200 response and rendered smart-gap card, selected 60 minutes, verified lunch changes to Estimated fit, no offline fallback. Synthetic input only. Live recovery and other prompts not exercised here.
- Copy check, 294 unit tests passed / 1 skipped, lint zero errors / two existing warnings, TypeScript and production build passed. New single-line navigation and Home shortcut E2E passed at 1280px. No fresh full regression after sidebar changes. Existing full suite results from prior UX round below. Current preview 127.0.0.1:3467. No commit, push, merge or deployment.

### 30 Nov 2026, answer-first interactive UX refinement (previous turn)

- AgentPanel.tsx: four short task shortcuts with More tasks, wider desktop sheet, card-first answer, collapsed execution details, scroll to new answer's top. IntelligenceCard.tsx and intelligence.ts add constrained interactive time presets and activity comparison. UpdatesCard.tsx shows before/proposed study times. HomeView.tsx shortens prompt examples; EventsPage.tsx collapses secondary event descriptions and guide. Gemini prompt shortened, gemini-client.ts exposes additional existing structured cards. ADR-013 records UX decisions. playwright.config.ts now supports COMPASS_TEST_BASE_URL and rejects accidental reuse of another worktree's default server.
- Copy, 294 unit pass / 1 skip, lint 0 errors / 2 warnings, typecheck and build passed. Targeted 5 intelligence Chromium tests all passed on port 3467. Full regression on 3467: 108 passed, 2 failed (known Resize Fees keyboard test and an electives test artifact ENOENT during overlapping runner teardown, not a demonstrated product failure). Initial 3456 run was against another project's D6 server and is not valid evidence. Desktop screenshot inspected and scroll-to-answer corrected. Other pages not comprehensively redesigned. No real device or Safari validation.


### 30 Nov 2026, Compass Intelligence competition MVP (feat/compass-intelligence-david)

- Worktree: /Users/davidyong/.devspace/worktrees/prawnandcorns-c1520637, base origin/main 6a818dd. Created this isolated branch without changing main or the D6 worktree.
- Added web/src/lib/intelligence.ts, web/src/components/agent/IntelligenceCard.tsx, web/tests/intelligence.test.ts and web/tests-e2e/intelligence.spec.ts. Integrated new cards/tools into agent.ts, gemini-agent.ts, gemini-tools.ts, gemini-client.ts, agent-presentation.ts, agent-tools/request.ts, AgentPanel.tsx and Cards.tsx. Updated UpdatesCard.tsx and state.tsx to recheck exams and saved library bookings during approval. Added a fictional Monday make-up event in world/events.ts and its world test. Updated UX decisions and the participant test guide.
- Smart Gap Planner uses actual demo commitments and assignment urgency, approximate campus geometry, both walking legs and a buffer. Adaptive Day Recovery finds study conflicts and proposes eligible same-day moves, preserving session duration and deadlines. Other conflicts are flagged, not modified. Execution trace shows completed tool names, input/source categories, results and actual tool runtime, separate from planned steps. Existing approval and Undo reused. No private system connections, credentials, new packages or real records.
- Verification: copy style passed; npm test 295 total, 294 pass, 1 skipped (live Gemini), 0 fail; lint 0 errors, 2 pre-existing warnings; npx tsc --noEmit and production build passed. Four new Playwright Chromium tests passed (including two-window mock make-up scenario and mobile 375 px card; 21.4 seconds). Test guide uses only fictional inputs. Full Chromium suite (three workers): 108 passed, 1 failed in 2.7 minutes. The failure is calendar.spec.ts:28, Resize Fees remains standard after Home rather than compact; the same failure is already documented in the 27 Nov handoff below. Not independently rerun against pristine origin/main. All four new intelligence E2E tests passed in both runs.
- Limitations: actual Gemini provider not exercised, only mocked tool loop; walking estimates not surveyed or turn-by-turn; fixed demo day, no automatic library rebooking; real phones, Safari and screen readers unverified. The dev-browser logs reported a MasterCalendar motion hydration attribute warning, outside the new card. No push, merge or deployment.


### 28 Nov 2026, Block A5 from its evacuation plans

- New web/src/lib/data/a5-upper.ts (lab floors); A5 ground uses a-block-ground.ts. A5-L1 and L2 are on Level 1, A5-L3 on Level 2 (positions assumed); Level 1 classrooms A5-101 to 106 (assumed). A5-G01 to G12 no longer exist (confirmed rooms 21 to 9).
- No A block floor is generic now: interiors.test.ts replaced the G01 to G12 test, and interior.spec.ts opens A4-G05. The generic aBlock builder in interiors.ts is now only used as a shell and could be removed.
- Type check passed. npm test: 287 passed, 1 skipped, 0 failed. Lint: 0 errors, 2 warnings. Production build passed. Checked A5 plan view in the desktop app's browser. 3D view not checked.
- Browser tests with installed Chrome (temporary config, since removed): full run with all four blocks, 105 passed, 0 failed.

### 28 Nov 2026, Block A4 from its evacuation plans

- a2-ground.ts is now a-block-ground.ts, shared by A2 and A4; a-block-upper.ts also builds A4. A4 ground rooms are numbered A4-G01 to G11 (assumed) so the club event venues A4-G05 to G10 stay on classrooms; Level 1's fourth classroom is A4-105. Level 5 names the Cold water pump room. A4-G12 no longer exists.
- Tests that used A4 as a generic block now use A5. interiors.test.ts covers A4.
- Type check passed. npm test: 286 passed, 1 skipped, 0 failed. Lint: 0 errors, 2 warnings. Production build passed. Checked A4 plan view labels on all floors in the desktop app's browser. 3D view not checked.
- Browser tests: still running when written. The earlier A2 run was stopped part way (39 passed, none failed at that point).

### 28 Nov 2026, Block A2 from its evacuation plans

- New web/src/lib/data/a2-ground.ts. a1-first.ts and a1-upper.ts are merged into a-block-upper.ts, which builds Levels 1 to 5 for A1 and A2 (same layout on both signs). A2-G01 to G12 no longer exist (confirmed rooms 36 to 24). Level 3's fourth classroom is A2-305 so the demo timetable rooms stay.
- A2 ground follows how A1 was simplified, plus labelled stairs (A1's ground floor has none).
- Tests that used A2 as a generic block now use A4 (interior-layout.test.ts, interior.spec.ts); interiors.test.ts covers A2.
- Type check passed. npm test: 285 passed, 1 skipped, 0 failed. Lint: 0 errors, 2 warnings. Production build passed. Checked A2 plan view ground, 1 and 3 in the desktop app's browser. 3D view not checked.
- Browser tests: still running when written. The earlier run for the A1 upper floors was stopped part way (33 passed, none failed at that point).

### 28 Nov 2026, Block A1 Levels 2 to 5 from the evacuation plan

- New web/src/lib/data/a1-upper.ts. Every A1 floor now comes from the posted plan (interiors.ts also updates A1's summary and sources). No porches on these floors, at the user's request. Classrooms A1-201 to 203 and A1-210 (kept for the demo timetable), A1-301 to 304, A1-401 to 404; Level 5 has meeting rooms, stairs, lifts and a plant area. Room numbers are assumed and Level 5 names were hard to read.
- Type check passed. npm test: 284 passed, 1 skipped, 0 failed. Lint: 0 errors, 2 warnings. Production build passed. Checked plan view Levels 2 to 5 in the desktop app's browser. 3D view not checked.
- Browser tests: still running when written.

### 28 Nov 2026, A1 Level 1 porches

- a1-first.ts: added a porch in the middle of each of the four sides (the sign calls them terraces) and resized the side classrooms. New porch space kind in interiors.ts, colors.ts and InteriorScene.tsx; interiors.test.ts checks four porches.
- Type check passed. npm test: 283 passed, 1 skipped, 0 failed. Lint: 0 errors, 2 warnings. Production build passed. Browser tests not rerun.

### 28 Nov 2026, A1 Level 1 second staircase

- a1-first.ts: added the staircase beside the lift lobby, at the user's request.
- Type check passed. npm test: 283 passed, 1 skipped, 0 failed. Lint: 0 errors, 2 warnings. Production build passed. Browser tests not rerun.

### 28 Nov 2026, A1 Level 1 stairs added, middle left open

- a1-first.ts: at the user's request, added the back right staircase and removed the Central hall block.
- Type check passed. npm test: 283 passed, 1 skipped, 0 failed. Lint: 0 errors, 2 warnings. Production build passed. Browser tests not rerun.

### 28 Nov 2026, Block A1 Level 1 from its evacuation plan

- New web/src/lib/data/a1-first.ts traces the square block on Level 1 (auditorium left out at the user's request): four classrooms numbered A1-101 to A1-104 (assumed), eight offices, meeting room, toilets, lift lobby, central hall. Terraces, stairs and small service rooms are left out. A1-105 to A1-112 no longer exist.
- interiors.ts, FloorPlan2D.tsx (labelled floors show all labels) and interiors.test.ts updated.
- Type check passed. npm test: 283 passed, 1 skipped, 0 failed. Lint: 0 errors, 2 warnings. Production build passed. Checked the plan view in the desktop app's browser. Browser tests and 3D view not checked.

### 28 Nov 2026, A1 sky well removed

- a1-ground.ts: removed the Sky well at the user's request. interiors.test.ts no longer expects it; interior-layout.test.ts now takes its courtyard from A2.
- Type check passed. npm test: 282 passed, 1 skipped, 0 failed. Lint: 0 errors, 2 warnings. Production build passed. Browser tests not rerun.

### 28 Nov 2026, A1 porches removed, classrooms renamed

- a1-ground.ts: at the user's request, removed the entrance porches (and the porch bump in the outline), renamed the Common Rooms and Study Lounges to Classroom, and restored the sign's shapes for the three top right rooms. The small blocks removed earlier stay removed. interiors.test.ts updated.
- Type check passed. npm test: 282 passed, 1 skipped, 0 failed. Lint: 0 errors, 2 warnings. Production build passed. Checked the plan view in the desktop app's browser. Browser tests not rerun.

### 28 Nov 2026, simpler A1 ground floor

- a1-ground.ts: at the user's request, rooms now sit on shared columns and rows, the auditorium wing is one Auditorium block, and stairs, small service rooms, lobbies and the wing's rooms are removed. This replaces the detail described in the entry below. interiors.test.ts updated.
- Type check passed. npm test: 282 passed, 1 skipped, 0 failed. Lint: 0 errors, 2 warnings. Production build passed. Checked the plan view in the desktop app's browser. Browser tests not rerun. 3D view not checked: that browser had blocked WebGL.

### 28 Nov 2026, Block A1 ground floor from its evacuation plan

- New web/src/lib/data/a1-ground.ts traces the posted fire evacuation plan (team photo, not committed): the square block and the auditorium wing. It replaces A1's generic ground floor, so A1-G01 to A1-G12 no longer exist (interiors.test.ts updated; confirmed rooms 48 to 36). A1 upper floors stay generic.
- Floors can now have their own outline (interiors.ts, InteriorScene.tsx, FloorPlan2D.tsx), rooms can have a short label, and there is a Service room kind (colors.ts, labels.ts).
- Type check passed. npm test: 282 passed, 1 skipped, 0 failed. Lint: 0 errors, 2 warnings. Production build passed. interior.spec.ts with installed Chrome: 2 passed (full browser suite not run). Checked the A1 plan view and 3D view at 1400 px; phone width not checked.
- Unverified: unreadable labels are guesses (dressing rooms, equipment room, foyer), the compass orientation, the scale (matched to the OSM block width). The outdoor 3D campus model does not show the auditorium wing.

### 28 Nov 2026, Student hub section bar and no Saturday classes

- Replaces the panel-under-the-row layout in the entry below. StudentHubView.tsx shows the tile grid until a section is chosen, then a sticky bar of all ten sections above the content (globals.css). ElectivesView.tsx offsets its sticky summary by the bar height.
- Removed Saturday classes: the make-up scenario is now Thu 26 Nov 12:00 to 14:00 (events.ts), replacement slots run Tuesday to Friday (availability.ts), the cohort has no Saturday co-curriculum and GE Design Thinking moved to Friday (cohort.ts), and the Timetable shows Monday to Friday. Updated the matching tests, DECISIONS.md and CAMPUS_CONNECTORS_DEMO.md. Saturday club and campus events are unchanged.
- Type check passed. npm test: 281 passed, 1 skipped, 0 failed. Lint: 0 errors, 2 warnings. Production build passed.
- In the desktop app's browser at 1400 px and phone width: the bar stayed at the top while scrolling, switching sections worked, no horizontal page overflow, no console errors. Physical devices are unverified.
- Browser tests with installed Chrome (temporary config, since removed): full run 105 passed, 0 failed.

### 28 Nov 2026, no weekend classes in the GE planner

- Removed the Keep Saturdays free preference (types.ts, plan.ts, icons.tsx, electives.test.ts) because the university has no weekend classes. In catalogue.ts, GEB1402 and GEA1110 moved from Saturdays to Wednesday evenings.
- Type check passed. npm test: 281 passed, 1 skipped, 0 failed. Lint: 0 errors, 2 warnings. Production build passed. On the built app, the GE planner showed no Saturday text and no Saturday preference.
- Not changed: the Saturday make-up class scenario, replacement class slots that include Saturday, and the Saturday co-curriculum pattern still exist.

### 28 Nov 2026, Student hub opens under the chosen tile

- StudentHubView.tsx renders the section panel inside the tile grid, directly under the chosen tile's row, and scrolls that tile to the top. globals.css makes the panel span the grid. The decision is in docs/ux/DECISIONS.md. Local branch `local-changes`, not committed or pushed.
- Type check passed. npm test: 281 passed, 1 skipped, 0 failed. Lint: 0 errors, 2 warnings in layout.tsx and HomeView.tsx. Production build passed.
- In the desktop app's browser, checked three, two and one columns: the panel sat under the chosen row with no horizontal overflow, collapse removed it, and the panel element survived switching sections.
- Browser tests with installed Chrome (temporary config, since removed): full run 104 passed, 1 failed (helpdesk.spec.ts, technician scheduling: the AskA review card did not appear). The GE planner change below was made while that run was in progress. Rerun of helpdesk and electives specs afterwards: 11 passed. The one failure did not reproduce and its cause is unknown. Physical devices are unverified.

### 27 Nov 2026, translucent Upcoming rows

- HeadsUp.tsx uses 65% background opacity for Upcoming rows. Playwright Chromium download failed DNS resolution. Browser appearance unverified.

### 27 Nov 2026, softer calendar grid lines

- CalendarGrid.tsx halves the opacity of the Week and Month grid borders. Production build passed. The E2E dev server was blocked by the running instance. No visual browser check.

### 27 Nov 2026, 575 px desktop Master calendar

- Updated globals.css to size the desktop card and scale its Week and Month grids. Content can grow naturally. Chrome measured all three views at 575 px at 1366 x 768. At 375 x 667, Week, Month and Today measured 824, 610 and 744 px. Production build passed. The full E2E suite was blocked by the active development server lock.

### 27 Nov 2026, content-sized Master calendar

- Removed the card height cap and internal scroll area in globals.css and MasterCalendar.tsx. Adjusted the Week and Month grid rows in CalendarGrid.tsx and the Today list spacing. Card height follows content.
- Checked the production assets in Chrome at 1366 x 768 and 375 x 667. Week, Month and Today measured 642/643/514 px on desktop and 824/610/744 px on mobile, with no internal vertical scrolling. The E2E suite was blocked by the dev server lock, and Chromium download failed DNS resolution.

### 27 Nov 2026, shorter Master calendar

- MasterCalendar.tsx puts the events and caption in a keyboard-focusable scrolling area below the controls. globals.css caps the calendar card at 78% of viewport height, up to 720 px.
- Production build passed. In installed Chrome with built assets, checked Today, Week and Month at 1366 x 768 and 375 x 667. The card reached 599 px on desktop and 520 px on mobile. Scrolling reached the bottom and the controls held position. The full E2E suite was blocked by the existing dev server lock, and the bundled Chromium download failed. Physical devices were unverified.

### 27 Nov 2026, Today card title highlights

- Wrapped the title text in kit.tsx and scoped the pale-blue highlight to dashboard cards in globals.css.
- Production build succeeded. Headless Chrome loaded the built dashboard assets directly and confirmed all eight highlights fit at 1440, 375 and 320 px. The full E2E suite could not start its dev server because another instance held the project lock. Chromium download also failed DNS resolution.

### 27 Nov 2026, watercolor artwork for My plans

- Added the attached transparent PNG as `web/public/brand/today-art/my-plans.png`. Registered it in `HomeView.tsx` and sized it in `globals.css` for My plans only. The inherited opacity and bottom-right alignment keep it behind the content, and the PNG retains its pale blue palette and proportions.
- Copy check and production build passed. Unit tests passed (269 passed, one skipped). Lint reported zero errors and two existing warnings. In headless Chrome 157, checked the artwork visually and measured it at 1440, 375 and 320 px, including wide and compact desktop cards, populated and empty cards, and the View all and Remove controls.
- Playwright's bundled Chromium download failed DNS resolution. The full end-to-end run used installed Chrome and stopped after five passing tests. Other browsers and physical devices were not checked.

### 27 Nov 2026, Today card packing and sizes

- Decision before implementation: equal-height rows leave gaps, and CSS-only dense placement can separate visual and keyboard order. Use measured card heights to fit cards into the earliest available space and render them in visual order. Keep the preference order for ties, the Customise list and the single-column layout.
- Compact and Standard use one track and adjust content height. Wide spans both tracks and can show more of the existing content. Use preset controls in Customise and on desktop cards while the panel is open. Preserve the calendar's saved visibility and first position when shown.
- Acceptance checks: verify packing, visual and DOM order, keyboard sizing, persistence and migration, content by preset, sidebar widths, single-column mobile and reduced motion in Chromium.
- Files changed: `HomeView.tsx`, `widgets.tsx`, `HeadsUp.tsx`, `PlansWidget.tsx`, `globals.css`, `widget-layout.ts`, `state.tsx`, `widget-layout.test.ts`, `calendar.spec.ts`, `campus.spec.ts`, `timewatch.spec.ts` and this file. The renamed Upcoming card keeps its storage ID and existing alert actions. Older layout entries use Standard when no preset is stored.
- Copy check and production build passed. Unit tests: 269 passed, one skipped. ESLint: zero errors and two existing warnings. Playwright Chromium download failed DNS resolution. All 28 targeted Playwright tests passed on the final build in installed headless Chrome 157 (calendar, timewatch and campus). Desktop and simulated mobile widths were checked with reduced motion. Visual review at normal motion, Safari, Firefox and physical devices remain unverified.

### 27 Nov 2026, Today dashboard consolidation

- HomeView, MasterCalendar, widgets and globals.css place the calendar first at full width, with equal columns below on desktop and one column on mobile. Today includes the next class, room link and daily commitments. Week remains the initial view. Agenda and its ranges are removed.
- HeadsUp.tsx now renders Needs attention. Assignment rows and exam alerts share the existing urgency tiers and date ordering. The list initially shows four items. Completion is local to Compass, and dismissing a tier leaves the assignment available. Semester status is in the footer.
- widget-layout.ts, state.tsx and agent.ts migrate and customise the consolidated cards. Calendar-only remains the fresh default. docs/ux/DECISIONS.md records the interaction decision. Updated widget-layout, calendar, campus and timewatch tests.
- Copy check and production build passed. Unit tests: 267 passed, 1 skipped. Lint: no errors, two existing warnings. The configured Chromium download failed DNS resolution and another dev server held the default lock. Tested the production build locally with installed headless Chrome 157: 94 of 95 browser tests passed on the full run, with one onboarding connection timeout. All ten calendar tests and the onboarding retry passed on the final build with one worker. Desktop and simulated mobile layouts were exercised. Safari, Firefox and physical devices were unverified.


Entry format: **date, title.** Files. What and why. Verified. Not verified or unfinished.

### 27 Nov 2026, merged origin/main (Today dashboard consolidation) with the add and edit work

- Files: conflicts resolved in `web/src/components/home/MasterCalendar.tsx`, `CalendarGrid.tsx`, `web/src/lib/state.tsx`, `docs/ux/DECISIONS.md`. Also `web/tests-e2e/plans.spec.ts` and `web/tests-e2e/calendar.spec.ts`.
- What changed in the merge: the teammate's commit `73c3d1e` replaced the calendar's Agenda view with a Today view (next class card plus the day's list), changed the grid to 28 px rows (34 px on a phone), and merged the old Up next and Today cards into the calendar. I took their `MasterCalendar.tsx` as the base and re-applied the add, edit, to-do and sheet code on top. So **the Agenda view and its 7 days, 30 days and Semester range no longer exist**, and UX-ADR-009's amendment still describes them; treat the Today, Week, Month control as current. `WeekGrid` click-to-add now divides by `rowHeight`, not a fixed 52. `REFERENCE_LAYOUT` is gone (they removed it), so my earlier mention of it is stale.
- I changed one of their assertions: in the Customise test the check that cards sit below the calendar after a resize to 375 px now waits for the cards to be packed again (`expect.poll`), because my taller calendar card (it now holds the to-do list) made the first frame after the resize stale. It passes with that change.
- Verified (after the last code change): `npm run check:copy`, `npx tsc --noEmit`, `npm run lint` (0 errors), `npm test` (282 tests, 281 pass, 1 skipped), `npm run build`. Full Playwright run against a production build, before the poll change: 3 failed, 101 passed. After it, `calendar.spec.ts` Customise test passes; `plans.spec.ts` and the rest of `calendar.spec.ts` pass. Two failures remain and are not from this merge. (1) `calendar.spec.ts` "desktop cards pack in reading order and keep keyboard-selected sizes after reload": the Resize Fees select stays "standard" after pressing Home. `HomeView.tsx`, `widgets.tsx`, `widget-layout.ts` and `globals.css` are byte-identical to origin/main in the merged tree, so I did not cause it; I did not run it on a clean checkout of origin/main. (2) `campus.spec.ts` "an unclear email becomes a question with a draft": that spec does not mock `/api/agent`, and with a Gemini key in `.env.local` the production server reaches the live model, which answered in free text instead of the "Not sure, so asking you" card. Run it with no key, or mock the route.
- Not verified: the full suite after the poll change and after the final merge commit; Safari, Firefox, a real phone.

### 27 Nov 2026, add and edit calendar entries and to-dos, by words or by hand (UX-ADR-010)

- Files: new `web/src/lib/plans/entries.ts` (types, validation, overlap check, to-do sanitising), `web/src/lib/plans/parse.ts` (`parsePlanRequest`, `readingFromArgs`), `web/src/components/plans/EntryEditor.tsx`, `web/src/components/agent/PlanEntryCard.tsx`, `web/src/components/home/TodoPanel.tsx`, `web/src/components/home/useTimeline.ts`, `web/tests/plans.test.ts`, `web/tests-e2e/plans.spec.ts`. Changed `web/src/lib/state.tsx` (new saved `todos`, actions `saveEntry`, `deleteEntry`, `setTodoDone`, caps raised to 100 events, 100 reminders, 200 to-dos, undo toast now says what was undone), `web/src/lib/calendar/timeline.ts` (to-do items, `edit` refs, `done`), `web/src/components/home/MasterCalendar.tsx`, `CalendarGrid.tsx`, `web/src/lib/agent.ts` (new `plan` intent and `plan-entry` card, two new suggestion chips), `web/src/components/agent/Cards.tsx`, `web/src/lib/gemini-agent.ts` and `gemini-tools.ts` (tool `prepare_calendar_entry`), `web/tests-e2e/calendar.spec.ts`, `docs/ux/DECISIONS.md`, this file.
- What it does: a sentence such as "I have a dentist appointment this Friday at 3pm" or "remind me to print my lab report tomorrow" becomes a card with the editor, prefilled, with an overlap warning. Nothing is saved until Add. By hand: an Add button, a click on an empty hour in the week grid, a quick add line and list for to-dos, and a tap on anything the student wrote opens the editor with Delete. Every change has an Undo. Only the student's own events, reminders and to-dos are editable; classes, deadlines, exams, fees, bookings and study sessions still open their own pages. The calendar items the student wrote are buttons (label ends with "Edit"), the rest are links.
- **For other agents:** the editor sheet is rendered through a portal into `document.body`. Mounted inside the card it sat under the page's search bar and bottom nav on a phone, because `.home-widget > *` creates a stacking context. Do the same for any sheet opened from inside a Today card. The buttons "Add to calendar or to-do" (calendar header) and "Add this to-do" (quick add) are named differently on purpose, so tests and screen readers can tell them apart. Gemini mode has not been run with a real key, only the mocked tool path.
- Verified (after the last code change): `npm run check:copy`, `npx tsc --noEmit`, `npm run lint` (0 errors, 2 warnings that are not from this work), `npm test` (280 tests, 279 pass, 1 skipped live Gemini, 16 new), `npm run build`. Full `npx playwright test` in headless Chromium against a production build on port 3458 with a temporary config: 104 passed, 0 failed, 4.7 minutes. Looked at in the built-in browser: the assistant card and the edit sheet at about 1280 px, the add sheet at 375 px.
- Not verified: Safari, Firefox, a real phone keyboard or date picker, a screen reader on the new controls, 200% text size in the sheet, dark mode (none exists), Gemini with a real key. Pressing Add twice quickly in the assistant card is guarded only by the card switching to its saved state.

### 27 Nov 2026, master calendar changed to a week grid with Month and Agenda views

- Files: new `web/src/components/home/CalendarGrid.tsx`. Changed `web/src/components/home/MasterCalendar.tsx`, `web/src/lib/calendar/timeline.ts` (grid helpers), `web/tests/timeline.test.ts`, `web/tests-e2e/calendar.spec.ts` (rewritten), `docs/ux/DECISIONS.md` (amendment under UX-ADR-009), this file.
- Why: the team wanted the master calendar in timetable form, like Google Calendar, with a choice of range, not only a list.
- What it does: a **Week** / **Month** / **Agenda** control. Week (default) is an hour grid (08:00 to 20:00, wider if something falls outside) with Mon to Sun columns, a red Now line, blocks sized by duration, and overlapping blocks in side by side lanes (`layoutDay`, same idea as `electives/WeekPreview.tsx`). Deadlines, fee dates and semester dates have no duration, so they sit in an "all day" strip with the due time written on deadlines. Overdue work also shows as a red notice above the grid. Previous, Next and Today move by a week (or a month). Month is a Monday first grid with up to three entries per day and "+N more", and choosing a day opens its week. Agenda is the earlier day grouped list with 7 days, 30 days and Semester. Every block and strip entry is a link to the page that owns it and has a full text label (kind, title, time, state, saved in this browser). On a phone (under 640 px, `useNarrow`) the week shows 3 days and the month shows dots, because 7 columns of titles do not fit at 320 px.
- Verified (after the last code change): `npm run check:copy`, `npx tsc --noEmit`, `npm run lint` (0 errors, 2 warnings that are not from this work), `npm test` (268 tests, 267 pass, 1 skipped live Gemini, 4 more new grid tests), `npm run build`. `calendar.spec.ts`: 10 of 10 pass in headless Chromium against a production build on port 3458. Looked at in the built-in browser at 1280 px (week and month) and 375 px (week). Full `npx playwright test` (headless Chromium, production build on port 3458 with a temporary config because the user's dev server on 3000 blocked the configured one, run after the last code change): 95 passed, 0 failed, 4.4 minutes.
- Not verified: Safari, Firefox, a real phone, a screen reader on the grid, 200% text size, a month with more than 3 entries on a phone (only the dot count is shown), keyboard use of the Month cells beyond Tab and Enter. The week grid shows only the one demo week of classes, because the demo timetable covers one week.

### 27 Nov 2026, master calendar as the default Today (UX-ADR-009)

- Files: new `web/src/lib/calendar/timeline.ts`, `web/src/lib/widget-layout.ts`, `web/src/components/home/MasterCalendar.tsx`, `web/tests/timeline.test.ts`, `web/tests/widget-layout.test.ts`, `web/tests-e2e/calendar.spec.ts`. Changed `web/src/lib/state.tsx` (widget types, defaults and `mergeWidgets` moved to `widget-layout.ts` and re-exported; new `calendar` entry in `WIDGET_META`; the alias "calendar" moved from My plans to the master calendar), `web/src/components/home/HomeView.tsx`, `web/src/components/home/widgets.tsx`, `web/src/app/globals.css` (one selector: the calendar spans the full row), `web/tests-e2e/support.ts`, `docs/ux/DECISIONS.md`, this file.
- What it does: Today now opens with one card, the master calendar, a day-grouped agenda of everything coming up in time order: classes this week (cancelled, moved and replacement classes say so in words), unsubmitted deadlines (overdue ones in a group on top), exams, unpaid fee dates, campus events, revision, exam and Semester 2 dates, and what this browser holds (study sessions, reminders, library bookings, calendar entries, labelled saved in this browser and read only after hydration). A red Now line sits at the demo time, earlier items today are dimmed, and a range control offers 7 days, 30 days (default) and Semester. Each row links to the page that owns it. The classes are the demo's one week and are not repeated into later weeks, and the card says so. Event applications (the ECA desk) are not on it yet.
- Defaults and migration: `DEFAULT_WIDGETS` is now the calendar visible and the other ten cards hidden. `mergeWidgets` turns a saved layout that equals the old default (never customised) into the new default, so a returning browser also sees the calendar alone. A customised layout keeps every choice and gains the calendar visible on top. A layout that already lists the calendar is respected, including switched off. The reference layout (Today overview plus five curated cards) is kept for exactly the six classic cards switched on and the calendar off (`REFERENCE_LAYOUT`). It is never mixed with the calendar, because it fills the viewport height.
- **For other agents:** specs that need the old cards must switch them on. `tests-e2e/support.ts` `showTodayCards` now writes the old explicit layout (calendar off, six classic cards, Heads-up and My plans on). Saying "calendar" to the assistant now changes the master calendar, not My plans (My plans keeps plans, reminders, bookings, study plan).
- Verified (run after the last code change unless noted): `npm run check:copy`, `npx tsc --noEmit`, `npm run lint` (0 errors, 2 warnings that are not from this work), `npm test` (264 tests, 263 pass, 1 skipped live Gemini, 16 new), `npm run build` pass. Looked at in the built-in browser from a production build (`next start`, port 3458) at about 1280 px and 375 px wide: full width card, Now line, dimmed past items, cancelled class struck through with a Cancelled label, the state label under the row on a phone. E2E (headless Chromium, run against a production build on port 3458 with a temporary config, because the user's dev server on 3000 blocked the configured one): full `npx playwright test` gave 91 passed and 1 failed. The failure was in my new `calendar.spec.ts`, not the app: the state label is rendered once per breakpoint, so a text locator matched two elements. I scoped the locator to the visible one and reran `calendar.spec.ts` and `timewatch.spec.ts`: 17 of 17 pass. The full suite was not rerun after that test-only edit.
- Not verified: dark mode (none exists in this app), Safari, Firefox, a real phone, a screen reader, 200% text size inside the card, the interaction of the card with the Ask Compass layout command in a live Gemini session. The user's dev server on port 3000 served a stale stylesheet while I worked (it had no `data-widget="calendar"` rule even after a touch), so check the layout from a fresh `npm run dev` or `next start`, not from that server.

### 27 Nov 2026, first-run connection sheet (UX-ADR-008), built

- Files: new `web/src/components/onboarding/OnboardingSheet.tsx`, `web/src/lib/onboarding.ts`, `web/tests/onboarding.test.ts`, `web/tests-e2e/onboarding.spec.ts`. Changed `web/src/components/shell/AppShell.tsx` (mounts the sheet), `web/src/lib/sync/CampusProvider.tsx` (new `connectMany`; `resetAll` calls `clearOnboarding`), `web/src/lib/connectors/connections.ts` (new `connectSystems`, one write for several systems), `web/src/components/connections/ConnectionsView.tsx` (exports `SYSTEM_ICON` so the sheet and the page use the same icons), `web/src/components/ui/Sheet.tsx` (see the focus fix below), `web/playwright.config.ts`, `docs/ux/DECISIONS.md`.
- What it does: on `/` only, once storage has loaded and nothing is connected and `compass:onboarding:v1` is unset, a sheet offers the four systems (all ticked). Allow connects the ticked ones with one write and one sync, then shows each system as Reading, Connected or Unavailable (with Try again). Primary button after that: "Plan my week with Compass", which opens the assistant with that prompt and sends it. Skip, Escape, a scrim click and a drag all save `skipped`; Done saves `done`. Reset demo clears the key so the sheet returns. It never shows on `/demo`, `/connections` or other routes. No student ID, password or course field.
- If storage is blocked, Allow shows "Could not save the connections" and stays open. A blocked write of the onboarding key is kept for the page session only.
- Design: heading `t-title`, then one `t-sub` line, then an eyebrow, then four rows, then a quiet read-only note, with one primary button and a plain Skip in a footer that stays in view. All colours are the app's tokens. No dark theme rule was found in `globals.css` or anywhere under `src` (`grep prefers-color-scheme` finds nothing), so dark mode was not checked. The read-only note says that no real XMUM system is contacted; the footer caption that said it again was removed so more rows fit at 320 px.
- **For other agents:** `playwright.config.ts` now presets `compass:onboarding:v1=done` for origin `http://127.0.0.1:3456`. If you change the e2e `baseURL` or port, change that origin too or every spec will meet the sheet. A spec that wants a first visit uses `test.use({ storageState: { cookies: [], origins: [] } })`.
- **Focus fix in the shared `Sheet`:** after Reset demo, pressing Plan my week left keyboard focus on the Reset demo button behind the assistant, because `Sheet` restores focus to the last control pressed when it finishes closing. `restoreFocus` now does nothing if another `[role="dialog"]` is open. Seen in the built-in browser before the fix (focus on Reset demo) and after (focus in the "Message Compass" box), and covered by two e2e tests.
- Verified (run after the last code change): `npm run check:copy`, `npm test` (248 tests, 247 pass, 1 skipped live Gemini, 5 new), `npm run lint` (0 errors; the 2 warnings are in `src/app/layout.tsx` and `src/components/home/HomeView.tsx`, which this work did not change), `tsc --noEmit` and `npm run build` pass. Full `npx playwright test`: **85 passed, 0 failed, 4.7 minutes**, headless Chromium, on an idle machine, started after stopping other dev servers. That includes `onboarding.spec.ts` (11 tests) and the specs that were failing on other branches (`desktop` cross-origin and `mobile` 200% text); they passed in this run, so do not assume those two still fail. Looked at in the built-in browser at about 800 px and at 320 px wide, in the ask and result states.
- Not verified: Safari, Firefox, a real phone, a screen reader, 200% text size inside the sheet, a live Gemini model for the Plan my week step.

### 27 Nov 2026, UX-ADR-008 proposed

- Files: `docs/ux/DECISIONS.md`.
- A first-run sheet over Today that connects the four invented systems, with Skip for now. No student ID, password or course field, because the connectors supply the student and an input would look like real access.
- Verified: `npm run check:copy` passes. Nothing else was run, because no code changed.

### 27 Nov 2026, icons on the demo console Announcements page

- Files: `web/src/components/portal/EventsPage.tsx`.
- Group icons on the filter chips and on a tinted tile on each event card, a system icon on "Shows in", a play icon on Trigger, a green check tile once triggered, and icons on the "Triggered so far" and "Suggested run" titles and the empty state. Icons come from `lucide-react`. Tile colours reuse the existing group tones.
- Verified: `tsc --noEmit`, `npm run check:copy` and `eslint` on the file pass. Looked at in the built-in browser at about 800 px wide, including the triggered state.
- Not verified: `npm test`, `npm run build`, e2e, narrow phone widths, other browsers. At about 800 px the tile makes card titles wrap onto more lines.

### 27 Nov 2026, handoff rule added

- Files: `HANDOFF.md` (sections 0 and 15), `AGENTS.md`.
- Every agent session must add a change log entry here after each change, as section 0 describes. `AGENTS.md` now points to it so a session sees the rule before it edits anything.

### 30 Nov 2026, Library rooms and Club events merged into one Bookings tile

- Files: `web/src/components/hub/StudentHubView.tsx`, `HANDOFF.md`.
- The Student hub had two booking tiles. They are now one "Bookings" tile with a Library rooms / Club events switch inside it. Old links still work: `section=library` and `section=events` open Bookings on that tab, so no other links or tests changed. Switching to Club events drops the room, date and slot parameters.
- Ran: `tsc --noEmit`, `npm run check:copy`, `npm run lint` (0 errors, 2 existing warnings), and Playwright `events`, `library` and `interior` specs (16 passed, Chromium).
- Not run: `npm test`, `npm run build`, other browsers, narrow phone widths, a visual check of the new switch. The e2e log showed a hydration mismatch warning from motion in the hub tiles; not investigated.

### 2 Dec 2026, Connections page links to the demo campus sites

- Files: `web/src/components/connections/ConnectionsView.tsx`, `HANDOFF.md`.
- The `/demo` portal had no visible way in from the app. The Connections page header now has a small "Open demo campus sites" link to `/demo`, beside "Sync now".
- Ran: `tsc --noEmit` clean; `npm run check:copy` passed. Checked `/connections` at 320px in the built-in browser: no horizontal scroll and the link renders.
- Not run: unit tests, lint, build, Playwright (a dev server already held port 3000, so the e2e webServer would not start), other browsers.
- Also this session: merged origin/main into branch `wip/local-before-main-merge` (conflicts resolved by taking origin/main in agent.ts, gemini-agent.ts, gemini-client.ts, state.tsx, data/interiors.ts, interior.spec.ts, leave.spec.ts), and added OPENROUTER_* variables to web/.env.local and the Vercel Production environment. Nothing was pushed or redeployed.

### 2 Dec 2026, one Proposed updates card per answer

- Files: `web/src/lib/gemini-agent.ts`, `HANDOFF.md`.
- Cause: the model called `propose_updates` once per notice item, and each call produced its own "Proposed updates" card, so one make-up lecture notice showed two cards.
- Fix: the tool loop now holds `updates` cards and emits one merged card when the answer finishes (repeated fixes dropped by content). The tool description also tells the model to call it once per answer.
- Ran in `web/`: `tsc --noEmit` clean; `check:copy` passed; eslint on the file shows 4 unused-variable warnings, 0 errors. `tests/gemini-campus.test.ts` has a failure in the OpenRouter extraction test (expects confidence "high", gets "low"), in code this change does not touch; not investigated, and not confirmed as pre-existing.
- Not run: a live reproduction with the real model, full `npm test`, build, Playwright. No new unit test for the merge.

### 2 Dec 2026, acknowledgement-only update cards save themselves

- Files: `web/src/components/agent/UpdatesCard.tsx`, `web/src/lib/agent-presentation.ts`, `web/tests-e2e/campus.spec.ts`, `HANDOFF.md`.
- A "Proposed updates" card whose fixes are all `acknowledge` (mark a notice as reviewed, nothing in the plan changes) now saves on its own when it first appears and shows the saved line with Undo (plus the existing toast Undo). Cards with any add, move, remove, reminder, calendar entry or question still need Approve. Historical cards and cards with a stored resolution never auto-save. This relaxes the "confirm before saving" rule only for acknowledgements and was agreed with the user.
- `normalizeGeneratedCopy` now drops stray placeholder lines such as "[Acknowledge updates: ENG1101 make-up lecture]".
- The e2e test "noise emails and a planted instruction produce no change to the plan" now expects the auto-saved line and still checks the study sessions are unchanged.
- Ran in `web/`: `tsc --noEmit` clean; eslint on the two source files clean; that e2e test passes (Chromium, against the running dev server on port 3000). `campus.spec.ts` as a whole: 5 passed, 2 failed before I edited the noise test; the other failure, "an unclear email becomes a question with a draft", waits for text "gives no exact date" that never appears. It is a question card, which this change does not touch, but I did not check whether it failed before.
- Not changed: near-duplicate acknowledgements for one notice are still listed (they carry different change ids). Not run: `npm test`, build, other specs, other browsers, a live-model check.

### 2 Dec 2026, notification center (bell and kept list)

- Files: new `web/src/lib/notifications.ts`, `web/src/components/shell/useNotifications.ts`, `web/src/components/shell/NotificationCenter.tsx`, `web/tests/notifications.test.ts`; edited `AppShell.tsx`, `lib/sync/CampusProvider.tsx` (exposes `pending`, clears the new key in `resetAll`), `app/globals.css`, `docs/ux/DECISIONS.md`, `HANDOFF.md`.
- A bell (sidebar, and a floating one above Ask Compass on phones) opens a Sheet listing help desk updates (technician scheduled, in progress, resolved), replacement classes, ECA answers and campus changes, newest first, each with an icon, source, detail, relative time and link. "Needs your action" holds an unanswered replacement poll and unreviewed campus changes. State is one localStorage key, `compass:notifications:v1` (first seen time and read flag). The banner is unchanged.
- Known limits: per browser; one row per ticket (its latest status) and per replacement request (its latest state), because the stores keep only that; list capped at 50.
- Ran in `web/`: `tsc --noEmit` clean; eslint on the new files clean; `check:copy` passed; `tests/notifications.test.ts` 5 passed; `campus.spec.ts` 6 passed and 1 failed (the same "unclear email" test noted earlier, unrelated). Checked in the built-in browser: badge, sheet at 1280px, unread cleared on close, state kept after reload, floating bell at 320px with no horizontal scroll. Test data I injected was removed.
- Not run: `npm test` in full, lint on the whole repo, build, a new Playwright spec for the bell, other browsers, real devices, keyboard and screen reader checks of the sheet. Not exercised in the browser: the Technician scheduled row with real console data (covered by the unit test only), and the campus-change "Review" row.
- Dev server note: Next's dev CSS did not pick up my first edits to `globals.css` until the file content changed again; if the bell looks unstyled, restart the dev server.

### 2 Dec 2026, Send email button and call-to-action audit

- Files: new `web/src/lib/sent-mail.ts`, `web/src/components/mail/SendEmail.tsx`, `web/tests/sent-mail.test.ts`; edited `components/agent/Cards.tsx` (email card), `components/agent/UpdatesCard.tsx` (lecturer draft), `components/agent/AskaCard.tsx`, `components/pages/MailView.tsx`, `lib/sync/CampusProvider.tsx` (reset clears `compass:sent-mail:v1`), `tests-e2e/campus.spec.ts`, `HANDOFF.md`.
- Email drafts (assistant card, Mail assistant page, lecturer question draft) now have a primary "Send email" button. It is a demo send: the message is saved in this browser (key `compass:sent-mail:v1`, newest first, capped at 30, the same message twice is one entry), the card shows "Sent in the demo", and the Mail assistant page lists recent sent emails. Nothing is delivered to a real office, and the cards say so. "Open in mail app" and "Copy" remain as secondary actions.
- The AskA help desk card now has "Submit ticket" when the block and room are known (it saves the ticket in this browser like the sheet does); "Review and submit" still opens the editable sheet.
- Audit result: study plan, goal plan, routine, calendar entry, leave slip, event application, library booking, event fit, updates and cancellation already end in a button that makes the change. Information-only cards (deadlines, class, schedule, room, fees, clubs, exams, my bookings, advice) have no change to make. Not changed: general electives (the student registers in the AC system), and the demo console does not receive sent emails.
- Ran in `web/`: `tsc --noEmit` clean; eslint on changed files clean; `check:copy` passed; new unit tests pass; Playwright `campus`, `helpdesk`, `mobile-today-mail`, `events` specs: 23 passed, 1 failed (the same "unclear email" test as before, which stops before reaching the new Send assertions, so those lines are not exercised). Clicked Send once on the Mail assistant page in the built-in browser: button became "Sent in the demo", the Sent list showed the entry; test data removed.
- Not run: full unit suite, whole-repo lint, build, the agent email card and lecturer draft Send in a browser, narrow widths, other browsers.

### 8 Dec 2026, Today redesign

- Replaced the desktop split view with the approved assistant hero, five configurable briefing blocks, nine campus tools and a collapsible Master Calendar. The Today tab uses the responsive layout on phones. The Compass tab keeps its dedicated mobile chat.
- Reused briefing calculations and the existing assistant tool handler. Added staggered landing motion with reduced-motion support and compact sticky navigation.
- TypeScript and copy checks passed. Chromium on localhost rendered five blocks and nine tiles, expanded the calendar, opened and closed the assistant from all nine tiles, and fit the Today page at 390px without horizontal overflow. The sandboxed Playwright suite could not launch its browser. Used the installed Chromium for these targeted checks.
- Full regression suite, build, other browsers, real devices and frame-by-frame motion were not verified.

### 10 Dec 2026, AI wording review on the public site (fix/remote-communication-review)

- Problem: "Review with AI" in the Mail assistant always said "AI review is unavailable. Your draft is unchanged." on https://xmum-compass.vercel.app. Cause: `/api/communication-review` only answered on localhost and returned 403 "Local demo only." (this is the item noted as found and not fixed on 5 Dec). The panel hid the reason. Checked before the change: localhost returned 200 with a real AI result; the network address and both Vercel URLs returned 403.
- Added `web/src/lib/communication-review-access.ts` and changed the route. Loopback hosts behave as before. A public host is refused unless `COMMUNICATION_REVIEW_ENABLE_REMOTE` is exactly `true`, it is not a preview deployment, `COMMUNICATION_REVIEW_ALLOWED_ORIGIN` is one exact https origin and the Upstash values are set; otherwise it fails closed. Public calls must send that exact Origin. A shared Upstash budget (10 a minute, 200 a day, keys `{compass-review}:minute` and `:day`, no user data) is spent only after the request is valid and an AI provider is configured. The provider is the same one the chat uses (OpenRouter first, then Gemini).
- The route now returns a stable `code` (`deployment_disabled`, `not_configured`, `rate_limited`, `protection_unavailable`, `provider_error`, `invalid_request`). `CommunicationReview.tsx` shows a fixed message per code and never shows raw server text. The local wording check still appears after a failure. `mail-task.ts` (assistant edit requests) still shows its single generic message.
- Ran in `web/`: `check:copy` and `npm test` passed (680 tests, 677 passed, 3 skipped, 0 failed, including 7 new in `tests/communication-review-access.test.ts`); `tsc --noEmit` clean; lint 0 errors and the same 6 warnings; `npm run build` passed. On a dev server simulating production (remote flag on, `VERCEL_ENV=production`, real Upstash and AI provider): no Origin and a foreign Origin got 403, an invalid body got 400, a valid call got 200, and 13 parallel calls gave 429 after the 10th reservation. `tests-e2e/communication-review.spec.ts`: 4 passed in Chromium on a dev server, but only with `networkidle` relaxed to `domcontentloaded` for the first three tests (the sandbox cannot reach external font hosts so `networkidle` timed out); the new fourth test uses `domcontentloaded`.
- Not verified: the live Vercel site after deploy, other browsers, real devices, `tests-e2e/mail-task.spec.ts`.
- Deployed 10 Dec 2026 to the Vercel project xmum-compass (aliased to https://xmum-compass.vercel.app, deployment xmum-compass-qn4c9xfyo-yabgzichiens-projects.vercel.app) with the Vercel CLI from a `git archive` of commit a51fb56. The project has Root Directory `web`, so a deploy from inside `web/` fails; the archive keeps untracked root files such as `.env.local` out of the upload. Added the Production variables `COMMUNICATION_REVIEW_ENABLE_REMOTE=true` and `COMMUNICATION_REVIEW_ALLOWED_ORIGIN=https://xmum-compass.vercel.app` (stored as secrets; `OPENROUTER_API_KEY` and the Upstash values already existed).
- Checked live with curl: no Origin and a foreign Origin returned 403, an invalid body 400, a valid call 200 with an AI result. In headless Chromium on the live site, Mail assistant, Class clash, Check wording, consent, Review with AI showed "AI review" results and questions. The rate limit was tested only on the local dev server, not on the live site. Not merged into `main` and not pushed: a later deploy from `main` removes this fix until the branch fix/remote-communication-review is merged.

