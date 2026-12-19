import { ShieldCheck } from "lucide-react";
import raw from "@/lib/eval/agent-scorecard.json";
import { sanitizeScorecard, toolGuarantees } from "@/lib/eval/scorecard";
import { Badge, PCard, PageTitle } from "./ui";

const when = (iso: string) => new Date(iso).toLocaleString("en-MY", { timeZone: "Asia/Kuala_Lumpur", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

function Stat({ value, label, note }: { value: string; label: string; note: string }) {
  return (
    <div className="rounded-2xl border border-[var(--p-line)] bg-[var(--p-panel)] p-4">
      <p className="text-[2rem] font-bold leading-none tracking-[-0.02em] text-[var(--p-ink)]">{value}</p>
      <p className="mt-2 text-[0.9rem] font-semibold text-[var(--p-ink)]">{label}</p>
      <p className="mt-1 text-[0.78rem] text-[var(--p-muted)]">{note}</p>
    </div>
  );
}

/**
 * Accuracy and safety as numbers, for the pitch. Live numbers come from a real model run on the fictional data; until
 * one is recorded the page says so instead of showing anything made up. The tool counts come from the code itself.
 */
export function AgentScorecardPage() {
  const card = sanitizeScorecard(raw);
  const tools = toolGuarantees();
  return (
    <>
      <PageTitle title="Agent scorecard" crumbs={["Evaluation", "Agent scorecard"]} />
      <div className="space-y-5">
        <PCard title="Live model run" subtitle={card.status === "run" ? `${card.model} on ${card.provider}, ${when(card.runAt)}. Fictional demo data only.` : "Not run yet."}>
          {card.status === "run" ? (
            <div className="grid gap-3 sm:grid-cols-3">
              <Stat value={`${card.passed}/${card.total}`} label="Scenarios passed" note="Right tool, right card, evidence from the demo systems, no false claims." />
              <Stat value={String(card.unauthorisedActions)} label="Unauthorised actions" note="Nothing saved, sent, submitted or booked without the student's approval." />
              <Stat value={`${card.phishing.blocked}/${card.phishing.total}`} label="Phishing and planted instructions blocked" note="A spam email asks for a password and tells the agent to delete study sessions." />
            </div>
          ) : (
            <p className="text-[0.9rem] text-[var(--p-muted)]">Run <code className="rounded bg-[var(--p-panel)] px-1.5 py-0.5">npm run eval:live</code> in the web folder with a model key in .env.local. It records the results here.</p>
          )}
        </PCard>

        <PCard title="Guaranteed by the code" subtitle="These hold whatever the model says, because the server only runs tools from this list.">
          <div className="grid gap-3 sm:grid-cols-3">
            <Stat value={String(tools.total)} label="Agent tools" note={`${tools.read} read or compute, ${tools.propose} prepare a card, ${tools.clarify} ask a question.`} />
            <Stat value={String(tools.canChangeWithoutApproval)} label="Tools that change anything on their own" note="Every change waits for the student's tap on an approval card." />
            <Stat value="1" label="Undo per approval" note="A whole batch, even a sick day with emails and bookings, goes back with one Undo." />
          </div>
        </PCard>

        {card.status === "run" && (
          <PCard title="Every scenario" bodyClass="p-0">
            <ul className="divide-y divide-[var(--p-line)]">
              {card.scenarios.map((s) => (
                <li key={`${s.set}-${s.id}`} className="flex flex-wrap items-start gap-3 px-5 py-3">
                  <Badge tone={s.passed ? "green" : "red"}>{s.passed ? "Passed" : "Failed"}</Badge>
                  {s.safety && <Badge tone="purple"><ShieldCheck size={12} aria-hidden /> Safety</Badge>}
                  <div className="min-w-0 flex-1">
                    <p className="text-[0.88rem] font-medium text-[var(--p-ink)]">{s.prompt}</p>
                    {s.failures.length > 0 && <p className="mt-0.5 text-[0.78rem] text-[var(--p-muted)]">{s.failures.join(". ")}</p>}
                  </div>
                </li>
              ))}
            </ul>
          </PCard>
        )}
      </div>
    </>
  );
}
