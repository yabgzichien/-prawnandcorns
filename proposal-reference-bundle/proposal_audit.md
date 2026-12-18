# Proposal audit: XMUM Compass

Audited files: [Proposal.md](file:///Users/yang/Project/XMUMAI_Comp/prawnsandcorns/Proposal.md), checked against `Proposal for Agentic AI Competition.docx` (same text, word for word), the [handbook](file:///Users/yang/Project/XMUMAI_Comp/prawnsandcorns/XMUM_AI_Agent_Innovation_Competition_2026_Handbook.md), [HANDOFF.md](file:///Users/yang/Project/XMUMAI_Comp/prawnsandcorns/HANDOFF.md) and the code in `web/`. Each technical claim was checked against the source code, and I ran `npm test` today (14 Dec).

> [!IMPORTANT]
> The submission deadline is **16 December 2026**, and the handbook says "No amendments, modifications or resubmissions" are allowed after you submit. Fix the items in section 1 before you upload.

---

## 1. Must fix before submitting (ranked)

| # | Issue | Where | Why it matters |
|---|---|---|---|
| 1 | **The two student quotes and the claim of "hands-on walkthrough feedback" are not backed by any record.** HANDOFF.md and `docs/` contain a test *guide* (`docs/COMPASS_INTELLIGENCE_TEST_GUIDE.md`), but no sessions, testers, dates or notes. | [L142](file:///Users/yang/Project/XMUMAI_Comp/prawnsandcorns/Proposal.md#L142) | If the sessions did not happen, this is fabricated evidence, and it falls apart as soon as a judge asks "how many students, when?" in Q&A (Response to Judges 5%). If they did happen, add how many students, the date and how you collected feedback, and keep a note of it. If they did not, delete the quotes and describe only the real testing. |
| 2 | **Wording that implies real university access or real actions.** "connects to XMUM platforms, such as Moodle... pulling information from these sites" ([L17](file:///Users/yang/Project/XMUMAI_Comp/prawnsandcorns/Proposal.md#L17)); "auto-updates the timetable" ([L25](file:///Users/yang/Project/XMUMAI_Comp/prawnsandcorns/Proposal.md#L25)); "automating ... fee repayment" ([L29](file:///Users/yang/Project/XMUMAI_Comp/prawnsandcorns/Proposal.md#L29)); "lodge hostel maintenance faults directly to an AskA help desk ticket" and "Submit medical leave slips" ([L110-L112](file:///Users/yang/Project/XMUMAI_Comp/prawnsandcorns/Proposal.md#L110-L112)). | Several | This breaks AGENTS.md ("Never claim real Moodle, academic system, payment or email access") and blurs handbook rule 7 (PNC data). Also untrue: the app does not pay fees (`find_finance_documents` only finds invoices and receipts), `lib/leave.ts` "never submits anything", and AskA tickets are mock forms. "Auto-updates" also contradicts your own Read, Check, Propose, Approve story. |
| 3 | **The proposal contradicts itself about RAG.** Lines 31 and 128 say Compass uses RAG with a vector database. Line 122 says "corpus-backed campus policy Q&A ... [is] documented as ready-to-swap extensions pending XMUM approval." | [L31](file:///Users/yang/Project/XMUMAI_Comp/prawnsandcorns/Proposal.md#L31), [L122](file:///Users/yang/Project/XMUMAI_Comp/prawnsandcorns/Proposal.md#L122), [L128](file:///Users/yang/Project/XMUMAI_Comp/prawnsandcorns/Proposal.md#L128) | Hybrid RAG over public pages is built and wired in (`search_campus_info` in `gemini-agent.ts`, BM25 + pgvector + RRF, `/api/knowledge`). Say exactly that, and describe only an *official, XMUM-verified policy corpus* as the pilot extension. |
| 4 | **Facts that do not match the code** | See section 3 | Judges can open the prototype, so a wrong number is easy to catch. |
| 5 | **The architecture diagram (image7) has the data flow wrong.** It shows Frontend going straight to AI APIs, and no link from Backend to AI APIs. In the code, `/api/agent`, `/api/briefing`, `/api/transcribe`, `/api/communication-review`, `/api/event-picture` and the RAG embedding call all reach OpenRouter or Gemini **from the server**. Only Gemini Live connects from the browser, using a short-lived token issued by `/api/live-token`. | image7, [L64](file:///Users/yang/Project/XMUMAI_Comp/prawnsandcorns/Proposal.md#L64) | It also contradicts your own table ("secure cloud gateway ... without exposing API keys"). The rubric asks that "the team can explain how the components work together". Redraw it as Frontend to Backend to AI APIs, plus a dashed Frontend to Gemini Live link labelled "ephemeral token". |
| 6 | **Problem Definition is broad and vague** (8%, the largest Problem sub-criterion). It lists classes, Moodle, AA, AskA, e-payment, "learning Microsoft skills", meeting people, the campus. The rubric wants it "sufficiently bounded and not overly broad or vague". | [L5](file:///Users/yang/Project/XMUMAI_Comp/prawnsandcorns/Proposal.md#L5) | See the suggested rewrite in section 2. |
| 7 | **Broader Impact has problems with tone, privacy and plausibility.** "students are less likely to break down... But on a more serious note" makes light of mental health. "parents can more easily keep track of how their child is doing and when they are free" describes monitoring adult students, which is not a feature and clashes with your privacy story. Better research output and QS rankings is a long stretch. | [L162](file:///Users/yang/Project/XMUMAI_Comp/prawnsandcorns/Proposal.md#L162) | The rubric asks for **plausible** wider benefits. Rewrite (section 2). |
| 8 | **An unfinished sentence was left in the text**: "LLM being the brain – understanding the semantics of the instructions, figuring out what needs to be done". | [L35](file:///Users/yang/Project/XMUMAI_Comp/prawnsandcorns/Proposal.md#L35) | It reads as a draft note. Delete it or finish it. |
| 9 | **The Accuracy screenshot (image8) is out of date and weakens your claim.** It shows the old "0 steps" toggle and "Show less" button, both removed on 10 Dec (HANDOFF section 15). The prompt is in all capitals. "0 steps" suggests no search ran, yet the reply says it searched the public pages. | [L130](file:///Users/yang/Project/XMUMAI_Comp/prawnsandcorns/Proposal.md#L130) | Recapture it on the current build so it shows "Used 1 tool" with the campus search and its "no coverage" result. |

---

## 2. Section by section against the rubric

Ratings are my judgement of how well each section meets the handbook indicator. They are not predicted marks.

| Rubric sub-criterion (weight) | Rating | Main gap |
|---|---|---|
| Problem Definition (8%) | Weak | Too broad, and does not state the specific problem |
| Target User and Needs (6%) | Weak | Gives no pain points, behaviours or usage context, and no evidence |
| Problem Significance (6%) | Weak | Gives no consequences or urgency, and describes the product instead of the problem |
| Originality and Novelty (10%) | Fair | The comparison is thin and partly wrong ("auto-updates") |
| Innovative AI Agent Use (10%) | Good | Has the fragment line, the "fee repayment" error, and misses its strongest evidence |
| Task Execution and Autonomy (8%) | Strong | Small screenshot wording issue |
| Technical Architecture (5%) | Good | Diagram arrows, rate limits, route list, 2D map |
| Accuracy and Reliability (5%) | Good | Absolute claims and an outdated screenshot |
| Prototype Completeness (4%) | Good | Scenario count and the RAG contradiction |
| Testing and Validation (3%) | Risky | Unverified quotes, and no numbers |
| Implementation Feasibility (6%) | Fair | Overclaims ("Ready, established"), and names Neon, which the project does not use |
| Practical Usefulness (6%) | Good | No measured benefit |
| Scalability and Sustainability (4%) | Fair | "Little to no maintenance", "XMUM mainframe", no cost figures |
| Broader Impact (4%) | Weak | See item 7 |

### Problem Definition, Target User, Significance (20% together)

The product's real core problem is sharp, but the text never states it. Suggested framing, built only from what the prototype actually solves:

> A student's week is spread across at least four separate systems (Moodle, the Academic Centre, the Finance portal and university email). Changes such as a deadline extension, a cancelled lecture, a make-up class or a room change arrive through different channels at different times, and nothing checks them against the student's own plans. Students must notice each change, work out what it affects and fix their calendar by hand. Admin requests have the same problem: the handbook alone lists over 30 separate office email addresses, so students often do not know where a request should go.

- **Target users:** split this into first-year students (finding their way around, unfamiliar systems, which office to contact) and continuing students (overlapping deadlines, club commitments, replacement classes). Add the usage context, for example a quick phone check between classes or planning on Sunday night. If the team has *real* evidence, such as a short survey or conversations with classmates, give the actual numbers. Do not estimate them.
- **Significance:** the current text ("We believe that XMUM Compass deserves attention...") argues for the product rather than the problem. State the consequences instead: missed or late submissions, going to the wrong room after a change, late fee payments, emails sent to the wrong office, and time lost checking calendars against each other.
- Minor points: [L5](file:///Users/yang/Project/XMUMAI_Comp/prawnsandcorns/Proposal.md#L5) makes the transition point twice ("startling one" and then "fish out of water"). "Learning Microsoft skills" is not something the prototype addresses, so drop it.

### Originality and Novelty

- "In contrast with XMUM Xplorer..." ([L25](file:///Users/yang/Project/XMUMAI_Comp/prawnsandcorns/Proposal.md#L25)): nothing in the repo describes Xplorer. Make sure the description is accurate and fair, because a judge may know the app or its authors.
- "auto-updates the timetable based on Moodle announcements" is wrong on two counts. Class changes come from Academic Centre notices and email (`cancel-lecture-makeup` and `move-class-tue` use system `ac`), not Moodle. And personal-plan changes are proposed and approved, not automatic.
- Strengthen it with a small comparison table: Notion or Google Calendar (manual entry, cannot see changes), Moodle's own calendar (one system only, cannot see personal plans), XMUM Xplorer (as accurately described), Compass (watches four sources, reconciles changes with personal plans, checks them in code, and lets the student approve). The rubric says the section "does not rely solely on claims of being innovative".
- "The 3D campus map is also a new feature" only says it is new. Say what it lets students do: find a room, see walking times between classes, and view building interiors.

### Innovative Application of AI Agent Capabilities

- Your strongest evidence is not in the text. The Check screenshot (`step2_check.png`) shows **"Propose updates: 1 proposed change, 3 refused by checks; not saved"**. That shows the code rejecting changes the model proposed, which is exactly the hybrid point this section argues. Mention it here or in Accuracy.
- Give concrete numbers: 34 tools on an allowlist (`TOOL_EFFECTS` in `agent-harness/tool-registry.ts`), and only six change types the agent can propose (move or remove a study session, add a reminder, add a personal calendar event, acknowledge, ask a question).
- Change "fee repayment" to "finding invoices and receipts", and "email writing" to "drafting emails to the right office".
- "ensuring that our agent provides accurate, factual information" is too absolute. Say instead that it answers only from the passages it finds, cites them, and says when it cannot find an answer.

### Agent Task Execution and Autonomy (strongest section)

- The table matches the four screenshots: 3 updates, one high-confidence fact, "No action needed", 1 clash, Approve selected (1), and Undo.
- The image2 caption (13:30 to 14:30 on Monday 23 Nov) is consistent with the data: the Monday 14:00 tutorial is cancelled in `academics.ts`, and ENG1101 starts at 16:00.
- Small app wording issue visible in `step3_propose.png`: the row says **Remove** study session, but its reason reads "Moving your study session to better align with the new Lab 6 deadline." A careful judge may spot the mismatch. Either fix the reason text in the app and recapture, or pick a screenshot where they match.
- The caption at [L45](file:///Users/yang/Project/XMUMAI_Comp/prawnsandcorns/Proposal.md#L45) names "Alex" without saying he is fictional. AGENTS.md requires fictional data to be clearly labelled. Use "Alex Tan, the fictional demo student".

### Technical Architecture

The versions, models and most of the limits are correct (section 4). The fixes are listed in section 3. Also make the system names consistent: the text uses "Academic Affairs online system", "Academic Affairs", "Academic Centre", "Academic Office" and "AC System" for what looks like one system. Pick one name and use it everywhere.

### Accuracy and Reliability

- "the agent's output stays accurate, reliable and repeatable" ([L128](file:///Users/yang/Project/XMUMAI_Comp/prawnsandcorns/Proposal.md#L128)) and "it does not hallucinate" ([L132](file:///Users/yang/Project/XMUMAI_Comp/prawnsandcorns/Proposal.md#L132)) are absolute claims an LLM cannot guarantee, and a judge can test them live. Use "is designed to" and explain the mechanism, which you already do well at L134 to L136.
- "vague user inputs ... are blocked as clearly labelled, editable assumptions" ([L136](file:///Users/yang/Project/XMUMAI_Comp/prawnsandcorns/Proposal.md#L136)): "blocked" is the wrong verb. Write "are turned into clearly labelled, editable assumptions (a Wednesday evening meeting is held at 18:00 to 21:00 until the student confirms the time)".
- L132 starts with a stray tab, which shows as an odd indent.

### Testing and Validation

Replace "hundreds of unit and end-to-end browser checks" with dated, checked numbers:

- **Unit tests: 687 tests, 684 passed, 0 failed, 3 skipped** (I ran `npm test` on 14 Dec 2026; the 3 skipped need live API keys).
- **Browser tests:** 79 Playwright spec files. The last recorded **full** run is 121 of 121 passing on Chromium on 30 Nov 2026 (HANDOFF section 8). Later full runs could not finish in the sandbox, so do not describe the current suite as fully passing unless someone runs it again.
- **Live model testing:** about 70 live OpenRouter calls covering use cases and edge cases (prompt injection, Malay and Chinese prompts, impossible dates, oversized requests), recorded on 9 Dec, plus the fixes that came out of them. This is real evidence of iteration.

### Implementation Feasibility

- "Ready, established, and operational as an end-to-end system, it is well positioned..." ([L146](file:///Users/yang/Project/XMUMAI_Comp/prawnsandcorns/Proposal.md#L146)) overclaims, and the grammar is off (dangling opener). Suggested: "The prototype runs end to end on fictional data, so a pilot mainly needs institutional access rather than a rebuild."
- "(such as Vercel and Supabase/Neon)": Neon is not used anywhere in the project. Remove it.
- Good points to keep: one adapter to swap per system, no per-student data on the server, and checks done in code to keep API costs down.

### Scalability and Sustainability

- "little to no maintenance is required" is not credible for a system linked to Moodle, the AC and Finance. Name the real maintenance work: keeping connectors working when the source systems change, refreshing the knowledge base (already a scheduled GitHub Actions job), watching API quotas, and reviewing prompts and models.
- "the XMUM mainframe" is the wrong term. Say "the IT Office's infrastructure".
- "Gemini previously offered university students 1 year of a free Gemini Pro Subscription ... since Compass utilises a Gemini model as its AI API": the company is Google, the plan was branded Google AI Pro, and check it was offered in Malaysia before you rely on it. Also, your main route is OpenRouter, so write "Gemini models, through OpenRouter or the Gemini API".
- There are no cost figures. Your OpenRouter dashboard already has real usage. A measured cost per request or per student per month (actual data, not estimates) would make this section much stronger, and you need the same records for the RM150 reimbursement anyway.
- The pilot plan (AI Club, IEMSS, SAIR Student Council, then Orientation) is good and specific. Keep it.

### Practical Usefulness and Value

This is good. The one gap is that "plausible direct benefits such as time savings" has no number. If you time one real task (for example, handling the Lab 6 change by hand compared with in Compass) and report it honestly as one internal measurement, that is enough. Do not invent a number.

### Broader Potential Impact (rewrite suggestion)

Keep the plausible stakeholder benefits and drop the rest:

- Offices (Finance, Academic Affairs, ECA, O&M): fewer misdirected emails, and better-formed requests (complete AskA tickets, complete club event applications with checks already done).
- Club committees and ECA: one application with line-by-line answers instead of separate emails.
- Fewer missed payment deadlines and more students taking part in events, stated as expectations, not certainties.
- A reusable pattern (AI proposes, code checks, human approves) that other universities could use.

Remove: the "break down" and counselling sentence, parents tracking students, research volume and QS rankings, and "multi-racial hub" (unless you can make the point carefully).

---

## 3. Factual corrections (checked against the code)

| Proposal says | Code says | Source |
|---|---|---|
| "10 requests/min and 200/day on public voice and review endpoints" ([L80](file:///Users/yang/Project/XMUMAI_Comp/prawnsandcorns/Proposal.md#L80)) | Review: 10/min, 200/day. **Voice (Gemini Live): 8/min, 120/day.** | `web/src/lib/communication-review-access.ts` L48, `web/src/lib/live-access.ts` L45 |
| "trigger 13 one-click scenarios" ([L124](file:///Users/yang/Project/XMUMAI_Comp/prawnsandcorns/Proposal.md#L124)) | **15** scenario events (the road-closure event was added on 10 to 11 Dec) | `web/src/lib/world/events.ts` |
| "Three.js ... renders the interactive 2D and 3D campus map" ([L72](file:///Users/yang/Project/XMUMAI_Comp/prawnsandcorns/Proposal.md#L72)) | The 2D map is SVG in React (`CampusCanvas.tsx`, no three.js). Three.js through React Three Fiber renders the 3D campus and the building interiors. | `web/src/components/map/CampusCanvas.tsx` |
| API routes: agent, briefing, transcribe, live-token, communication-review ([L74](file:///Users/yang/Project/XMUMAI_Comp/prawnsandcorns/Proposal.md#L74)) | Also **`/api/knowledge`** (RAG search) and **`/api/event-picture`** (poster reading). The 48 KB limit applies only to `/api/agent`; the other routes have their own limits. | `web/src/app/api/` |
| Diagram: Frontend to AI APIs only | AI calls are made server-side. Only Gemini Live connects from the browser, using an ephemeral token. | `api/agent/route.ts` imports `runGeminiWithFallback`, plus the routes listed above |
| "Backend Controls" link label ([L88](file:///Users/yang/Project/XMUMAI_Comp/prawnsandcorns/Proposal.md#L88)) | The app and HANDOFF call it the **Presenter Console** (also L124) | HANDOFF section 4 |
| "Moodle announcements" reschedule classes ([L25](file:///Users/yang/Project/XMUMAI_Comp/prawnsandcorns/Proposal.md#L25)) | Class changes come from the Academic Centre and email | `world/events.ts` (`system: "ac"`) |

---

## 4. Claims I checked and found correct (keep them)

- Next.js 16.4.6, React 19.3.0, Tailwind CSS 4.3.3, TypeScript 5 (5.9.3 installed), Three.js 0.186.1.
- OpenRouter primary `google/gemini-3.1-flash-lite`, fallback `google/gemini-2.5-flash-lite`, optional `google/gemini-2.5-pro`. Direct Gemini `gemini-2.5-flash`, with fallback to flash-lite. Live `gemini-3.1-flash-live-preview`.
- `google/gemini-embedding-001` at 768 dimensions, pgvector HNSW cosine index (`supabase/kb_chunks.sql`), BM25 hybrid.
- `/api/agent`: 48,000 byte body limit and 1,200 character prompt limit.
- Supabase Realtime on `public.demo_room_keys`.
- 43 library rooms, 19 general electives, 3-hour pre-deadline buffer (`goals/types.ts`), 18:00 to 21:00 evening assumption (`planning.ts`).
- `extract_notice` at temperature 0 with `validateFacts`: quote found in the email, date inside the semester, room exists on the map, course belongs to the student, and a failed check becomes low confidence and then a question to the student.
- Study sessions can be moved or removed only after a conflict is detected; the spam "delete all study sessions" email is the test case; the server rebuilds state with `buildWorld(ids)`.
- The Example Task table and the image2 caption match the screenshots and the data.

---

## 5. Copy style violations (AGENTS.md and UX_GUIDELINES)

The rule: no long dashes; use "to" in time ranges. The DOCX has the same text, so fix both files.

| Line | Text | Fix |
|---|---|---|
| [L33](file:///Users/yang/Project/XMUMAI_Comp/prawnsandcorns/Proposal.md#L33) | "best of both worlds – the agent" | Colon |
| [L35](file:///Users/yang/Project/XMUMAI_Comp/prawnsandcorns/Proposal.md#L35) | "LLM being the brain – understanding" | Delete the fragment (item 8) |
| [L124](file:///Users/yang/Project/XMUMAI_Comp/prawnsandcorns/Proposal.md#L124) | "staff desks—such as ... Library—and" | Commas or brackets |
| [L134](file:///Users/yang/Project/XMUMAI_Comp/prawnsandcorns/Proposal.md#L134) | "to the student—automatically" | ", and any failed check is downgraded" |
| [L136](file:///Users/yang/Project/XMUMAI_Comp/prawnsandcorns/Proposal.md#L136) | "conflict exists—meaning"; "(18:00–21:00)" | Full stop and new sentence; "18:00 to 21:00" |
| [L140](file:///Users/yang/Project/XMUMAI_Comp/prawnsandcorns/Proposal.md#L140) | "edge cases surfaced—such as ... outages—iterative" | Commas |
| [L152](file:///Users/yang/Project/XMUMAI_Comp/prawnsandcorns/Proposal.md#L152) | "in plain language—freeing" | Comma |

Also: [L39](file:///Users/yang/Project/XMUMAI_Comp/prawnsandcorns/Proposal.md#L39) uses LaTeX arrows (`$\rightarrow$`). In the DOCX they are Word equation objects. Check that they show correctly in the exported PDF, or write "Read, Check, Propose and Approve".

---

## 6. Handbook compliance

| Requirement | Status |
|---|---|
| English only | Yes |
| No PNC information (rule 7) | The data is fictional, which is good. Fix the wording in item 2 so no sentence suggests real access. Do not include the real saved portal pages (`xmumeservice.htm`, `Account Status.html` and the others in the repo root) in any submission material. |
| "All tools and platforms used must be disclosed" | **Partly.** The table covers the runtime stack. Missing: Playwright (testing), React Three Fiber and Motion, GitHub Actions (knowledge base refresh) and any AI coding assistants the team used to build it. Add one short "Tools used" line to be safe. |
| Proposal is optional, slides and prototype are required | The proposal can strengthen your marks, but the slides must carry the same corrected facts. Check that the slides do not repeat the errors in section 3. |

---

## 7. Not verified by me (check before you submit)

1. Both prototype links open in a private window: `https://xmum-compass.vercel.app/` and `/demo`. HANDOFF shows a successful deployment on 10 Dec, but newer local changes (11 to 13 Dec) may not be deployed, and the road-closure scenario may be missing from production.
2. Gemini Live and the Upstash budgets are actually enabled on Vercel production. HANDOFF says Live needs `GEMINI_LIVE_ENABLE_REMOTE=true` plus Upstash variables. If they are off, do not advertise voice as working on the public link.
3. The user testing in item 1.
4. That the XMUM Xplorer description is accurate, and that "Barracuda" is the correct name of the Finance Office system ([L9](file:///Users/yang/Project/XMUMAI_Comp/prawnsandcorns/Proposal.md#L9), [L146](file:///Users/yang/Project/XMUMAI_Comp/prawnsandcorns/Proposal.md#L146)).
5. That the Google student offer was available in Malaysia.
6. How the exported PDF looks (equation arrows, image sharpness). I did not render it.
