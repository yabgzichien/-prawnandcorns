# XMUM Compass

**A student super-app with an AI agent that notices what changed across university systems, works out what it means for the student's week, and proposes fixes that the student approves.**

Built for the XMUM AI Agent Innovation Competition 2026. `XMUM Compass` is the working name.

Live demo: https://xmum-compass.vercel.app (the student app at `/`, the presenter console at `/demo`).

> Every record in this prototype is invented. Compass does not contact Moodle, the Academic Centre, the Finance Office, student email or any other real XMUM system, and it never asks for a password. This follows competition rule 7 on personal, non-public and confidential information. The pitch line: real architecture, fake data. Swap one adapter per system once XMUM approves access.

---

## The problem

XMUM students keep track of classes, deadlines, fees, room bookings, club events and university emails across several separate systems. When something changes (a deadline moves, a class is cancelled, a room closes), the student has to notice it, work out what it breaks, and fix their own plan by hand.

## What Compass does

- **Today:** one calendar for classes, deadlines, exams, fees, study sessions and events, with a daily briefing.
- **Proactive agent:** Compass syncs from four mock university systems (Moodle, Academic Centre, Finance, Email), detects what changed with plain code, and the agent proposes repairs to the student's own plan. Nothing changes until the student approves, and every approval can be undone.
- **Action-oriented agent:** drafts emails to the right office after asking for missing facts, prepares AskA hostel tickets, finds and books library rooms, and prepares club event applications.
- **Campus-aware agent:** next class and room, campus map (2D and 3D), gaps between classes and estimated walking time.
- **Presenter console (`/demo`):** triggers invented campus events (deadline moved, class cancelled, Moodle outage, noise and phishing emails) so judges can watch the agent react live.

## How the agent stays safe

Agent proposes, code validates, human approves, one Undo.

- The model only calls allowlisted tools, with bounded turns and tool calls.
- Conflicts, deadlines and plan validity are checked by deterministic code, never by the model alone.
- The agent can only change things the student owns: study sessions, reminders, personal calendar entries and drafts. It cannot edit a university record.
- Emails are treated as untrusted input. Planted instructions in an email are ignored, and unclear emails become a question, not a guess.
- If the AI provider fails, Compass falls back to an offline demo mode and says so.

## Architecture

| Layer | Where | What it does |
| --- | --- | --- |
| Demo world | `web/src/lib/world/` | Invented base data plus an ordered list of triggered events. The same events always give the same world. |
| Mock APIs | `web/src/app/api/mock/**` | Read-only endpoints shaped like the real systems (for example Moodle web service functions). |
| Connectors | `web/src/lib/connectors/` | One adapter per system translates responses into a common Compass format. This is the part that would be replaced for a real pilot. |
| Sync engine | `web/src/lib/sync/` | Runs connectors, keeps last good data on failure, and computes exact Added, Removed and Changed items. |
| Agent | `web/src/lib/gemini-agent.ts`, `web/src/lib/agent.ts` | Tool-calling loop on Gemini or OpenRouter, plus a scripted offline mode. |
| Approval and Undo | `web/src/lib/updates/`, `web/src/lib/state.tsx` | Validates proposed fixes, saves only after approval, restores on Undo. |

Stack: Next.js 16, React 19, Tailwind 4, three.js for the 3D map, Playwright for browser tests. Plans and preferences are stored in the browser. Supabase is used only for the optional phone remote control of the presenter console.

## Run it locally

```bash
cd web
npm ci
cp .env.example .env.local   # optional: add an AI key; without one Compass runs in offline demo mode
npm run dev -- -p 3457       # open http://localhost:3457 and http://localhost:3457/demo
```

Checks:

```bash
cd web
npm run check:copy && npm test && npm run lint && npm run build
npm run test:e2e             # Playwright, Chromium
```

Never commit `.env.local` or any API key.

## Project documents

- `HANDOFF.md`: the full technical handoff and change log.
- `docs/COMPETITION_MVP_DEMO.md`: the ten-minute demo run of show.
- `docs/ux/`: project brief, UX guidelines and design decisions.
- `XMUM_AI_Agent_Innovation_Competition_2026_Handbook.md`: the competition handbook (supplied source document).

## Team

| Members | Responsibility |
| --- | --- |
| David and Jinquan | Technical development |
| fyy and JianXuan | UI/UX design |
| Keevan KK and Khoo Li Ling | Pitching and documentation |

## Competition

| Item | Requirement |
| --- | --- |
| Submission deadline | **16 December 2026** |
| Required | English presentation slides and a functional AI agent or MVP |
| Optional | Written project proposal in Word |
