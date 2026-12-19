import { execFile } from "node:child_process";
import { join } from "node:path";
import { connection, authorize, cloudTurn } from "@/lib/cloud";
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
function local(input: string, signal: AbortSignal) {
  return new Promise<string>((resolve, reject) => {
    const child = execFile(
      join(process.cwd(), "local-model"),
      input ? [] : ["--check"],
      { signal, timeout: 45000, maxBuffer: 32000 },
      (e, out) => (e ? reject(e) : resolve(out)),
    );
    child.stdin?.on("error", () => {}).end(input);
  });
}
export async function GET(req: Request) {
  const ready = state.local
    ? await local("", req.signal).then(
        () => true,
        () => false,
      )
    : state.ready;
  return Response.json(
    { model: state.model, ready, remote: !state.local },
    { headers: { "Cache-Control": "no-store" } },
  );
}
// A cancelled cloud turn may still be unwinding when its successor starts.
let active = 0;
const capacity = state.local ? 1 : 2;
export async function POST(req: Request) {
  const status = authorize(req, state);
  if (status !== 200) return new Response(null, { status });
  const size = Number(req.headers.get("content-length"));
  if (!size || size > 100000) return new Response(null, { status: 413 });
  const data = await req.json().catch(() => null);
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
    const turn = state.local
      ? JSON.parse(await local(JSON.stringify(prompt), req.signal))
      : await cloudTurn(prompt, state.config, req.signal);
    return Response.json(parseTurn(turn, team, history, task));
  } catch {
    return new Response(null, { status: 502 });
  } finally {
    active--;
  }
}
