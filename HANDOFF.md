# HANDOFF: XMUM Compass, campus connectors branch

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

- **Every record in the app is invented.** The demo student is "Alex Tan" (`DEMO-0000`). Lecturers are "(demo)" names. Email addresses end in `@demo.invalid`.
- **No real system is contacted.** There is no scraping, no real login, no password field anywhere. Do not add one.
- The pitch line is: *real architecture, fake data. Swap one adapter per system once XMUM approves.*
- Public facts may be used (room numbers, building names, public contact emails). Who booked what, fees, grades and emails are invented.

---

## 2. Repository layout and branches

**Windows main checkout, 30 Nov 2026:** `C:\Users\ASUS\Documents\GitHub\-prawnandcorns` has the merge from `1c4a744` into `16b814b` in progress. The working files are resolved and verified on the existing dev server at `http://localhost:3000/`. Git denied writes to `.git/index.lock`, so the resolutions are still unstaged. See the first entry in section 15 for the checks and remaining work. The original worktree notes below describe the earlier campus connectors checkout.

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
- e2e specs live in `web/tests-e2e/` (`campus`, `library`, `helpdesk`, `desktop`, `mobile`). To run them against an already running server, make a temporary config with `baseURL: "http://localhost:3457"` and no `webServer`, and delete it afterwards.
- **Latest full run, 30 Nov 2026:** all 121 Playwright tests passed on Chromium, twice, including the two listed next. They did not reproduce this time. That is not a fix: nothing in this work touched them, so treat them as possibly flaky or environment dependent. **Older note on two failures (also failed on David's untouched branch):** `desktop.spec.ts` cross-origin test gets 503 instead of 403 when no `GEMINI_API_KEY` is set (the key check comes before the origin check), and `mobile.spec.ts` "reflow at 200% text size" fails on `/courses` (342px vs 320px). Not caused by this branch.
- `tests/extraction-live.test.ts` is skipped unless `GEMINI_API_KEY` is set. It runs the spec's extraction check against real Gemini. The live extraction suite remains skipped by default. The 30 Nov intelligence branch has separately verified live Gemini gap tool execution and card interaction, see section 15.
- Gemini config is in `web/.env.example` (`GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_FALLBACK_MODEL`, `GEMINI_ENABLE_REMOTE`). Keys stay server-side, never in git.

---

## 4. The product, page by page

Student app (shell: `web/src/components/shell/AppShell.tsx`, providers in `Providers.tsx`):

| Route | What it is |
| --- | --- |
| `/` | Today opens with the full-width Master calendar. Choose Today, Week (default) or Month. Customise adds Upcoming, Class changes, Fees, Degree progress, Clubs & events, Find a room and My plans below it. Desktop cards pack into available space and offer size presets while Customise is open. On mobile they stack at full width. |
| `/hub` | Student hub: tiles for Timetable, Assignments, Campus map (2D and 3D), Courses, Clubs, Finance, **Library rooms**, **Help desk**. Sections open under the tiles (`?section=...`) |
| `/mail` | Mail assistant: drafts emails to the right university office. Shows an AskA pointer for hostel faults |
| `/connections` | Connect or disconnect the four mock systems through a mock consent screen. Shows last read time and failures. On a first visit to `/`, a sheet (`components/onboarding/OnboardingSheet.tsx`) offers to connect all four at once, see 15 |
| `/timetable`, `/assignments`, `/map`, `/courses`, `/clubs`, `/finance` | Redirect into the hub |
| `/library`, `/helpdesk` | Redirect into the hub sections |
| Assistant | Slide-over panel (Ctrl or Cmd + K, or the Ask button). This is the agent |

Presenter console (a separate window, no student navigation, never linked from the student app):

| Route | What it is |
| --- | --- |
| `/demo` | Announcements: the 13 scenario events, search and filter, "Triggered so far", suggested run |
| `/demo/library` | Library desk: the same availability Compass reads, laid out like a booking page, plus buttons to fill or close rooms |
| `/demo/aska` | AskA desk: tickets the student submitted; mark in progress, schedule technician, resolve |
| `/demo/eca` | ECA event applications desk: one card per club event, checks done for you, an answer for each room and item, one Send. See 6.4 |
| `/demo/mail` | Webmail screen: inbox list with search and an Unread filter, reading pane, New message window (custom emails are treated as untrusted). Read state lives in `compass:mail-read:v1` (console-owned, cleared by Reset scenario). Helpers in `web/src/lib/mail/` |
| `/demo/student-portal`, `/demo/student-portal/account-status`, `/demo/student-portal/files`, `/demo/student-portal/documents/[id]` | Mock student portal: Dashboard, Account Status ledger, Download File, a printable document page. Read the fictional ledger |

The console is styled as a pseudo university e-services portal (dark top navigation, presenter controls, breadcrumbs, white cards) at the user's request. It uses **no real logo, crest, name or link** and says "Demo console, fictional data" on every page. The original spec said it must not resemble a real site; a revision note in the spec records the change. Keep both properties: layout feel yes, impersonation no.

---

## 5. The agentic side (the heart of the competition entry)

### 5.1 The idea

Compass pretends to be connected to four university systems. It syncs from them, detects what changed, hands the changes to an AI agent, which reasons about what each change means for the student's week and **proposes fixes to the student's own plan**. **Nothing changes until the student approves.** The agent can never edit a university record, only things the student owns: study sessions, reminders, personal calendar entries, email drafts, library bookings (by the student's own tap) and help desk tickets (reviewed by the student). Safety story: agent proposes, code validates, human approves, one Undo.

### 5.2 Data flow (follow this order when debugging)

1. **Demo world** (`web/src/lib/world/`). The world is NOT a database. It is the base invented data plus an ordered list of triggered scenario event ids. `buildWorld(ids)` always gives the same world for the same ids; unknown ids are ignored. Works on server (Vercel keeps no memory) and in the browser. Events live in `world/events.ts` (13 of them), effects applied by `world/world.ts` (`applyEvent` returns a new world, never edits in place). Browser storage of the id list, plus custom emails: `world/storage.ts` (`triggerEvent`, `resetScenario`, `subscribeScenario`; it also dispatches a same-window event because the `storage` event only fires in OTHER tabs).
2. **Mock APIs** (`web/src/app/api/mock/**`). Moodle (`/api/mock/moodle?wsfunction=...`, copies real Moodle web service shapes), AC (`ac/timetable`, `ac/notices`), Finance (`finance/account`, `finance/instalments`), Mail (`mail/messages`, `mail/messages/[id]`), Library (`library/rooms?date=`). Every request carries the triggered event ids in header `x-compass-events`. Shared behaviour in `world/mock-http.ts`: 250 ms artificial delay (env `COMPASS_MOCK_DELAY_MS`), outage handling, response stamped `fictional demo data`, read only. Response builders are pure functions in `world/payloads.ts`.
3. **Connectors** (`web/src/lib/connectors/`). One per system (`connectors.ts`), each fetches its mock API and translates into the **common Compass format** (`types.ts`: Class, Deadline, Fee, Notice, Event items with stable ids like `ac:class:c5`). Normalisers in `normalize.ts`. Fake token and consent state in `connections.ts` (no password ever). Moodle outage: the server cannot remember it failed once, so the **browser reports the outage it has already seen** in header `x-compass-outage-seen`; a system is down only until seen.
4. **Sync engine** (`web/src/lib/sync/`). `engine.ts` `syncAll` runs connectors in parallel; one failure keeps that system's last data and is reported. `diff.ts` `diffSnapshots` is plain code (not AI): Added, Removed, Changed with exact fields; first sync is a quiet baseline; a system connected later gets its own baseline; changes carry `since` and `now` event lists; `mergePending` folds repeated changes to one item. `describe.ts` makes one plain sentence per change naming the source. `store.ts` persists and sanitises. `CampusProvider.tsx` runs sync on open, on Sync now, on Retry and on console events (no timer). `view.ts` converts items into the older page shapes so pages fall back to built-in data when a system is not connected.
5. **Banner.** `components/shell/UpdatesBanner.tsx`: "N updates from Moodle and AC. Review with Compass?" plus failure lines plus AskA ticket updates. Materialises with blur and scale, hides while the assistant is open.
6. **Agent.** Two interchangeable modes, below.
7. **Approval card** (`components/agent/UpdatesCard.tsx`): ticked rows with reason and source, inline Edit, questions with "Ask lecturer" (draft email) and Ignore, Approve selected, Reject all. `applyUpdates` in `lib/state.tsx` saves, `undoLastApply` restores (also un-acknowledges).

### 5.3 Two agent modes

- **Scripted (offline) mode**: `web/src/lib/agent.ts` `runAgent`, a generator of events (plan, step, tool, text, card). Runs in the browser, needs no network or key. UI label: "Offline demo mode (fictional data)". Intents (detected by `detectIntent`, order matters): sync review, my library bookings (what the student already booked, or cancelling; `parseBookingsQuestion` in `lib/library/mine.ts`, ignores dashboard layout commands), library room booking, hostel fault (AskA), study plan, layout, email, room, ge, next, class, deadlines, fees, clubs, schedule, help. The agent panel falls back to this mode automatically, with a visible note, if Gemini errors.
- **Gemini mode**: server route `web/src/app/api/agent/route.ts` calls `lib/gemini-agent.ts` `runGeminiToolLoop` (Google generateContent function calling). Limits: **7 turns, 14 tool calls** (David's were 4 and 8; a full review is about five sequential steps), 30 s primary and 40 s fallback timeout, body limit 40 KB. Only allowlisted tools run (`ALLOWED_TOOLS` from `TOOL_DECLARATIONS`). Client adapter `lib/gemini-client.ts`. Origin checks in `agent-origin.ts`; remote requests are blocked unless `GEMINI_ENABLE_REMOTE=true`.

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
- `policy.ts` (plain code, tested): six 2-hour slots 09:00-21:00; book up to 3 days ahead counting today; **one slot per person per day**; cancel until 15 minutes after the start; a started slot cannot be booked; uses the demo clock `DEMO_NOW` (Mon 23 Nov 2026 13:20 MYT), so today's bookable slots are 15:00, 17:00, 19:00.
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

### 6.3 Storage keys and who writes them (one writer per key)

| Key | Written by | Cleared by |
| --- | --- | --- |
| `xmum-compass:v1` (settings, study sessions, reminders, calendar entries, library bookings, AskA tickets, club event applications, `preferences` routine blocks and `goals`) | Compass window (`lib/state.tsx`, single `persistedOf` helper so no save path forgets a field) | Compass "Reset demo" |
| `compass:scenario-events:v1`, `compass:custom-mail:v1`, `compass:aska-updates:v1`, `compass:eca-decisions:v1` | Console window | Console "Reset scenario" and Compass "Reset demo" |
| `compass:connections:v1`, `compass:sync:v1`, `compass:acknowledged:v1`, `compass:aska-seen:v1`, `compass:eca-seen:v1`, `compass:onboarding:v1` (`done` or `skipped`, written by the first-run sheet) | Compass window | Compass "Reset demo" |

The console only reads the Compass keys. Console Reset deliberately leaves what the student saved.

---

## 7. Key decisions and deviations from the spec (`docs/superpowers/specs/2026-11-24-campus-connectors-agent-design.md`)

- Room **A1-210** instead of C2-201 for the moved class: the campus map has no block C2 and the spec requires rooms to exist on the map.
- "Extend a deadline clashes with a study session" is implemented as a **stale study session** conflict (planned for the old date).
- David's tool names (`get_demo_*`) kept. Loop limits raised to 7 turns and 14 calls; request body 16 KB to 40 KB.
- Console got a fifth then sixth group ("Inbox and systems", "Library"); events grew 9 to 12; the console now looks like an e-services portal (spec section 10 has a revision note).
- Library and AskA are Compass features with their own small mock API and storage, **not connectors**. They are deliberately not in `SystemId`, to avoid rippling through `CONNECTORS`, sync loops and the Connections page.
- Sync runs on open, Sync now, Retry and console events (no timer). `extract_notice` is a separate Gemini call.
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

- Hub content panel in dark mode has low contrast (pre-existing styling; new sections inherit it).
- Phone tab bar label "Mail assistant" wraps awkwardly at 320px (pre-existing).
- The two pre-existing e2e failures in section 3.
- Merge with `main` will conflict in `web/src/components/map/MapView.tsx`.
- `docs/RELEASE_READINESS_AUDIT_2026-11-23.md` and `docs/COMPETITION_TECHNICAL_STATUS.md` (David's) are not updated for this branch; they still say "rule-based Demo mode" and similar.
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
3. In the console trigger "Extend the Lab 6 report deadline to Friday". Within a second the banner says "2 updates from Moodle and Email".
4. Tap Review: the agent shows its steps (get recent changes, read notice, extract, detect conflicts, propose updates) and a card: move the stale session, add a Thursday reminder, mark two updates as reviewed. Approve, look at Home, press Undo.
5. Show restraint: trigger the noise emails (spam contains a planted "delete all study sessions"; nothing happens) and the unclear "quiz moved to next week" email (a question and a draft, not a guess).
6. Show resilience: take Moodle down; the banner says so, keeps old data, Retry recovers.
7. Library: ask "Book a study room for 2 tomorrow at 3pm", tap Book, show the map pull-out; in the console close that room and show Compass flag the booking.
8. Hostel: say "The air-con in D3-512 is leaking"; Compass prepares an AskA ticket (not an email); submit; in the console schedule a technician; add the visit to the calendar.
9. Club event: in the assistant say "Book 3 classrooms, 30 plastic chairs, 10 banquet tables and 2 megaphones for our Robotics Demo Night on 10 December from 4pm to 10pm, 80 people. The Robotics & AI Society is organising it." Review each step, add an adviser, submit. In the console open Event Applications (the queue holds other clubs' invented applications, one waiting 5 days), open the application, Approve what passes the checks, reject the megaphones with a reason, swap a room, Send one decision. Compass shows the banner, each line's answer and the room swap, and downloads the booking slip. The line for the pitch: one application and one decision message replace a pile of emails, so weeks become days.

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

### 1 Dec 2026, restore and update web/.env.example for OpenRouter and Gemini

- Files: `web/.env.example`, `HANDOFF.md`.
- What and why: restored `web/.env.example` with blank placeholder keys and default model templates for both OpenRouter (`OPENROUTER_API_KEY`, `OPENROUTER_MODEL=google/gemini-2.5-flash`, `OPENROUTER_FALLBACK_MODEL=google/gemini-2.5-flash-lite`) and direct Gemini (`GEMINI_API_KEY`, `GEMINI_MODEL=gemini-2.5-flash`, `GEMINI_FALLBACK_MODEL=gemini-2.5-flash-lite`, `GEMINI_ENABLE_REMOTE=false`).
- Ran in `web/`: `npm run check:copy` passed. Verified `git status --short` and `git diff` contain no secrets or `.env.local`.
- Unverified: none (template and handoff update only; committed and pushed to `main` on user confirmation).

### 1 Dec 2026, OpenRouter provider support across all 5 server AI paths

- Files: `web/src/lib/ai-provider.ts` (new), `web/src/lib/gemini-agent.ts`, `web/src/lib/gemini-tools.ts`, `web/src/lib/agent-tools/gemini-extract.ts`, `web/src/lib/eventfit/picture.ts`, `web/src/lib/voice-transcribe.ts`, `web/src/app/api/agent/route.ts`, `web/src/app/api/briefing/route.ts`, `web/src/app/api/event-picture/route.ts`, `web/src/app/api/transcribe/route.ts`, `web/tests/ai-provider.test.ts` (new), `web/tests/gemini-agent.test.ts`, `web/tests/voice-transcribe.test.ts`, `web/tests/timewatch.test.ts`, `web/tests/gemini-campus.test.ts`, `HANDOFF.md`.
- What and why: added `ai-provider.ts` so `OPENROUTER_API_KEY` (with `OPENROUTER_MODEL`, default `google/gemini-2.5-flash`, and `OPENROUTER_FALLBACK_MODEL`, default `google/gemini-2.5-flash-lite`) automatically routes `/api/agent` (streaming and non-streaming tool calling), `/api/briefing`, `extract_notice`, `/api/event-picture`, and `/api/transcribe` through OpenRouter (`https://openrouter.ai/api/v1/chat/completions`) while keeping full backwards compatibility with `GEMINI_API_KEY`. Mapped UI model selector options (`gemini-2.5-flash` -> `google/gemini-2.5-flash`, `gemini-4-hydrogen` -> `google/gemini-2.5-pro` with fallback to `google/gemini-2.5-flash`) and kept bounded 503/429 retry and fallback behavior.
- Ran in `web/`: `npm run check:copy` passed; `npm test` 418 total, 417 passed, 1 skipped (live Gemini), 0 failed; `npx tsc --noEmit` clean; `npm run lint` 0 errors, 1 pre-existing warning in `src/app/layout.tsx:31`; `npm run build` passed. Live smoke test against temporary production server on port 3495 (cleaned up after): `GET /api/agent` 200 (`provider: "openrouter"`, `model: "google/gemini-2.5-flash"`, `fallbackModel: "google/gemini-2.5-flash-lite"`), `POST /api/agent` (`"What are my classes today?"`, `stream: false`) 200 with `get_demo_timetable` tool call, `POST /api/briefing` 200, and `POST /api/transcribe` (0.2s silent WAV) 200.
- Unverified: real browser microphone `audio/webm` / `audio/mp4` recording transcription end-to-end, live `/api/event-picture` image upload, live streaming SSE in the browser UI, Playwright E2E suite, Safari, Firefox, and physical devices. Existing `port 3491` server (not started by this session) must be restarted to load the new build; `web/.env.local` and pre-existing dirty files were left untouched; no commit, push, merge or deployment.

### 1 Dec 2026, Assistant settings overlay and mobile DailyBriefing tile wrap fix

- Files: `web/src/components/agent/AgentPanel.tsx`, `web/src/components/home/DailyBriefing.tsx`, `web/src/app/globals.css`, `HANDOFF.md`.
- What and why: converted the `Assistant settings` `<details>` body in `AgentPanel.tsx` into an opaque `var(--surface-2)` overlay popover (`z-40` above the `z-0` scroller) that auto-closes when sending or clearing memory so expanding settings never shrinks or bleeds through the chat pane; increased scroller bottom padding (`pb-12`) and centered the floating `Latest` pill (`justify-center`, higher scroll threshold) so it avoids right-aligned card controls. Updated `DailyBriefing.tsx` and `globals.css` to move `ArrowUpRight` to the top-right metric row and give the bottom label full tile width with left alignment on `<= 640px`, keeping `Active classes today` within two lines at `390px`.
- Ran in `web/`: `npm run check:copy` passed; `npm test` 410 total, 409 passed, 1 skipped (live Gemini), 0 failed; `npx tsc --noEmit` clean; `npm run lint` 0 errors, 1 pre-existing warning in `src/app/layout.tsx:31`; `npm run build` passed. Playwright Chromium on port `3456` against production build: `today-clarity.spec.ts` and `mobile-today-mail.spec.ts` passed (`22` passed across the 4-spec rerun before the `z-40` / `var(--surface-2)` overlay polish); `chat-experience.spec.ts` and `p0-intelligence.spec.ts` reran after the final edit with `12` passed, `0` failed. Browser visual checks on `http://localhost:3491` verified clean 2-line wrapping at `390x844` and opaque settings overlay at `1280x800`.
- Unverified: full Playwright suite rerun beyond those specs after this polish, Safari, Firefox, and physical touch devices. Live preview server running on `http://localhost:3491` (`task-281`). No commit, push, merge or deployment.

### 1 Dec 2026, Gemini HTTP 429 retry and lighter-model fallback

- Files: `web/src/lib/gemini-model-selection.ts`, `web/src/lib/gemini-agent.ts`, `web/src/app/api/agent/route.ts`, `web/src/app/api/briefing/route.ts`, `web/tests/gemini-model-selection.test.ts`, `web/tests/gemini-agent.test.ts`, `HANDOFF.md`.
- What and why: added `DEFAULT_LIGHT_FALLBACK_MODEL` (`gemini-2.5-flash-lite`) and updated `fallbackForGeminiModel` so `gemini-2.5-flash` falls back to an explicit lighter model (never escalating to `gemini-4-hydrogen`), even when `GEMINI_FALLBACK_MODEL` defaults to `gemini-2.5-flash` in `web/.env.local`. Added bounded single-retry short backoff on HTTP 429 in `runGeminiToolLoop` (skipping retry when numeric `Retry-After` exceeds 2.5 seconds) plus HTTP 429 model fallback in `runGeminiWithFallback`, `/api/agent`, and `/api/briefing`, while keeping 401/403 authentication and permission failures failing fast without fallback.
- Ran in `web/`: `npm run check:copy` passed; `npm test` 410 total, 409 passed, 1 skipped (live Gemini), 0 failed; `npx tsc --noEmit` clean; `npm run lint` 0 errors, 1 pre-existing warning in `src/app/layout.tsx:31`; `npm run build` passed.
- Unverified: live Google AI Studio HTTP 429 quota recovery and fallback against a real API key, Playwright E2E suite, Safari, Firefox, and physical devices. `web/.env.local` and pre-existing dirty files were left untouched; no commit, push, merge or deployment.

### 1 Dec 2026, Mobbin-informed interface and HCI pass across Assistant, Today, Hub and Onboarding

- Files: `web/src/components/agent/UpdatesCard.tsx`, `web/src/components/agent/Cards.tsx`, `web/src/components/agent/AgentPanel.tsx`, `web/src/components/home/DailyBriefing.tsx`, `web/src/components/home/MasterCalendar.tsx`, `web/src/components/hub/StudentHubView.tsx`, `web/src/components/onboarding/OnboardingSheet.tsx`, `web/src/app/globals.css`, `HANDOFF.md`.
- What and why: applied Mobbin-referenced HCI improvements while keeping Compass tokens and approval rules intact.
  - Assistant and approval cards: added tinted header bands, resolved status icons, conflict row framing, unselected dimming, Select all / Clear toggle, and tactile Edit buttons on `UpdatesCard.tsx` and `StudyPlanCard` (`Cards.tsx`); moved active context chips out of the collapsed settings `<details>` in `AgentPanel.tsx` so context remains visible during multi-turn chats, added a floating Jump-to-Latest pill, a compact model badge in settings summary, and quieter hover/focus `Edit` triggers on user bubbles.
  - Today and Master Calendar: added accent border and departure chip framing on `DailyBriefing.tsx`, clickable arrow affordances on metric tiles, clickable `Next deadline` row, red pill `Now` indicator, pill disclosure for earlier items, and grouped `Previous / Today / Next` navigation cluster on `MasterCalendar.tsx`; fixed a broken `@media (prefers-reduced-motion: reduce)` rule in `globals.css`.
  - Student Hub and Onboarding: added a category filter strip (`All`, `Academics`, `Campus life`, `Services`, defaulting to `All`) above `.hub-grid` and converted `.hub-nav` to a single-row scrollable bar with edge scroll-fade masks, sticky safe-area top offset, and Left/Right/Home/End keyboard navigation; fixed the missing space class typo on checked rows in `OnboardingSheet.tsx` and added a 2-step progress indicator, Select all / Clear all toggle, and semantic result row rings.
- Ran in `web/`: `npm run check:copy` passed; `npm test` 406 total, 405 passed, 1 skipped (live Gemini), 0 failed; `npx tsc --noEmit` clean; `npm run lint` 0 errors, 1 pre-existing warning in `src/app/layout.tsx:31`; `npm run build` passed. Playwright Chromium on port `3456` against production build (`next start`): 60 of 61 passed across `agent-status-motion.spec.ts`, `calendar.spec.ts`, `campus.spec.ts`, `chat-experience.spec.ts`, `design-system.spec.ts`, `mobile-today-mail.spec.ts`, `onboarding.spec.ts`, `today-clarity.spec.ts`, and `voice-dictation.spec.ts` (the 1 failure in `campus.spec.ts` "an unclear email becomes a question with a draft, never a change" hit live Gemini from `.env.local` as noted in section 3/15); reran `campus.spec.ts` with `GEMINI_API_KEY=""` and all 7 passed.
- Unverified: remaining Playwright specs beyond the 9 run above, Safari, Firefox, physical touch devices, and live Gemini quota behavior on the updated assistant cards. Pre-existing unstaged deletion of `web/.env.example` left untouched. No commit, push, merge or deployment.

### 1 Dec 2026, automatic time-of-day sky mode for 3D campus map

- Files: `web/src/components/map/MapView.tsx`, `HANDOFF.md`.
- What and why: added `modeForLocalTime()` in `MapView.tsx` so the 3D map atmosphere automatically follows the user's current local time (`06:00` to `17:29` `day`, `17:30` to `19:29` `sunset`, `19:30` to `05:59` `night`, refreshing every 60s on the client) when no `?mode=` query param or manual toggle override (`mode3d`) is active.
- Ran in `web/`: `npm run check:copy` passed; `npm test` 406 total, 405 passed, 1 skipped (live Gemini), 0 failed; `npx tsc --noEmit` clean; `npm run lint` 0 errors, 1 pre-existing warning in `src/app/layout.tsx:31`; `npm run build` passed.
- Unverified: Playwright E2E rerun across different mocked clock times, Safari, Firefox, and physical touch devices. Preview server restarted on `http://localhost:3491` (`task-863`). No commit, push, merge or deployment.

### 1 Dec 2026, hide Hub header/nav and app chrome in map fullscreen

- Files: `web/src/app/globals.css`, `HANDOFF.md`.
- What and why: updated `html:has([data-map-fullscreen="true"])` rules to hide `.hub-page > header`, `.hub-nav`, `.app-sidebar`, `.compass-bottom-nav`, and `.compass-ask-fab` (`display: none !important`), zero out `.app-shell` `padding-left`, `.app-main` `max-width`/`padding`, `.hub-content-panel` `padding`/`border`/`background`, and set `#hub-content` to `100dvh` so map fullscreen shows zero navigation or header chrome.
- Ran in `web/`: `npm run check:copy` passed; `npm test` 406 total, 405 passed, 1 skipped (live Gemini), 0 failed; `npx tsc --noEmit` clean; `npm run lint` 0 errors, 1 pre-existing warning in `src/app/layout.tsx:31`; `npm run build` passed.
- Unverified: Playwright E2E rerun after this CSS update, Safari, Firefox, and physical touch devices. Preview server restarted on `http://localhost:3491` (`task-836`). No commit, push, merge or deployment.

### 1 Dec 2026, true viewport-wide map fullscreen escaping Hub backdrop-filter and sidebar stacking

- Files: `web/src/components/map/MapView.tsx`, `web/src/app/globals.css`, `HANDOFF.md`.
- What and why: fixed map fullscreen being trapped inside `.hub-content-panel` (`backdrop-filter`) and below `.app-sidebar` (`z-30` vs `.app-main` `z-10`). Added `data-map-fullscreen` on `MapView`, cleared `backdrop-filter`/`transform`/`animation` on ancestor `.hub-content-panel` and `.app-main > *` while active, elevated `.app-main` to `z-index: 70`, hid `.app-sidebar` / bottom nav / FAB while fullscreen, and removed `transform` from `@keyframes page-enter` so `position: fixed` elements always anchor to the viewport.
- Ran in `web/`: `npm run check:copy` passed; `npm test` 406 total, 405 passed, 1 skipped (live Gemini), 0 failed; `npx tsc --noEmit` clean; `npm run lint` 0 errors, 1 pre-existing warning in `src/app/layout.tsx:31`; `npm run build` passed.
- Unverified: Playwright E2E rerun after this CSS/stacking fix, Safari, Firefox, and physical touch devices. Preview server restarted on `http://localhost:3491` (`task-814`). No commit, push, merge or deployment.

### 1 Dec 2026, map fullscreen preview button and drag-vs-click selection guard

- Files: `web/src/components/map/MapView.tsx`, `web/src/components/map/CampusCanvas.tsx`, `web/src/components/map/Campus3D.tsx`, `HANDOFF.md`.
- What and why: added a fullscreen preview toggle button (`Maximize2` / `Minimize2`, `Escape` to exit, body scroll lock while open) beside the right panel toggle in `MapView.tsx` so embedded `/hub?section=map` maps can expand to full viewport. Fixed accidental building selection during map panning/orbiting: `Campus3D.tsx` now ignores clicks with `e.delta > 6`, and `CampusCanvas.tsx` raises the drag hysteresis (`9px` pointer / `12px` touch), skips selection on `pointercancel`, and shows `grabbing` cursor while dragging.
- Ran in `web/`: `npm run check:copy` passed; `npm test` 406 total, 405 passed, 1 skipped (live Gemini), 0 failed; `npx tsc --noEmit` clean; `npm run lint` 0 errors, 1 pre-existing warning in `src/app/layout.tsx:31`; `npm run build` passed. Playwright Chromium on port 3492: `interior.spec.ts` (3 passed).
- Unverified: manual visual/pointer drag test in Safari, Firefox, physical touch devices, and full E2E suite rerun beyond `interior.spec.ts`. Preview server restarted on `http://localhost:3491` (`task-786`). No commit, push, merge or deployment.

### 1 Dec 2026, actionable DailyBriefing stat tiles and remove Install Compass from desktop sidebar

- Files: `web/src/components/home/DailyBriefing.tsx`, `web/src/components/shell/AppShell.tsx`, `web/src/app/globals.css`, `HANDOFF.md`.
- What and why: replaced the static 3-column `divide-x` metrics strip in `DailyBriefing.tsx` with 3 actionable `.today-metric-tile` buttons (`Active classes today` scrolls to `[data-widget="calendar"]` or routes to `/timetable`, `Urgent deadlines` routes to `/assignments`, `Best free slot` opens Compass to plan that free slot). Removed `<PwaInstall />` (`Install Compass`) from the desktop sidebar in `AppShell.tsx` while keeping it on `/more`.
- Ran in `web/`: `npm run check:copy` passed; `npm test` 406 total, 405 passed, 1 skipped (live Gemini), 0 failed; `npx tsc --noEmit` clean; `npm run lint` 0 errors, 1 pre-existing warning in `src/app/layout.tsx:31`; `npm run build` passed. Playwright Chromium on port 3492: `mobile-today-mail.spec.ts` (7 passed) and `today-clarity.spec.ts` (3 passed); `pwa-adaptive.spec.ts` passed 10/13 (including `Install Compass` visible on `/more`), while 3 cases timed out at 45s (`navigator.serviceWorker.ready` and `1024x768`/`1194x834` under `next dev`).
- Unverified: `pwa-adaptive.spec.ts` those 3 timed-out cases under production server, Safari, Firefox, physical mobile/tablet devices, and full E2E suite rerun. Preview server restarted on `http://localhost:3491` (`task-732`). No commit, push, merge or deployment.

### 1 Dec 2026, right-aligned Customise button and site-wide zero-friction UX polish

- Files: `web/src/components/home/HomeView.tsx`, `web/src/app/more/page.tsx`, `web/src/app/globals.css`, `web/tests-e2e/mobile-today-mail.spec.ts`, `web/tests-e2e/calendar.spec.ts`, `web/tests-e2e/mobile-focus.spec.ts`, `HANDOFF.md`.
- What and why: aligned `Customise` flush right in `.home-header` (`justify-content: space-between`, `.today-header-controls { margin-left: auto }`) and replaced the mobile 2-tap `Today settings` (`...`) popover with the same direct 1-tap `Customise` pill across desktop and mobile (`data-active` state, subtle surface border/shadow, icon hover rotate). Added a 1-tap search clear (`X`) button when `ask` has text, a direct `"Customise widgets"` CTA in the empty dashboard state, smooth `page-enter` route transitions and `scroll-behavior: smooth` (gated by `prefers-reduced-motion: no-preference`), `cursor: not-allowed` on disabled buttons, hover lift/shadow on `.home-quick-tasks` chips, and row hover/chevron feedback on `/more`. Updated `mobile-today-mail.spec.ts`, `calendar.spec.ts`, and `mobile-focus.spec.ts` for the 1-tap right-aligned `Customise` button.
- Ran in `web/`: `npm run check:copy` passed; `npm test` 406 total, 405 passed, 1 skipped (live Gemini), 0 failed; `npx tsc --noEmit` clean; `npm run lint` 0 errors, 1 pre-existing warning in `src/app/layout.tsx:31`; `npm run build` passed. Playwright Chromium on port 3492: `mobile-today-mail.spec.ts`, `calendar.spec.ts`, `today-clarity.spec.ts`, `agent-status-motion.spec.ts`, `voice-dictation.spec.ts` — 29 passed, 0 failed.
- Unverified: `mobile-focus.spec.ts` full run under production server (pre-existing `MasterCalendar.tsx` hydration overlay blocks `Explore tools` click under `next dev` with `reducedMotion: "reduce"`), Safari, Firefox, physical mobile/tablet devices, and full E2E suite rerun. Preview server restarted on `http://localhost:3491` (`task-694`). No commit, push, merge or deployment.

### 1 Dec 2026, site-wide HCI feedback animations and remove homepage theme button

- Files: `web/src/app/globals.css`, `web/src/components/home/HomeView.tsx`, `web/tests-e2e/today-clarity.spec.ts`, `web/tests-e2e/mobile-focus.spec.ts`, `HANDOFF.md`.
- What and why: removed `ThemeControl` and `ThemeChoices` from the Today homepage (`HomeView.tsx`) on both desktop and mobile so Appearance lives only in `/more`; added tactile HCI feedback animations across `globals.css` (`.press` / `.press-row` spring-like curve, `.btn` hover lift/glow and active press, sidebar nav hover/icon nudge and active icon pop, sidebar toggle scale, `.hub-tile` hover lift/icon scale, mobile FAB feedback, Quick actions chevron rotation and reveal, `today-settings-panel` pop-in, smooth focus-within rings, and site-wide `<details>` content reveal, all gated for `prefers-reduced-motion`). Updated `today-clarity.spec.ts` and `mobile-focus.spec.ts` to verify Appearance is absent from `/` and tested via `/more`.
- Ran in `web/`: `npm run check:copy` passed; `npm test` 406 total, 405 passed, 1 skipped (live Gemini), 0 failed; `npx tsc --noEmit` clean; `npm run lint` 0 errors, 1 pre-existing warning in `src/app/layout.tsx:31`; `npm run build` passed. Playwright Chromium on port 3492: `agent-status-motion.spec.ts` (4 passed), `voice-dictation.spec.ts` (4 passed), `today-clarity.spec.ts` (3 passed); `mobile-focus.spec.ts` timed out clicking `Explore tools` under `next dev` because a pre-existing `MasterCalendar.tsx` hydration mismatch overlay under `reducedMotion: "reduce"` intercepted pointer events (its homepage `Today settings` and Appearance absence assertions passed before that step).
- Unverified: `mobile-focus.spec.ts` `Explore tools` click under production server without dev overlay, Safari, Firefox, physical mobile/tablet devices, and full E2E suite rerun. Preview server restarted on `http://localhost:3491` (`task-640`). No commit, push, merge or deployment.

### 1 Dec 2026, remove footer text below assistant composer

- Files: `web/src/components/agent/AgentPanel.tsx`, `web/tests-e2e/voice-dictation.spec.ts`, `HANDOFF.md`.
- What and why: removed `#voice-dictation-hint` (`"Demo data only."`) and its `aria-describedby` reference from the assistant composer footer, keeping voice feedback exclusively in the floating pill above the microphone button.
- Ran in `web/`: `npm run check:copy` passed; `npm test` 406 total, 405 passed, 1 skipped, 0 failed; `npx tsc --noEmit` clean; `npm run lint` 0 errors, 1 pre-existing warning in `src/app/layout.tsx`; `npm run build` passed. Playwright Chromium on isolated production server (port 3492): `agent-status-motion.spec.ts` (4 passed) and `voice-dictation.spec.ts` (4 passed, verifying `#voice-dictation-hint` is absent).
- Unverified: Safari, Firefox, physical devices, and full E2E suite rerun beyond those two specs. Preview server restarted on `http://localhost:3491`. No commit, push, merge or deployment.

### 1 Dec 2026, floating pill feedback above microphone button

- Files: `web/src/components/agent/AgentPanel.tsx`, `web/tests-e2e/voice-dictation.spec.ts`, `HANDOFF.md`.
- What and why: moved voice status, transient messages (`"Transcript added"`, `"No speech detected"` with 3.5s auto-dismiss), and errors into a compact floating pill anchored above the microphone button (`"Record audio"` on hover/focus, `"Starting mic..."`, `"Listening..."`, `"Transcribing..."`), keeping `#voice-dictation-hint` below the composer static at `"Demo data only."`.
- Ran in `web/`: `npm run check:copy` passed; `npm test` 406 total, 405 passed, 1 skipped, 0 failed; `npx tsc --noEmit` clean; `npm run lint` 0 errors, 1 pre-existing warning in `src/app/layout.tsx`; `npm run build` passed. Playwright Chromium on isolated production server (port 3492): `agent-status-motion.spec.ts` (4 passed) and `voice-dictation.spec.ts` (4 passed, verifying the floating pill and static `"Demo data only."` footer).
- Unverified: Safari, Firefox, physical devices, and full E2E suite rerun beyond those two specs. Preview server restarted on `http://localhost:3491`. No commit, push, merge or deployment.

### 1 Dec 2026, move recording orb into mic button and trim technical voice copy

- Files: `web/src/components/agent/AgentStatusIndicator.tsx`, `web/src/components/agent/AgentPanel.tsx`, `web/tests-e2e/voice-dictation.spec.ts`, `HANDOFF.md`.
- What and why: moved the voice `ThinkingOrb` (`listening` in danger tint while recording, `composing` while finishing) directly inside the microphone button instead of below the composer, and simplified `#voice-dictation-hint` copy to remove technical Gemini/audio descriptions (`"Demo data only."`, `"Listening... Tap the mic button to stop."`, `"Finishing transcript..."`, `"Transcript added. Check before sending."`).
- Ran in `web/`: `npm run check:copy` passed; `npm test` 406 total, 405 passed, 1 skipped, 0 failed; `npx tsc --noEmit` clean; `npm run lint` 0 errors, 1 pre-existing warning in `src/app/layout.tsx`; `npm run build` passed. Playwright Chromium on isolated production server (port 3492): `agent-status-motion.spec.ts` (4 passed) and `voice-dictation.spec.ts` (4 passed, verifying the orb canvas renders inside the mic button and not below the composer).
- Unverified: Safari, Firefox, physical devices, and full E2E suite rerun beyond those two specs. Preview server restarted on `http://localhost:3491`. No commit, push, merge or deployment.

### 1 Dec 2026, remove browser SpeechRecognition and keep Gemini voice transcription only

- Files: `web/src/lib/voice-dictation.ts`, `web/src/components/agent/AgentPanel.tsx`, `web/tests/voice-dictation.test.ts`, `web/tests-e2e/voice-dictation.spec.ts`, `HANDOFF.md`.
- What and why: removed `SpeechRecognition` / `webkitSpeechRecognition`, `createDictationSession`, `speechRecognitionConstructor`, `speechPreference`, `dictationErrorCode`, and the "Browser speech" toggle. Voice dictation now uses `MediaRecorder` to `/api/transcribe` exclusively when `geminiConfigured === "ready"` and `supportsAudioRecording` is true; otherwise the mic button stays disabled with an explicit message to configure Gemini or type.
- Ran in `web/`: verified zero leftover `SpeechRecognition` / `createDictationSession` / `Browser speech` references; `npm run check:copy` passed; `npm test` 406 total, 405 passed, 1 skipped, 0 failed; `npx tsc --noEmit` clean; `npm run lint` 0 errors, 1 pre-existing warning in `src/app/layout.tsx`; `npm run build` passed. Playwright Chromium on isolated production server (port 3492): `agent-status-motion.spec.ts` (4 passed) and `voice-dictation.spec.ts` (4 passed: Gemini transcription, permission denial, panel dismissal track cleanup, unconfigured Gemini disabled mic).
- Unverified: Safari, Firefox, physical devices, and full E2E suite rerun beyond those two specs. Preview server restarted on `http://localhost:3491`. No commit, push, merge or deployment.

### 1 Dec 2026, default microphone button to Gemini voice transcription

- Files: `web/src/components/agent/AgentPanel.tsx`, `web/tests-e2e/voice-dictation.spec.ts`, `HANDOFF.md`.
- What and why: when Gemini is configured (`geminiConfigured === "ready"`) and `MediaRecorder` is available, `speechMode` now defaults to `"gemini-audio"` (`speechPreference === "auto"`), so clicking the microphone icon starts `MediaRecorder` recording immediately without first hitting a `SpeechRecognition` `network` error or asking for confirmation. When Gemini is unconfigured, it falls back to browser `SpeechRecognition`; when `SpeechRecognition` is also present alongside Gemini, a quiet "Browser speech" toggle remains in the hint row.
- Ran in `web/`: `npm run check:copy` passed; `npm test` 409 total, 408 passed, 1 skipped, 0 failed; `npx tsc --noEmit` clean; `npm run lint` 0 errors, 1 pre-existing warning in `src/app/layout.tsx`; `npm run build` passed. Playwright Chromium on isolated production server (port 3492): `agent-status-motion.spec.ts` (4 passed) and `voice-dictation.spec.ts` (6 passed, including direct mic start of Gemini audio transcription).
- Unverified: Safari, Firefox, physical devices, and full E2E suite rerun beyond those two specs. Preview server restarted on `http://localhost:3491`. No commit, push, merge or deployment.

### 1 Dec 2026, remove browser on-device speech path

- Files: `web/src/lib/voice-dictation.ts`, `web/src/components/agent/AgentPanel.tsx`, `web/tests/voice-dictation.test.ts`, `web/tests-e2e/voice-dictation.spec.ts`, `HANDOFF.md`.
- What and why: removed the rarely available browser `on-device` (`processLocally` / `available` / `install`) speech path and its 2 unit + 2 E2E tests, leaving two clean voice paths: native browser `SpeechRecognition` and the Gemini `MediaRecorder` to `/api/transcribe` fallback when `network` fails and Gemini is configured. Updated `dictationErrorMessage("network")` to mention Gemini voice transcription while keeping `"browser's speech recognition service"` and `"Gemini is unaffected"`.
- Ran in `web/`: verified no leftover `on-device`/`processLocally` references; `npm run check:copy` passed; `npm test` 409 total, 408 passed, 1 skipped, 0 failed; `npx tsc --noEmit` clean; `npm run lint` 0 errors, 1 pre-existing warning in `src/app/layout.tsx`; `npm run build` passed. Playwright Chromium on isolated production server (port 3492): `agent-status-motion.spec.ts` (4 passed) and `voice-dictation.spec.ts` (6 passed, including unconfigured-Gemini `network` typing fallback and mocked `MediaRecorder` + `/api/transcribe` fallback).
- Unverified: Safari, Firefox, physical devices, and full E2E suite rerun beyond those two specs. Preview server restarted on `http://localhost:3491`. No commit, push, merge or deployment.

### 1 Dec 2026, Gemini voice transcription fallback for Chromium browsers

- Files: new `web/src/lib/voice-transcribe.ts`, new `web/src/app/api/transcribe/route.ts`, new `web/tests/voice-transcribe.test.ts`, updated `web/src/lib/voice-dictation.ts`, `web/src/components/agent/AgentPanel.tsx`, `web/tests-e2e/voice-dictation.spec.ts`, `HANDOFF.md`.
- What and why: Chromium browsers without Google Speech API access or local speech packs fail Web Speech with `network`. Kept browser `SpeechRecognition` first; when it fails with `network` and Gemini is configured, the recovery panel now offers "Use Gemini voice transcription", which records up to 25 seconds via `MediaRecorder` (with `ThinkingOrb` `listening` / `composing` feedback), posts the bounded <= 2 MB audio data URL to `/api/transcribe` (same loopback, origin, and size guards as `/api/event-picture`), appends the sanitized transcript to the composer without auto-sending, and stops all microphone tracks on finish or panel dismissal.
- Ran in `web/`: `npm run check:copy` passed; `npm test` 411 total, 410 passed, 1 skipped, 0 failed (4 new in `tests/voice-transcribe.test.ts`); `npx tsc --noEmit` clean; `npm run lint` 0 errors, 1 pre-existing warning in `src/app/layout.tsx`; `npm run build` passed. Playwright Chromium on isolated production server (port 3492): `agent-status-motion.spec.ts` (4 passed) and `voice-dictation.spec.ts` (7 passed, including the mocked `MediaRecorder` + `/api/transcribe` fallback).
- Unverified: live `/api/transcribe` against real Gemini API quota with an actual microphone clip in Chromium, Safari, Firefox, and physical devices. Live preview restarted on `http://localhost:3491`. No commit, push, merge or deployment.

### 1 Dec 2026, ThinkingOrb listening and connecting states

- Files: `web/src/lib/agent-status.ts`, `web/src/components/agent/AgentStatusIndicator.tsx`, `web/src/components/agent/AgentPanel.tsx`, `web/src/components/connections/ConnectionsView.tsx`, `web/src/components/pages/AssignmentsView.tsx`, `HANDOFF.md`.
- What and why: reused the already installed `thinking-orbs` package without adding `voice-glow` (to avoid `getUserMedia` contention with `SpeechRecognition` or fake audio-level animation). `AgentOrb` now supports `"listening"` and `"connecting"` plus an `inverted` theme flag for `.btn-primary` contrast. `AgentPanel.tsx` renders `ThinkingOrb` (`listening` while `starting`/`listening`, `composing` while `stopping`) inside `#voice-dictation-hint`. `ConnectionsView.tsx` and `AssignmentsView.tsx` replace the `Sync now` button `Loader2` spinner with `ThinkingOrb` (`connecting`) while `syncing` is active.
- Ran in `web/`: `npm run check:copy` passed; `npm test` 407 total, 406 passed, 1 skipped, 0 failed; `npx tsc --noEmit` clean; `npm run lint` 0 errors, 1 pre-existing warning in `src/app/layout.tsx`; `npm run build` passed. Playwright Chromium on isolated production server (port 3492): `agent-status-motion.spec.ts` (4 passed), `voice-dictation.spec.ts` (6 passed), `campus.spec.ts` (6 passed, 1 failed at line 104 because `web/.env.local` routed the unmocked test to live Gemini, matching the known note in section 15 below).
- Unverified: Safari, Firefox, physical devices, real microphone visual observation, and `Sync now` orb visual capture during a slow sync. Preview server restarted on `http://localhost:3491` for user review. No commit, push, merge or deployment.

### 1 Dec 2026, ThinkingOrb and BorderBeam agent status experiment

- Files: `web/package.json`, `web/package-lock.json`, `web/src/lib/agent-status.ts`, `web/src/components/agent/AgentStatusIndicator.tsx`, `web/src/components/agent/AgentPanel.tsx`, `web/tests/agent-status.test.ts`, `web/tests-e2e/agent-status-motion.spec.ts`, `HANDOFF.md`.
- What and why: installed `thinking-orbs` (`0.3.2`) and `border-beam` (`1.4.1`) and scoped the first motion experiment strictly to the active agent status and processing area inside `AgentBubble` (leaving navigation, layout, cards, and AI tool logic untouched). Added `deriveAgentActivity` in `agent-status.ts` to map only real emitted agent execution states without inventing fake steps: lookup/initial checking maps to `searching` orb with low-saturation static blue `BorderBeam` (`colorVariant="ocean"`, `staticColors`) on; planning/simulation/drafting tools map to `weaving` orb with `BorderBeam` on; streaming or preparing the text response maps to `composing` orb with `BorderBeam` off; awaiting confirmation on a card, completed, stopped, and error turns keep both orb and beam off. `AgentStatusIndicator.tsx` syncs `BorderBeam` theme with `data-theme` and `prefers-color-scheme`, keeps `ThinkingOrb` decorative (`aria-hidden="true"`) alongside accessible `role="status"` and button labels, and relies on both packages' built-in `prefers-reduced-motion` handling.
- Ran in `web/`: `npm run check:copy` passed; `npm test` 407 total, 406 passed, 1 skipped (live Gemini), 0 failed (7 new cases in `tests/agent-status.test.ts`); `npx tsc --noEmit` clean; `npm run lint` 0 errors, 1 pre-existing warning in `src/app/layout.tsx`; `npm run build` passed. Playwright Chromium on an isolated production server (port 3491, mocked `/api/agent` NDJSON stream): 19 passed in 1.4 minutes (`agent-status-motion.spec.ts`, `intelligence.spec.ts`, `chat-experience.spec.ts`), covering Desktop light (1280 x 800), Mobile light (390 x 844), iPad dark (768 x 1024), and Desktop dark with `prefers-reduced-motion: reduce`, with screenshots visually inspected and zero page errors or horizontal overflow.
- Unverified: Safari, Firefox, physical mobile/tablet devices, screen-reader announcement testing, full E2E suite beyond the three assistant/intelligence specs, and live Gemini streaming against real API quota. Existing unrelated unstaged deletion of `web/.env.example` left untouched on branch `feat/agent-status-motion`. No commit, push, merge or deployment.

### 1 Dec 2026, integrate corrected D6 floors with the team main branch

- Integrated the D6 changes with the main branch's per-floor outlines, inspection camera and symmetric GF hedges. The map retains the four 1F stalls, their two kitchen passages and the six-counter 2F frontage. The standalone local preview and source images live outside the repository.
- Verified the merged tree with the production build, copy checks and unit suite (399 passed, one live Gemini skip). Lint had one existing font warning. See the pull request for browser results.

### 1 Dec 2026, four stalls and two kitchen passages on Level 1

- The supplied 1F view and first-hand correction supersede the previous five-bay arc. From the dining area, the sequence is stall 1, passage, stalls 2 and 3 together, passage, stall 4. Each board spans its own counter. Widths and depths are schematic. Current UI and documentation distinguish the modeled outlets from the tour's tenant-lot figure.
- Updated the shared level data, map summary, geometry and browser tests. Regenerated the sibling GLB and offline HTML with a Level 1 frontage camera. Review images and an offline recording are in D6-model/review-1f.
- Default production build passed. 282 unit tests passed and one live Gemini test skipped. Two focused production Chromium tests passed. Confirmed all four numbered stalls in the plan, visually inspected the exported frontage, and exercised the offline viewer at desktop and mobile widths. Lint had two existing warnings. Physical devices and Safari unverified.

### 1 Dec 2026, corrected D6 stall frontages

- The user's on-site correction supersedes the earlier seven-counter reconstruction. Ground floor stalls 2 and 3 now meet. The two outer passages retain their earlier positions. Level 1 stall bays share edges and use full serving counters. On Level 2, facing the counters, the order is dish return, restroom and kitchen passage, six adjoining stalls, then a recessed Muslim-friendly restaurant with a walk-in doorway. The seven food tenants include that restaurant. The dimensions and setback remain approximate.
- Updated the shared interior layout, floor plan labels, return racks, photo guide, decision record, geometry checks and browser assertions. Regenerated the sibling GLB and offline viewer. Select Level 2 and 看档口布局 for a facing view. Before/after evidence and a Chromium recording are in D6-model/review-frontage.
- Default production build passed; 282 unit tests passed, one live Gemini test skipped. Lint reported two pre-existing warnings. Both production Chromium interior tests passed. Re-imported the four GLB groups and checked the offline viewer at desktop and mobile widths. Safari, physical devices and survey measurements remain unverified.

### 1 Dec 2026, D6 four-direction reference views

- Compared the sixteen supplied exterior, GF, 1F and 2F views. Used the images as visual references. Bearings, dimensions, stall boundaries and fixture counts remain schematic.
- Updated dorms3d, interiors, layout, InteriorScene and FloorPlan2D. The upper terrace has slim supports. GF and 1F have cassette AC units and downlights, and 1F has cove lighting, rear glazing, striped tile, pale tables and orange backed benches on metal supports. The 1F plan now shows seating. The 2F piece limit previously stopped the grid before it reached the opposite side; both sides now receive seats with an aisle between. Added regression checks in interior-layout.test.ts.
- Regenerated the sibling D6-model GLB and offline HTML. The viewer offers an indoor camera on both upper levels. D6-model/review-dec01 contains production map screenshots, eye-level renders and an offline Chromium recording. The four GLB groups loaded again in Chromium.
- npm test: 282 passed, 1 live Gemini test skipped. TypeScript and the default Turbopack production build passed. Lint had two prior warnings, zero errors. Both interior browser tests passed against the production app. Verified the offline viewer at desktop and 390px widths. The webpack dev preview omitted utility styling; use the default Turbopack setup to review the app. Full browser suite, Safari, physical phones and scale measurements were not tested.

### 30 Nov 2026, D6 Level 2 cafeteria from 2F virtual-tour screenshots

- Files: `web/src/lib/data/interiors.ts`, `web/src/components/inside/layout.ts`, `web/src/components/inside/InteriorScene.tsx`, `web/src/components/inside/FloorPlan2D.tsx`, `web/tests/interiors.test.ts`, `web/tests/interior-layout.test.ts`, `web/tests-e2e/interior.spec.ts`, and this file.
- What changed: Kept the 7 existing Level 2 stalls and arranged them as adjacent schematic bays along one straight frontage with seven separate generic menu boards. Added loose rectangular wood-tone tables, individual dark wood chairs, dark table bases, six white round columns with furniture clearances, glazed perimeter runs, and gray striped flooring. Level 2 now has a simple ceiling with cassette AC units, downlights and linear lights. The 2D plan shows the furniture and columns, uses the striped floor treatment and suppresses overlapping stall labels until selection. Ground Floor and Level 1 furniture modes are unchanged. Dimensions and layout remain schematic.
- Verified: `npm test` passed with 282 tests and one live Gemini test skipped; copy check passed. `npx tsc --noEmit` passed. `npm run lint` had zero errors and two existing warnings in `src/app/layout.tsx` and `src/components/home/HomeView.tsx`. Focused `tests-e2e/interior.spec.ts` passed both browser tests, including floor switching and Level 2 plan rendering. Captured review screenshots at `web/test-results/d6-level2-3d.png` and `web/test-results/d6-level2-plan.png`. `npx next build --webpack` completed successfully. The default Turbopack build could not start a child process because the environment denied a local bind; the webpack production build worked.
- Not verified: Safari, physical devices and measured dimensions. Playwright logged an existing Student Hub motion hydration mismatch during browser startup; the focused tests completed without page errors.
- Checkout: The existing `feat/d6-cafeteria` checkout remains uncommitted with prior local work. No commit, PR or deployment.

### 30 Nov 2026, D6 entrance geometry and facility access

- The shared Ground Floor data defines all 21 perimeter columns, including six front columns in three mirrored pairs. The front pairs have zero mirrored coordinate error. Across 13 planter runs and 21 columns, minimum model centre-to-centreline clearance is 1.40 m, leaving at least 0.13 m using the widest curb envelope and column radius. Preserved the side pedestrian breaks and removed planter runs across the external restroom corridor and the 3E footprint.
- Added the lift with metal doors, frame and call button beside 3E. Opened the landing by setting the outdoor café boundary back from the lift. The lift can be selected on its doors in 3D and by its footprint in the 2D plan. The west external corridor has two signed openings on the left and a single uninterrupted brick wall aligned with the dining-side wall on the right. The men and women restroom footprints are equal rectangles, 2.10 m by 2.45 m in the model. The area, finishes and door order are schematic. The rooms depict entrance envelopes only. Level 1 and Level 2 floor layouts are unchanged.
- Reviewed Ground Floor cutaway views from the front and rear, the lift and restroom close-ups, exterior and native plan. Adjusted label spacing and verified zero overlapping 2D labels at 1440 by 920 in Chromium. The regenerated GLB and offline HTML include the same Ground Floor geometry, with new front, lift, restroom and full-floor renders.
- Copy check, TypeScript, production build, 282 unit tests with one live skip and two focused Chromium interior tests passed. Lint reported two existing warnings and zero errors. Verified a direct click on the lift doors in the live 3D map, 2D lift selection and offline Chromium at desktop and phone widths. Full browser suite, Safari and physical devices were not run for this update.
- The independent D6 checkout retains its local changes. The original repository retains two linked worktrees. No commit, PR or deployment.

### 30 Nov 2026, D6 dish-return bay and ATM

- Split the ground-floor seating and dish return at the line between the entrances. The entire central projection behind the D6 brick wall is the dish-return area. Added a selectable ATM in the far-right dining corner as seen from outside, with an unbranded model because the operator is unconfirmed.
- Regenerated the offline viewer, GLB and renders. Verified four GLB groups, Chromium offline viewing at desktop and mobile widths, both focused Chromium interior tests, production build and 282 unit passes with one live skip. Lint had two existing warnings and no errors. The full browser suite and physical devices were not rerun.
- The independent D6 checkout retains the uncommitted changes. The original repository retains two linked worktrees. No PR or deployment.

### 30 Nov 2026, D6 front entrance and columns from photos

- Updated the shared D6 floor and exterior geometry with straight central glazing, right-angle returns, recessed side doors, an exterior brick feature wall, and an open central approach between the Ground Floor and Level 1 facade column groups. The interior includes the security desk and chair, generated noticeboard and D6 plaque, and the dish return inside the central glazing. The signs are also in the exported Exterior group. Model dimensions and concealed placements are schematic.
- Regenerated the standalone HTML, GLB and renders. Added an entrance camera preset. Chromium reloaded all four GLB groups and exercised the preset and offline viewer at desktop and mobile widths. Unit tests had 282 passes and one live skip. The production build, copy check and both focused Chromium interior tests passed. Lint had two existing warnings and zero errors. Full browser suite, Safari and physical devices were not rerun.
- Changes remain uncommitted in the independent D6 checkout. The original repository retains its two linked worktrees. No PR or deployment.

### 30 Nov 2026, D6 Ground Floor on-site corrections

- In `interiors.ts` and `layout.ts`, reversed both ground-floor stair flights in place, opened hinged glass entrances at both ends of the glazing facing the stalls, and replaced the central window-side dining area with a dish-return station. Four separate stall frontages and menu boards now leave three schematic passages toward the kitchen. Door, fixture and passage dimensions are approximate.
- Updated `interior-layout.test.ts`, `interior.spec.ts` and the photo guide. Regenerated the sibling offline HTML, GLB and rendered previews. The exported GLB was reloaded in Chromium and has 4 groups, 71 meshes and 6 embedded textures. Checked offline viewing at desktop and mobile widths. Safari and physical devices were not tested.
- Copy, unit tests (282 passed, 1 live test skipped), production build and both focused Chromium interior tests passed. The full Chromium suite had 104 passes and the existing Resize Fees keyboard failure at `calendar.spec.ts:28`. Lint had zero errors and two existing warnings.
- Local changes remain in the independent `feat/d6-cafeteria` checkout for review. The original repository retains two linked worktrees with local work. No new worktree, commit, PR or deployment.

### 30 Nov 2026, D6 walkthrough model and standalone preview

- Reused the D6 branch's ground-floor cutaway in the independent Competition checkout. The three supplied clips show the brick-and-glass entrance, striped paving, pale joined tables, slatted metal-frame chairs, counter signs, white columns and the red 3E storefront beside outdoor tables. The campus exterior now uses the interior's glazing, brick runs and planter openings. Inside, the ceiling and warm cove are visible from below and the cutaway stays open from above. See `interiors.ts`, `layout.ts`, `InteriorScene.tsx`, `dorms3d.tsx` and `interior-layout.test.ts`.
- The sibling `D6-model` folder contains the offline viewer, a binary glTF with separate Exterior, Ground floor, Level 1 and Level 2 groups, and rendered previews. The textures are generated. Videos and tour media are outside the deliverables. The compass bearings, exact lot boundaries, furniture counts and dimensions are schematic.
- Verified copy, unit suite (282 passed, 1 live test skipped), types, lint (0 errors, 2 warnings on existing files) and the Turbopack production build. Both final production interior browser tests passed. The broader Chromium run on the preceding build had 104 passes and one calendar failure at `calendar.spec.ts:28` (Resize Fees). Checked the final exterior in lightweight Chromium with the FPS probe disabled for capture. Reloaded the GLB, checked its 4 groups, 71 meshes and 6 embedded textures, and opened the HTML offline in Chromium at desktop and phone widths. Safari, physical phones and measured accuracy are unverified.
- Source checkout retained for review on `feat/d6-cafeteria`. Original main and both linked worktrees have their existing local changes. No commit, PR or deployment was made in this session.


### 27 Nov 2026, D6 Ground Floor architectural proportions and textures (feat/d6-cafeteria-map)

- Files: `web/src/lib/data/interiors.ts`, `web/src/components/inside/layout.ts`, `web/src/components/inside/InteriorScene.tsx`, `web/src/components/inside/FloorPlan2D.tsx`, `web/tests/interior-layout.test.ts`, `HANDOFF.md`.
- What and why: Expanded D6 GF indoor dining hall to 32 m x 40.5 m pushing the curved south glazing close to the covered colonnade and moving the 4 deep stalls, Restrooms, Lift and 3E Convenience Store into the north half; marked secondary foyers, sinks and outdoor seating `minor` to eliminate overlapping label clutter; added procedural `CanvasTexture`s for continuous striped floor tiles (`floorStyle: "striped"`), running-bond red brick walls, backlit stall menu signboards (`signboard`), and the red `3E` fascia; split perimeter planters into white concrete curbs and green hedges; and rendered GF joined pale-cream tables (`lightTable`), pale-ivory chairs and white staircases.
- Verified: In isolated worktree `/Users/davidyong/.devspace/worktrees/prawnandcorns-d6-cafeteria`, ran `npm run check:copy`, `npm test` (283 tests: 282 passed, 0 failed, 1 skipped live Gemini), `npx tsc --noEmit`, `npm run lint` (0 errors, 2 pre-existing warnings in `layout.tsx` and `HomeView.tsx`), `npm run build`, and `tests-e2e/interior.spec.ts` against `http://localhost:3466` (2 of 2 passed). Visually verified D6 Ground floor in both 3D and 2D Plan views at 1280 x 800 in the built-in browser pane (`http://localhost:3466/hub?section=map&inside=CANTEEN`).
- Unverified or unfinished: Exact measured dimensions for GF, 1F and 2F remain approximate pending on-site measurements; 1F and 2F interiors were not re-recorded on video; Safari, Firefox and real phone screens were not checked. Both existing dirty checkouts (`main` and `prawnandcorns-b8379cc9`) remain untouched.

### 27 Nov 2026, D6 Ground Floor rebuilt from on-site walkthrough videos (feat/d6-cafeteria-map)

- Files: `web/src/lib/data/interiors.ts`, `web/src/components/inside/layout.ts`, `web/src/components/inside/InteriorScene.tsx`, `web/src/components/inside/FloorPlan2D.tsx`, `web/tests/interiors.test.ts`, `web/tests/interior-layout.test.ts`, `web/tests-e2e/interior.spec.ts`, `docs/3D_INTERIOR_PHOTO_GUIDE.md`, `docs/ux/DECISIONS.md` (UX-ADR-011 amendment), `HANDOFF.md`.
- What and why: Rebuilt D6 Ground Floor (`G`) in `interiors.ts` from the user's on-site walkthrough videos (`IMG_6199.MOV` to `IMG_6201.MOV`, kept outside the repo) to replace the assumed oval-plus-arc layout with the real straight 4-stall counter bank, D-shaped dining hall with joined light-wood table rows and west beverage chillers, red-brick dining side walls with glass doors, curved south glazing, west restrooms, mirrored east/west staircases with stainless-steel wash basins, and the east covered foyer with Lift, confirmed `3E Convenience Store` (red fascia + storefront glazing) and covered outdoor square café seating, surrounded by an open colonnade of white round columns and perimeter green hedge planters. Added typed `wallRuns`, `openPerimeter`, `perimeterColumns`, `dining-rows`, `cafe-outdoor`, and `sink` rendering across `layout.ts`, `InteriorScene.tsx`, and `FloorPlan2D.tsx`.
- Verified: In isolated worktree `/Users/davidyong/.devspace/worktrees/prawnandcorns-d6-cafeteria`, ran `npm run check:copy`, `npm test` (283 tests: 282 passed, 0 failed, 1 skipped live Gemini), `npx tsc --noEmit`, `npm run lint` (0 errors, 2 pre-existing warnings in `layout.tsx` and `HomeView.tsx`), `npm run build`, and `tests-e2e/interior.spec.ts` against `http://localhost:3466` (2 of 2 passed). Visually verified D6 Ground floor in both 3D and 2D Plan views in the built-in browser pane (`http://localhost:3466/hub?section=map&inside=CANTEEN`).
- Unverified or unfinished: Exact measured dimensions for GF, 1F and 2F remain approximate pending on-site measurements; 1F and 2F interiors were not re-recorded on video; Safari, Firefox and real phone screens were not checked. Both existing dirty checkouts (`main` and `prawnandcorns-b8379cc9`) remain untouched.

### 27 Nov 2026, D6 Cafeteria exterior, interior furnishings and tour-link corrections (feat/d6-cafeteria-map)

- Files: `web/src/components/map3d/dorms3d.tsx`, `web/src/lib/data/campus.ts`, `web/src/lib/data/interiors.ts`, `web/src/components/inside/InteriorView.tsx`, `web/src/components/inside/layout.ts`, `web/src/components/inside/InteriorScene.tsx`, `docs/3D_INTERIOR_PHOTO_GUIDE.md`, `docs/ux/DECISIONS.md` (UX-ADR-011), `web/tests/interiors.test.ts`, `web/tests/interior-layout.test.ts`, `web/tests-e2e/interior.spec.ts`, `HANDOFF.md`.
- What and why: Replaced D6's terracotta double-cone roof, spire and red pillars in `buildRound` with a three-storey circular pavilion (low white roofline, tall white perimeter columns, curved 1F glazing, upper-terrace and roof-edge greenery) and lowered `DORM_H.round` from 27 to 16 so map labels and fly-to camera match the roofline. Updated `CANTEEN` in `campus.ts` to 3 floors with a 17-lot summary. In `interiors.ts`, removed the assumed `D6-G-store` GF pin and kept the convenience store in D6's building summary until its floor is confirmed; added per-floor public virtual-tour links (`D6_TOUR_GF`, `D6_TOUR_1F`, `D6_TOUR_2F`) surfaced in `InteriorView.tsx`; kept generic stall labels (`Stall 1..N`) with tighter GF counter arc and a 2F dining ellipse shifted south to show the open strip before the counters. In `layout.ts` and `InteriorScene.tsx`, added `woodChair` (GF and 2F light wood-tone chairs), `bench` (1F orange bench-table rows flanking a central aisle toward the counters), and `column` (1F white round columns among tables). Updated the photo guide from two floors to three floors and recorded UX-ADR-011.
- Verified: In isolated worktree `/Users/davidyong/.devspace/worktrees/prawnandcorns-d6-cafeteria`, ran `npm run check:copy` (passed), `npm test` (283 tests: 282 passed, 0 failed, 1 skipped live Gemini), `npx tsc --noEmit` (clean), `npm run lint` (0 errors, 2 pre-existing warnings in `layout.tsx` and `HomeView.tsx`), and `npm run build` (passed). Installed Playwright Chromium (`v1255`) and ran `tests-e2e/interior.spec.ts` against `npx next start -p 3466 -H 127.0.0.1` (2 of 2 passed). Captured and visually inspected headless Chromium WebGL screenshots of D6 exterior (`Canteen (D6)` on 3D map), 1F and 2F interiors at 1280 x 800.
- Unverified or unfinished: Surveyed measurements (north-facing stall arc, east/west stair positions, aisle widths, floor heights) and the convenience store's floor and bay remain approximate pending an official floor plan or permitted on-site measurement. Safari, Firefox, real mobile devices, 200% text size on the D6 interior viewer, and the full e2e suite outside `interior.spec.ts` were not run. Both existing dirty checkouts (`main` and `prawnandcorns-b8379cc9`) were left untouched.

### 1 Dec 2026, clarify unscheduled study tasks

- Renamed the disclosure to N tasks not scheduled, kept it separate from Edit times, and added a directional chevron and taller keyboard-focusable target. The original task explanations remain available when expanded.
- Copy, targeted ESLint and diff checks passed. Chromium at 1280 and 390 pixels verified Enter and Space, explanation visibility, and save or reject. Screenshots saved to Competition outputs. Safari, physical devices and the full browser suite were not rerun. Preview remains on 3489, changes uncommitted, 4 linked worktrees retained.

### 1 Dec 2026, remove redundant study plan badge

- Removed the default Not saved pill from a proposed study plan. The explicit save action and browser-only explanation remain, and restored plans still show Already saved when applicable.
- Verified in Chromium at 1280 and 390 pixels: the default pill is absent, desktop save and narrow-screen reject passed. Captured both layouts. Safari and physical devices were not checked. Preview remains on port 3489. Changes remain uncommitted with 4 linked worktrees retained.

### 1 Dec 2026, response hierarchy and compact study plan

- Chose a compact response activity line, plain prose, and an inline schedule with opt-in editing over displaying tool details and form controls by default. The activity line uses measured response time and opens the planned steps and actual tool results. Reply icons retain labels, and errors use their existing inline retry. Study sessions are listed before editing and approval, with the same validation and browser-only save. Kept out-of-plan tasks available in a count disclosure and shortened the demo and Gemini plan introductions. Updated stale browser assertions for icon copy feedback and absent context.
- Verified: copy check, diff check, TypeScript, targeted ESLint, 403 unit tests passed (one live skip), and four focused Chromium tests passed, including trace disclosure, copy and regenerate, and compact plan editing, validation, save and reject at 1280 and 390 pixels. Captured screenshots and Playwright videos in the Competition outputs folder. The local Demo preview remains running on port 3489 (listener PID 71652) for review. Safari, physical devices and real Gemini are unverified. The 188-case Chromium regression run reached its 5-minute limit: 99 passed, 7 failed and 82 did not run. One failure was the outdated context assertion, which passed on a dedicated rerun after correction. The other failures covered narrow navigation and calendar layout, campus layout, elective navigation and the student portal. See the Chromium log in the Competition outputs folder. Changes remain uncommitted on feat/compass-intelligence-david, with 4 linked worktrees retained.

### 1 Dec 2026, response trace and actions

- Moved the expandable execution trace above reply text and cards. Copy and regenerate use icon buttons with accessible labels and hover titles.

### 1 Dec 2026, chat hierarchy and plan review

- Separated settings from chat content, moved Latest out of the conversation scroll area, and put plan guidance before a compact save and reject row. Approval rules are unchanged.

### 1 Dec 2026, reduce chat clutter during pitching

- Put engine controls, examples, and context behind Assistant settings. Close examples when a request is sent so replies have the available space. Updated browser test navigation for the new control location.

### 1 Dec 2026, simplify assistant controls for pitching

- Moved the model selector and session memory clearing into Assistant settings. Kept Gemini and offline Demo modes accessible, preserved model selection, clarified that Gemini uses fictional data, and removed the always-visible Hydrogen note. Clear memory still keeps messages visible. Updated the affected browser tests.
- Verified: TypeScript with incremental output disabled, targeted ESLint, copy check, and Impeccable detector passed. The focused Chromium model-selection test passed using a mocked Gemini endpoint. The broader memory/resilience test timed out before its memory action because the isolated Webpack preview rendered without styles; the temporary Turbopack preview could not resolve shared dependencies. Full E2E, visual review, Safari, physical devices and live Gemini remain unverified.
- Existing staged D6 work is preserved. No commit, push, merge or deployment.

### 1 Dec 2026, confirmed leave slips are listed on the Help desk page

- `web/src/components/helpdesk/HelpDeskView.tsx` now has a "My leave slips" section (id, dates, reason type, the student's note, proof file name, number of classes covered, "Saved in this browser"). It reads `leaveSlips` from app state, so nothing new is stored. `tests-e2e/leave.spec.ts` now also opens `/helpdesk` after confirming and checks the slip is there. This answers the "slips are not shown anywhere" gap in the entry below; the section 15 note about that gap is now only partly true (no calendar mark, no dashboard widget yet).
- Ran in `web/`: `npx tsc --noEmit` clean; `npm run check:copy` passed; Playwright Chromium `leave` and `helpdesk` specs, 7 passed. Not rerun: unit tests, lint, build, the full e2e suite (only a list section was added). Not checked at phone width.

### 1 Dec 2026, leave slips: "I cannot attend class, I am sick" opens a leave form instead of drafting an email

- Why: the assistant answered a sick-leave request with an email to the Academic Affairs Office. The university files leave on its own page: a reason, the dates and proof (a doctor's medical certificate if sick, a supporting document for a death in the family or an emergency), then the student sees the classes they will miss and confirms.
- Added `web/src/lib/leave.ts` (pure: request detection, reason and date reading, `classesMissed` from the weekly demo timetable with the cancelled class marked, warnings for exams and deadlines inside the range, `checkLeave`, slip id, sanitiser) and `web/src/components/agent/LeaveCard.tsx` (reason chips, date inputs, reason text, proof attach, live class list, Confirm). Only the proof's name and size are kept, the file stays on the device.
- Wired: offline intent `leave` in `agent.ts` (before recovery and gap; skipped when the student says email), card kind `leave` (whitelisted in `gemini-client.ts`, rendered in `Cards.tsx`), Gemini tool `prepare_leave_slip` plus a system prompt line in `gemini-agent.ts` and `gemini-tools.ts`, and `leaveSlips` saved in `xmum-compass:v1` with `submitLeaveSlip` in `state.tsx` (rechecks every rule, 10 slips max). Nothing is sent to a real office; copy says so.
- Ran in `web/`: `npm run check:copy` passed; `npm test` 371 tests, 370 pass, 1 skipped (live Gemini), 0 fail, including new `tests/leave.test.ts` (9); `npx tsc --noEmit` clean; lint 0 errors, 2 older warnings; `npm run build` passed; Playwright Chromium full suite 122 passed, 1 failed: `campus.spec.ts` "an unclear email becomes a question with a draft" failed once in the full run and passed when rerun alone (looks like timing in that two-window sync test; not investigated further). New `tests-e2e/leave.spec.ts` (2) passes.
- Not done or unverified: live Gemini was not run for `prepare_leave_slip`. Slips are not shown anywhere after confirming (no list page, no calendar mark, the dashboard does not know about them). The class list repeats the weekly demo timetable for any date, so dates outside the semester still list classes. Proof is not read or checked, only its extension and size. Not looked at on a phone width.

### 1 Dec 2026, leave slips rebased onto origin/main

- The leave slip work above was written on a local `main` that was 9 commits behind `origin/main`, so it was reapplied by hand onto `origin/main` (`0bfd13e`) in a separate worktree. Conflicts were in `state.tsx`, `gemini-client.ts` and `gemini-agent.ts` (origin now has `cancelledBookings`, `isSupportedCard`, and a lecturer absence intent). Only the leave changes were committed; other sessions' uncommitted edits in the main checkout were left alone.
- Fix found while rebasing: origin's "lecturer absent" intent would have been taken by the leave rule ("Dr Lim is absent today"), so the leave check now runs after it. New e2e `a lecturer who is absent is not a leave request`.
- Ran in the worktree: `npm run check:copy` and `npm test` 400 tests, 399 pass, 1 skipped, 0 fail; `npx tsc --noEmit` clean; lint 0 errors; `npm run build` compiled. Full Playwright on Chromium: 5 failures (`bottom-nav-fixed` 320px, `calendar-editor-layout` 320x540, `pwa-adaptive` manifest test, and 1024x768 and 1194x834), all 45s timeouts in specs this change does not touch. The same 5 fail on a pristine `origin/main` checkout, so they are not caused by leave slips and are not fixed here. Everything else passed, including the 3 new leave specs.


### 1 Dec 2026, compact Today settings and adaptive mail review

- HomeView uses briefing-first reading order below 768px, followed by the existing inline Ask and compact shortcuts; wider windows retain search-first order. Settings disclosure contains direct System/Light/Dark controls and Customise, closes on outside pointer or Escape, restores focus. When the entire inline Ask is visible above navigation, hide the duplicate FAB and expose the inline launcher; restore the FAB when it scrolls away.
- MailView retains deterministic department routing, editable subject/body, tone, copy and mailto handoff. Compact widths use Describe then Review, with a collapsed searchable directory, recipient preview, concise example chips, explicit review action, preserved edits on back, and demo/recipient warnings. Desktop retains parallel workspace. AskA repair routing and the separate demo inbox are unchanged.
- TypeScript, copy check, lint (0 errors, 1 existing font warning), 390 unit tests (1 skipped), production build and diff checks passed. First focused run 24/24 passed, then after FAB adjustment the final complete Chromium run on a separate localhost production instance with Gemini disabled passed 182/182 (2.9 minutes). Includes settings, responsive order, FAB visibility, Mail review and editing, 200% text reflow, existing campus and approval workflows, PWA and adaptive shell. Inspected 390px Dark menu and mail screenshots; verified final inline form/FAB geometry. LAN preview HTTP 200. Real-device Safari, native installation, live Gemini and external mail delivery not verified. No D6 worktree changes. User approved PR and merge.


### 1 Dec 2026, upstream integration and four-destination CCC navigation

- Fast-forwarded feat/compass-today-focus from 1c4a744 to origin/main 316a3ac, replayed local changes from retained stash 9180a34bc6d632d811b06285a78d7ecad9f8df02, resolved 11 conflicted files. Preserve user-approved sidebar, separate assistant, Today agenda and compact widget controls rather than upstream top navigation and embedded resizable chat. Retain upstream Bookings consolidation with library/events route aliases, adaptive calendar row measurement, widget defaults, Hub workspace changes, map and portal fixes. Updated tests for explicitly superseded UI behavior. No conflicts remain.
- User requested actual CCC material, separate Ask and full More page. Ported four-tab geometry and light/dark glass RGBA, outlines, indicator, label and icon sizes from CCC BottomNav.css. Four links Today/Hub/Mail/More, separate 52px Ask FAB above nav, hidden while assistant open. More route contains connections, theme, PWA install and reset confirmation. Fixed bottom and desktop rail/sidebar retained; no CCC scroll collapse or landscape side repositioning. Added bottom clearance; FAB may overlay intermediate scroll positions. Updated Design System and ADR.
- TypeScript, copy check, unit tests (390 passed, 1 skipped), lint (0 errors, 1 pre-existing font warning), clean production build and diff checks passed. Full Chromium run: 172/175 passed (3.1 minutes); three failures were stale assertions for mobile Customise entry, reset defaults and semester disclosure. Updated assertions, preserving original task checks; two calendar tests and one timewatch test separately passed on same production build. All 175 cases passed across initial run and targeted retests, not a single clean rerun. Four bottom-nav width/scroll/navigation/back tests passed; actual 390px More Light/Dark screenshots inspected and CSS RGBA verified. Offline localhost PWA tests passed. LAN preview http://172.20.10.4:3474/ and /more HTTP 200; Gemini disabled. Actual phone network access, hardware Safari/PWA safe areas and native installation remain unverified. No commit, push, merge to main or deploy. Stash retained.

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

### 1 Dec 2026, LAN preview and mobile accessibility regression repair

- User requested physical phone preview. Restarted production demo bound to the Mac's active private interface (172.20.10.4:3474), rather than loopback. HTTP 200 verified from Mac and /api/agent configured:false. Same-network access depends on routing/firewall; physical phone reachability is not verified. No public tunnel or deployment. HTTP LAN origin is not a secure context for service worker or all device APIs; use HTTPS for installed-PWA acceptance. Previous loopback URL is not served by this instance.
- Reproduced seven remaining mobile/timewatch failures: four ambiguous test launchers, two enlarged-text reflow failures, and missing Moodle submission warning. Briefing heading wraps, free slot unit can break, shared Pill wraps within its container, and Upcoming preserves the original unsubmitted warning. Tests explicitly target the mobile navigation launcher, preserving task and focus assertions.
- TypeScript, copy check, clean production build and diff check passed. Both complete suites mobile.spec.ts and timewatch.spec.ts passed 17/17 (33.0s), including eight routes at 320px and 200% text size, storage failure, save/reject, keyboard focus, event check and submission warning. All seven previously outstanding failures resolved in these focused suites. Full combined suite, upstream integration, real device and cross-browser verification remain outstanding. No commit, push or merge.


### 1 Dec 2026, CCC-style fixed bottom navigation and compact goal approval

- Read CCC Connect origin/main b9b4c8a BottomNav.css, BottomNav.tsx, useNavScrollCollapse.ts and index.css. Compass now uses equivalent 66px capsule, 366px max width, fixed viewport placement with max(4px, safe-area + 2px), moving selected background, 44px touch targets and 96px plus safe-area content clearance. Adapted to five destinations and Compass theme; no scroll collapse or CCC landscape side relocation. Wide sidebar unaffected.
- GoalPlanCard collapses inputs after generation, shows actual planned duration/session count and shortfall, preserves deadline source and assumptions behind named disclosures, exposes default study window and existing edit/review/approval controls. Browser-measured review height at 390px reduced from prior 855.4px to 627.6px for 1-hour Lab 6 demo. No change to planning or save logic. Other response cards inspected but not modified this pass.
- TypeScript, copy check, lint (0 errors, 1 existing font warning), clean production build and diff check passed. 12/12 targeted Chromium E2E passed in 25.9s, including fixed nav at 320,390,768,834px, scroll and viewport-height changes, navigation/assistant, goal input disclosure and actual approval. Inspected 390px Dark Today screenshot with new bottom navigation. Preview HTTP 200 at http://127.0.0.1:3474/. Safari dynamic browser chrome, native installed PWA and actual device safe areas not tested. Full regression, latest upstream 316a3ac integration, and broader AI card redesign outstanding. No commit, push or merge.


### 1 Dec 2026, compact briefing, goal review and static background

- Reduced briefing heading, metric and deadline spacing, moved secondary assistant/study actions into More, kept View today's plan and conflict resolution directly accessible, shortened suggested study summary. At 390x844 default demo, measured briefing height from 628.6px to 578.2px (8.0% reduction). Existing deadline, cancellation, conflict, details, and approval logic retained.
- GoalPlanCard shows compact effort options and time summaries, with each session's time inputs and rationale under Edit time & details. Assumptions, errors, trace and explicit approval stay available. Offline agent missing-input message no longer repeats the card's title/deadline/notes. No Gemini execution change. Replaced continuous background icon motion with static 5% label-color artwork and reduced icon count on narrow screens; Today keeps its plain shell.
- TypeScript, copy, lint (0 errors, 1 existing font warning), 390 unit tests (1 skipped), clean production build and diff check passed. Focused Chromium 14/14 passed (26.5s): P0 intelligence, goal agentic workflow, Today plan and Today clarity. Actual 390px browser measurement and goal review screenshot show no horizontal overflow, but goal review remains about 855px tall and needs another hierarchy pass. Verified Hub background computed animation none and 5% color. Screenshot transfer was partly truncated; not all final images were visually inspected. Preview HTTP 200 at http://127.0.0.1:3474/. Full suite, upstream integration, all other response cards, real hardware and Safari remain outstanding. No commit, push or merge.


### 1 Dec 2026, Compass Design System 1.0 and campus workspace audit

- Added docs/ux/DESIGN_SYSTEM.md and linked it from UX_GUIDELINES. Shared responsive contract, spacing/radius/type/motion tokens, component conventions, PWA safe-area and approval boundaries. Documented ADR-028 follow-up before implementation. Applied shared workspace header and CardTitle, explicit Switch button type, coarse-pointer 44px buttons/tabs, reduced-motion press behavior. Existing palette remains intact.
- Student Hub now uses compact rows below 768px, retains larger grid on tablet/desktop, uses quieter titles, removes duplicate instructions and aggressive entrance/hover effects. Existing navigation and section routes retained.
- Initial exploratory geometry sweep: 12 routes at five widths (60 loads), no whole-document horizontal overflow. New design-system and pwa-adaptive suites: 19/19 Chromium E2E passed (53.9s), including 14 routes across five widths (70 checks), nine service selections and PWA/assistant tests. However actual 390px screenshot exposed an old grid-column rule squeezing text. Fixed explicit row/column positions, added height and text-width assertions, clean rebuilt and reran compact hub test (1/1 passed, 3.3s). Inspected final Dark mobile screenshot: first row reduced from approximately 225px to 85px with proper text layout. Tablet/desktop initial screenshots inspected; final compact correction only applies below 768px.
- Unit tests 390 passed, 1 skipped; TypeScript, copy check, lint (0 errors, 1 existing font warning), clean production builds and diff check passed. Final preview HTTP 200 at http://127.0.0.1:3474/. Full regression, latest main integration, real-device and browser testing, individual task-flow audit of each campus module, and further background/briefing density refinement remain open. This is a foundation and scoped migration, not complete design-system compliance. No commit, push or merge.


### 1 Dec 2026, adaptive PWA foundation

- Inspected CCC Connect origin/main b9b4c8a (v1.16.2): manifest, responsive navigation, navigation preference and installation helpers. Added Compass manifest, app metadata, existing mascot-derived 192/512px icons, separate maskable icon, Apple touch icon and favicon. Replaced temporary SVG icon. Install entry in expanded sidebar and mobile More, native prompt where available and manual installation guidance otherwise.
- Production-only service worker caches public offline page and icon only. Network-first navigation with offline fallback, no API/chat/student/HTML/JS response cache and no forced reload. This is not a full offline app. Aligned Sheet and AgentPanel desktop threshold with shell at 1024px, automatic rail below 1280px, manual expand/collapse retained. Safe-area spacing on navigation and page. No new dependencies.
- TypeScript, copy check, clean production build and diff check passed. 13/13 focused Chromium E2E passed (22.5s): manifest/icon resources, mobile install entry, service worker cache allowlist and offline fallback/reconnect, plus Today navigation and assistant geometry at 320x568, 375x812, 390x844, 430x932, 744x1133, 768x1024, 834x1194, 1024x768, 1194x834, 1280x800, 1440x900 and 1920x1080. Preview HTTP 200 at http://127.0.0.1:3474/. Latest full-site regression, native installation, physical iPhone/iPad/Android, Safari/Firefox, orientation changes mid-conversation, actual software keyboard and per-page visual audit remain unverified. Latest lint invocation encountered a temporary connector failure; not rerun in this pass. Upstream integration remains outstanding. No commit, push or merge.


### 1 Dec 2026, conversation chrome and mobile-first Today

- AgentPanel uses quiet icon controls, Temporary Chat adjacent to layout actions, a full-width composer above its tool row, combined picture/tool menu, and independent microphone/send. Removed redundant empty-state tool launcher and nested input focus outline; mobile composer no longer autofocuses. Conversation history retains search, previews for selected/search rows, pin/rename/archive/delete, but reduces decorative surfaces and removes the temporary-chat footer. No change to model execution, privacy, attachment formats or approval logic.
- HomeView uses a compact mobile greeting, settings disclosure (Appearance and Customise), collapsed quick actions, fewer duplicate icons, and a shorter next-commitment time label. Actual 390px screenshot revealed floating Ask covering Suggested Plan; moved Ask into mobile tab bar and shortened visible Hub/Mail labels while keeping accessible names. Desktop navigation unchanged. This is a scoped Today/chat pass, not a redesign of every campus module or the Goal Plan response card.
- TypeScript, copy check, lint (0 errors, 1 existing font warning), clean production build passed. All 13 focused Chromium tests passed (chat experience, Today clarity, and two new mobile-focus cases) before the final tab-bar adjustment. Rebuilt and reran both mobile-focus cases at 320px and 390px: 2/2 passed. Preview HTTP 200 on port 3474. Inspected initial 390px Dark screenshots (home/chat) before tab-bar adjustment. The briefing remains vertically substantial (about 629px at 390px before final navigation adjustment); further information hierarchy review is needed. Final tab-bar visual screenshot, full regression, upstream integration, real device keyboard, Safari/Firefox and live Gemini remain unverified. No commit, push or merge.


### 1 Dec 2026, compact calendar editor and quiet dashboard editing

- Calendar entry uses opt-in fitContent Sheet sizing rather than a full-height panel. Header and scrollable form adapt to Event/To-do content; save/cancel footer keeps safe-area padding. Missing title error appears next to its field and focuses that input. Segmented tabs explicitly use type=button, and changing kind resets the form scroll. Existing other Sheet modes are unchanged.
- Customise marks widgets with dashed outlines and a single brief entrance animation, with no persistent wiggle. Reorder list has separate card rows, visible drag handles, keyboard Up/Down movement and existing size controls. Calendar stays first, widget preferences persist, reduced motion is respected. No direct drag on the dashboard itself; reorder is in the existing Customise panel. No new dependencies.
- TypeScript and copy check passed; clean production build passed. Initial calendar layout tests found a mobile form switch issue, fixed and rerun successfully at 1440x900, 390x844 and 320x540. Final focused Chromium suite: 7/7 passed (customise keyboard order/persistence, calendar editor layout/validation/cancel, three Today clarity/theme tests). Preview http://127.0.0.1:3474/ returns HTTP 200. Pointer drag, actual mobile keyboard, Safari/Firefox, visual inspection of final edit mode, full regression and integration with upstream 316a3ac remain outstanding. No commit, push or merge.


### 1 Dec 2026, selective Today artwork restoration

- Restored existing artwork in Fees, Degree progress, Clubs and Find a room as decorative background spans only. Gradient mask and right-bottom placement keep the reading area clear. Light opacities 7%, 7%, 12%, 6%; Dark 3.5%, 3.5%, 6%, 3%. Main information cards remain plain. No new images or dependencies.
- TypeScript and copy check passed; clean production build passed, offline preview restarted at http://127.0.0.1:3474/. All 3 Today Clarity Chromium tests passed, including explicit theme switches and computed opacity, hidden semantics and pointer-events checks. Inspected actual desktop Light and Dark screenshots in /tmp/compass-art-light.png and /tmp/compass-art-dark.png. Full suite not rerun for this visual change; earlier seven non-theme regression failures and real device/cross-browser validation remain open.
- Fetch showed origin/main advanced to 316a3ac. Did not integrate upstream into this dirty Today worktree during this scoped refinement. No commit, push or merge.


### 1 Dec 2026, Today V3 theme preview repair and QA record

- V3 work remains local on feat/compass-today-focus, based on 1c4a744. Added ThemeControl, ThemeSync, root theme initialization, CSS theme overrides, quiet widget surfaces, NoticeRows, per-topic briefing details and explicit AI explanation, daily-first calendar with earlier-item disclosure, enlarged week/month typography, compact upcoming and plans widgets. Existing widget preferences remain intact. ADR-028 documents the design choices.
- Initial V3 full Chromium suite: 136 passed, 8 failed, including the theme switch and seven mobile/timewatch tests. Browser inspection confirmed the production CSS still contained the old unconditional dark media rule, even though the root data-theme attribute and storage changed. Stopped only the port 3474 preview, removed the generated .next directory in this worktree, rebuilt, verified the new CSS contains data-theme and theme-control, restarted offline production preview. No source theme change was needed for this immediate repair.
- Independently verified computed body and briefing colors: dark rgb(15,23,36) and rgb(22,33,51); Light both rgb(255,255,255), persistent after reload; Dark restores original colors. All 3 today-clarity Chromium tests passed after the clean build, including System preference changes, cross-page persistence, update disclosure and quiet widgets. Prior V3 run: 390 unit tests passed, 1 skipped, lint 0 errors/1 font warning, TypeScript and build passed. Clean-build full E2E, seven other failures, final responsive screenshots and cross-browser/hardware QA remain outstanding. No push, merge or deployment.


### 30 Nov 2026, Today focus redesign and suggested study block

- Worktree feat/compass-today-focus, based on origin/main 1c4a744, remains local. Existing D6 worktrees are untouched. Reviewed actual Mobbin Tiimo, Amie and Calendly references and CCC Connect DashboardScreen at origin/main 7b382ea. Compact greeting and next-commitment summary, numeric metrics, optional AI explanation, cleaner calendar and shorter empty-state copy; calendar view and widget preferences retained. ADR-026 and ADR-027 document decisions.
- New today-plan.ts computes a single focus block from current classes, exams, plans, bookings, protected routine, study preferences and assignment deadline. Default demo: study 13:20 to 14:20, free time 14:20 to 15:50, transition 15:50 to 16:00. These are computed, not fixed UI examples. No claim of task completion or live travel time. Only the study session is saved after explicit review and confirmation through confirmStudyPlan; rejecting writes nothing. The UI shows saved status on reload, checks changes before approval, and has a reduced-motion-aware segmented bar. Review uses a body portal to avoid mobile navigation overlap.
- Verification: 390 unit tests passed, 1 skipped, TypeScript and production builds passed, lint 0 errors and 2 existing warnings. Eight existing focused P0/exploratory Chromium tests passed. New suggested-plan E2E initially failed due to bottom navigation intercepting the reject button; fixed by portal and retested successfully (1/1). Before final compact/portal adjustment, screenshots and layout checks at 320, 390, 768 and 1440 widths showed no horizontal overflow, including emulated dark mode. Final version built and new mobile E2E passed. Full combined suite, actual Safari/Firefox/mobile hardware, live Gemini, and final visual reinspection are not verified. Offline preview http://127.0.0.1:3474/. No commit, push, merge or deployment.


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
