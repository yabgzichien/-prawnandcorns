/**
 * Embeds every passage of web/knowledge/index.json and uploads it to Supabase kb_chunks.
 * Run on a developer machine: node --env-file=.env.local --experimental-strip-types scripts/kb-embed.ts
 * Needs OPENROUTER_API_KEY, NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (never commit it, never set it on Vercel).
 * Unchanged passages reuse their stored vector; --fresh embeds every passage again (after an embedding route change). Keeps the previous version's rows so a deploy gap still finds them.
 */
import { readFileSync } from "node:fs";
import { embedTexts } from "../src/lib/knowledge/vector.ts";

type Chunk = { id: string; docId: string; text: string };
const index = JSON.parse(readFileSync(new URL("../knowledge/index.json", import.meta.url), "utf8")) as { version: string; chunks: Chunk[] };

const apiKey = process.env.OPENROUTER_API_KEY?.trim();
const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const service = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
if (!apiKey || !url || !service) {
  console.error("Set OPENROUTER_API_KEY, NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in web/.env.local first.");
  process.exit(1);
}
const headers = { apikey: service, authorization: `Bearer ${service}`, "content-type": "application/json" };

async function rest(path: string, init: RequestInit = {}) {
  const res = await fetch(`${url}/rest/v1/${path}`, { ...init, headers: { ...headers, ...(init.headers ?? {}) } });
  if (!res.ok) throw new Error(`Supabase ${init.method ?? "GET"} ${path.split("?")[0]} failed: HTTP ${res.status} ${await res.text()}`);
  return res;
}

// PostgREST returns at most 1000 rows per request, and two versions of the corpus can be stored, so read in pages.
type Row = { id: string; version: string; content: string; embedding: string };
const existing: Row[] = [];
for (;;) {
  const page = (await (await rest(`kb_chunks?select=id,version,content,embedding,created_at&order=created_at.asc,id.asc,version.asc&limit=1000&offset=${existing.length}`)).json()) as Row[];
  existing.push(...page);
  if (page.length < 1000) break;
}
const reuse = new Map(process.argv.includes("--fresh") ? [] : existing.map((r) => [`${r.id}\n${r.content}`, r.embedding]));
const versions = [...new Set(existing.map((r) => r.version))];
const previous = versions.filter((v) => v !== index.version);

const rows: { id: string; doc_id: string; version: string; content: string; embedding: string }[] = [];
const todo: Chunk[] = [];
for (const c of index.chunks) {
  const old = reuse.get(`${c.id}\n${c.text}`);
  if (old) rows.push({ id: c.id, doc_id: c.docId, version: index.version, content: c.text, embedding: old });
  else todo.push(c);
}
const upload = async (batch: typeof rows) => {
  for (let i = 0; i < batch.length; i += 200) {
    await rest("kb_chunks?on_conflict=id,version", { method: "POST", headers: { prefer: "resolution=merge-duplicates" }, body: JSON.stringify(batch.slice(i, i + 200)) });
  }
};
await upload(rows);
// Send small batches (the provider limits tokens per minute), wait out a 429 or a dropped connection,
// and upload each batch at once so a rerun after a failure reuses what was already embedded.
async function embedWithRetry(texts: string[]): Promise<number[][]> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await embedTexts(texts, apiKey!);
    } catch (err) {
      if (attempt >= 6 || !/HTTP 429|fetch failed/.test(String(err))) throw err;
      console.log(`${String(err).includes("429") ? "Rate limited" : "Connection failed"}; waiting 60 s (attempt ${attempt})`);
      await new Promise((r) => setTimeout(r, 60_000));
    }
  }
}
for (let i = 0; i < todo.length; i += 25) {
  const batch = todo.slice(i, i + 25);
  const vecs = await embedWithRetry(batch.map((c) => c.text));
  console.log(`Embedded ${Math.min(i + 25, todo.length)} of ${todo.length}`);
  const done = batch.map((c, j) => ({ id: c.id, doc_id: c.docId, version: index.version, content: c.text, embedding: `[${vecs[j].join(",")}]` }));
  await upload(done);
  rows.push(...done);
}

// Keep this version and the one most recently uploaded before it (rows are ordered by created_at); anything older goes.
const keepPrevious = existing.filter((r) => r.version !== index.version).map((r) => r.version).pop();
for (const v of previous.filter((v) => v !== keepPrevious)) await rest(`kb_chunks?version=eq.${encodeURIComponent(v)}`, { method: "DELETE" });

console.log(`Version ${index.version}: ${rows.length} passages, ${todo.length} embedded, ${rows.length - todo.length} reused. Kept previous version: ${keepPrevious ?? "none"}.`);
