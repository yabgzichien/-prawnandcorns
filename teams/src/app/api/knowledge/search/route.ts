import { authorize, connection } from "@/lib/cloud";
import { isAllowedAgentOrigin } from "@/lib/agent-origin";
import { campusKnowledgeSearch } from "@/lib/knowledge/server";
import { readJsonBodyWithinLimit, RequestBodyTooLargeError } from "@/lib/request-body";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "no-store" };

/** Public-page search for the offline assistant. Works on the deployed site and with no AI key (keyword mode). */
export async function POST(request: Request) {
  const accessStatus = authorize(request, connection(process.env));
  if (accessStatus !== 200) return new Response(null, { status: accessStatus });
  if (!isAllowedAgentOrigin(request.headers.get("origin"), request.url, false)) {
    return Response.json({ error: "Cross-origin requests are not allowed." }, { status: 403, headers });
  }
  try {
    const raw = (await readJsonBodyWithinLimit(request, 2_000)) as { query?: unknown } | null;
    const query = typeof raw?.query === "string" ? raw.query.trim().slice(0, 300) : "";
    if (!query) return Response.json({ error: "Enter a question." }, { status: 400, headers });
    return Response.json(await campusKnowledgeSearch(query), { headers });
  } catch (error) {
    if (error instanceof RequestBodyTooLargeError) return Response.json({ error: "Request too large." }, { status: 413, headers });
    if (error instanceof SyntaxError) return Response.json({ error: "Invalid request." }, { status: 400, headers });
    return Response.json({ error: "Search failed." }, { status: 500, headers });
  }
}
