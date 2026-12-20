import { readJsonBodyWithinLimit, RequestBodyTooLargeError } from "@/lib/request-body";
import { connection, authorize, cloudTurn, validSource } from "@/lib/cloud";
import {
  validTeam,
  makePrompt,
  parseTurn,
  type Member,
  type Msg,
  type Task,
} from "@/lib/team";

export const runtime = "nodejs";
export const maxDuration = 60;
const state = connection(process.env);
export async function GET() {
  return Response.json(
    { model: state.model, ready: state.ready, remote: true },
    { headers: { "Cache-Control": "no-store" } },
  );
}
// A cancelled cloud turn may still be unwinding when its successor starts.
let active = 0;
const capacity = 2;
export async function POST(req: Request) {
  const status = authorize(req, state);
  if (status !== 200) return new Response(null, { status });
  let body: unknown;
  try {
    body = await readJsonBodyWithinLimit(req, 1_600_000);
  } catch (error) {
    return new Response(null, {status: error instanceof RequestBodyTooLargeError ? 413 : 400});
  }
  const data = body as { source?: unknown; checks?: import("@/lib/team").CampusCheck[]; team?: Member[] };
  const source = data?.source;
  if (source !== undefined && !validSource(source)) return new Response(null, {status:400});
  // Preserve the original budget for chat context, separate from the bounded file.
  if (new TextEncoder().encode(JSON.stringify(data, (key, value) => key === "source" ? undefined : value)).length > 100000)
    return new Response(null, {status:413});
  const { team, history, task, last } = (data ?? {}) as {
    team: Member[];
    history: Msg[];
    task: Task;
    last: boolean;
  };
  if (
    (data?.checks !== undefined && (!Array.isArray(data.checks) || data.checks.length > 3 ||
      !data.checks.every((c: {source:string; detail:string}) => c && ["Moodle","AC","Venues"].includes(c.source) &&
        typeof c.detail === "string" && c.detail.length <= 600))) ||
    typeof last !== "boolean" ||
    !validTeam(team) ||
    !team.some((m) => m.name === task?.name) ||
    !Array.isArray(history) ||
    history.length > 16 ||
    !history.every(
      (m) =>
        m &&
        Number.isSafeInteger(m.id) &&
        typeof m.from === "string" &&
        m.from.length <= 20 &&
        typeof m.text === "string" &&
        m.text.length <= 1500,
    ) ||
    !history.some((m) => m.from === "You") ||
    !history.some((m) => m.id === task.target)
  )
    return new Response(null, { status: 400 });
  for (let i = 0; active >= capacity && i < 15 && !req.signal.aborted; i++)
    await new Promise((resolve) => setTimeout(resolve, 100));
  if (active >= capacity || req.signal.aborted)
    return new Response(null, { status: 429 });
  active++;
  try {
    const prompt = makePrompt(team, history, task, last, data.checks);
    const turn = await cloudTurn(prompt, state.config, req.signal, fetch, source);
    return Response.json(parseTurn(turn, team, history, task));
  } catch {
    return new Response(null, { status: 502 });
  } finally {
    active--;
  }
}
