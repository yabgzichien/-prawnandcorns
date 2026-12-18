# Prompt for AI Agent: Fix Must-Fix Issues in the Competition Proposal

Copy and paste the prompt below to your AI agent (and attach or point it to this folder plus `Proposal.md` and `Proposal for Agentic AI Competition.docx`):

```text
You are helping our team fix the MUST-FIX issues in our competition proposal (`Proposal.md` and `Proposal for Agentic AI Competition.docx`) before the 16 December 2026 submission deadline.

First, read the reference files in `proposal-reference-bundle/` for rules and ground truth:
1. `XMUM_AI_Agent_Innovation_Competition_2026_Handbook.md` (judging rubric and Rule 7: no Personal, Non-Public, or Confidential data)
2. `AGENTS.md` and `UX_GUIDELINES.md` (strict copy rules: NO long dashes like en-dash or em-dash, NO decorative middle dots or bullet glyphs, use "to" in time ranges instead of dashes, never claim real university/Moodle/payment/email access, always label fictional demo data clearly)
3. `HANDOFF.md` (sections 0, 1, 5, 8, and top of section 15), `TECH_ARCHITECTURE.docx`, `RAG_AND_SOURCES.docx`, and `proposal_audit.md`

Scope constraint: ONLY fix the 9 Must-Fix issues listed below (plus copy-rule compliance on the text you touch). Do NOT rewrite the Example Task (Read -> Check -> Propose -> Approve) section or alter sections that are already accurate unless required by the items below. Do NOT invent any metrics, user counts, or quotes.

Before making edits, ask us to confirm Must-Fix #1 (whether student walkthrough feedback actually happened). Once we confirm, apply all 9 fixes below:

---
MUST-FIX LIST

1. Unverified student quotes & walkthrough feedback (`Proposal.md` Testing & Validation, line 142):
   - There is currently no record in the repo of the two quoted student reviews or hands-on walkthroughs.
   - Ask us: Did these student walkthrough sessions actually take place?
     - If YES: ask us for the real date, number of students, and source notes, and add those concrete details.
     - If NO: delete the two fabricated quotes and the unverified walkthrough claim, and instead report only verified testing evidence:
       * Automated unit suite: 687 unit tests (684 passed, 0 failed, 3 skipped requiring live API keys, verified 14 Dec 2026).
       * End-to-end Playwright suite: 79 spec files (last recorded full Chromium run was 121 of 121 passing on 30 Nov 2026 per `HANDOFF.md`).
       * Live model testing: ~70 live OpenRouter (`google/gemini-3.1-flash-lite`) calls covering use cases, prompt injection, multilingual prompts, impossible dates, and input validation (9 Dec 2026), plus iterative fixes made from edge cases.

2. Wording that implies real university access or real external actions (violates `AGENTS.md` and blurs Handbook Rule 7):
   - Fix line 17 ("connects to XMUM platforms... pulling information from these sites"): clarify that the competition prototype connects to simulated/mock campus portals using strictly fictional data, with swappable connector adapters ready for future institutional integration.
   - Fix line 25 ("auto-updates the timetable based on Moodle announcements"): class updates come from Academic Centre notices and university email (not Moodle), and personal-plan updates are never applied automatically; Compass proposes changes for the student to approve.
   - Fix line 29 ("fee repayment", "email writing"): Compass does NOT pay fees (`find_finance_documents` only locates demo tuition/hostel invoices and receipts) and does NOT send emails automatically (it drafts emails to the right office for the student to review).
   - Fix lines 110 to 112 ("lodge hostel maintenance faults directly to an AskA help desk ticket", "Submit medical leave slips"): state clearly that these are simulated mock forms/workflows in the browser prototype and do not transmit data to real XMUM offices (`lib/leave.ts` prepares drafts and conflict warnings without real submission).
   - Also label "Alex Tan" in the image2 caption (line 45) explicitly as fictional demo data (e.g., "Alex Tan, the fictional demo student").

3. Contradiction on RAG (lines 31, 122, 128):
   - Lines 31 and 128 state Compass uses RAG with a vector database, while line 122 lists "corpus-backed campus policy Q&A" as a future extension pending XMUM approval.
   - Fix line 122: Hybrid RAG over public XMUM web pages (BM25 + `pgvector` + Reciprocal Rank Fusion via `search_campus_info` and `/api/knowledge`) is ALREADY built and active. Describe only an *official, institutionally verified internal policy corpus* and live university system APIs as future extensions pending XMUM approval.

4. Factual mismatches against the codebase (verify in `web/` if available, and correct):
   - Rate limits (line 80): Communication review endpoint is 10 requests/min and 200/day (`web/src/lib/communication-review-access.ts`), whereas Gemini Live voice (`/api/live-token`) is 8 requests/min and 120/day (`web/src/lib/live-access.ts`). Do not claim 10/min and 200/day for both.
   - Scenario count (line 124): Presenter Console (`/demo`) has 15 scenario events (`web/src/lib/world/events.ts`), not 13.
   - 2D vs 3D map (line 72): The interactive 2D map is rendered in React/SVG (`CampusCanvas.tsx`), while Three.js (via React Three Fiber) renders the 3D campus map and 3D building interiors.
   - API routes (line 74): Add `/api/knowledge` (hybrid RAG search) and `/api/event-picture` (poster reading), and clarify that the 48 KB body limit / 1,200-char prompt cap apply specifically to `/api/agent` (other routes enforce their own limits).
   - Consistent naming: Use "Presenter Console (`/demo`)" instead of "Backend Controls" (line 88), and pick one consistent name for the Academic Centre (`AC`) system instead of mixing "Academic Affairs online system", "Academic Centre", and "Academic Office".

5. Architecture diagram (`image7` / `tech_architecture_stack.png`):
   - The current diagram incorrectly draws an arrow directly from Frontend to AI APIs, with no arrow from Backend to AI APIs.
   - In the actual codebase, `/api/agent`, `/api/briefing`, `/api/transcribe`, `/api/communication-review`, `/api/event-picture`, and RAG embeddings all call OpenRouter / Google Gemini from the **Backend** (Next.js API routes on Vercel) so API keys never reach the browser. Only Gemini Live connects from the Frontend to the Gemini Live API using a short-lived ephemeral token minted by `/api/live-token`.
   - Update `docs/figures/tech_architecture_stack.png` (and replace `image7` in both `Proposal.md` and the `.docx`) so arrows show: Frontend -> Backend -> AI APIs, Backend -> Database & Vector Search, plus a separate/dashed Frontend -> Gemini Live arrow labelled "ephemeral token".

6. Problem Definition is too broad and vague (line 5, 8% rubric weight):
   - Rewrite Problem Definition so it is specific, bounded, and directly matches what XMUM Compass solves: a student's academic life is fragmented across at least four separate systems (Moodle, Academic Centre, Finance portal, and university email), where schedule/deadline updates arrive asynchronously and nothing checks them against personal plans, forcing manual cross-checking; meanwhile, administrative requests are scattered across dozens of campus offices/emails, causing misdirected enquiries.
   - Remove "learning Microsoft skills" (the app does not address this) and avoid repeating the "transition from high school" point twice.

7. Broader Potential Impact needs a grounded rewrite (line 162):
   - Remove the casual remark about students being "less likely to break down... But on a more serious note".
   - Remove "parents can more easily keep track of how their child is doing and when they are free" (not a built feature, and conflicts with student privacy).
   - Remove implausible leaps like improving QS University Rankings or attracting international applicants via event info.
   - Replace with plausible, concrete wider benefits: reduced misdirected/incomplete emails for Finance, Academic Centre, ECA, and O&M; streamlined single-application club event approvals for ECA/student committees; lower friction for campus participation and timely fee awareness; and a reusable human-in-the-loop architecture ("AI proposes, deterministic code validates, human approves") adaptable to other universities.

8. Unfinished draft fragment (line 35):
   - Remove or integrate the stray indented line: "LLM being the brain ..." (line 35). Also remove the stray tab indent on line 132.

9. Outdated Accuracy screenshot (`image8`, line 130) & copy-rule cleanup:
   - `image8` currently shows the removed `"0 steps"` toggle and `"Show less"` button, plus an ALL-CAPS prompt, which undermines the claim that the agent ran RAG search before admitting no coverage. Recapture `image8` on the current app build (showing `"Used 1 tool"` -> `search_campus_info` with no coverage and a clean sentence-case prompt) and update `Proposal.md` + the `.docx`.
   - Remove all long dashes (en-dashes and em-dashes) and replace time-range dashes (e.g. change `18:00-21:00` / en-dash to `18:00 to 21:00`) across `Proposal.md` and `Proposal for Agentic AI Competition.docx` (lines 33, 35, 124, 134, 136, 140, 152).

Output & Sync Rules:
- Keep `Proposal.md`, `Proposal for Agentic AI Competition.docx`, and `Proposal for Agentic AI Competition.pdf` completely in sync.
- Verify that the `.docx` embeds the updated `image7` and `image8` cleanly, and check that the exported `.pdf` renders arrows/formatting properly.
- If working inside the git repo, run `cd web && npm run check:copy` and log the changes at the top of Section 15 of `HANDOFF.md` before finishing.
```
