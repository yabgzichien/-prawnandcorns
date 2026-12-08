// Builds web/knowledge/index.json from the reviewed pages. Usage:
//   node --experimental-strip-types scripts/kb-build.ts [pagesDir] [outFile]
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chunkPage, parseFrontMatter } from "../src/lib/knowledge/chunk.ts";
import { scanChunk } from "../src/lib/knowledge/privacy.ts";
import { tokenize } from "../src/lib/knowledge/tokenize.ts";
import type { KnowledgeChunk, KnowledgeDoc, KnowledgeIndex, Scope } from "../src/lib/knowledge/types.ts";

/** Reads the top-level *.md files only. Throws, listing chunk ids and reasons, if the privacy scan finds anything. */
export function buildIndex(pagesDir: string): KnowledgeIndex {
  const docs: KnowledgeDoc[] = [];
  const chunks: KnowledgeChunk[] = [];
  for (const file of readdirSync(pagesDir).filter((f) => f.endsWith(".md")).sort()) {
    const { meta, body } = parseFrontMatter(readFileSync(join(pagesDir, file), "utf8"));
    if (!meta.id || !meta.title || !meta.url) throw new Error(`${file}: front matter needs id, title and url`);
    const doc: KnowledgeDoc = { id: meta.id, title: meta.title, url: meta.url, scope: meta.scope as Scope, owner: meta.owner ?? "", office: meta.office || undefined, fetchedOn: meta.fetchedOn ?? "" };
    docs.push(doc);
    chunks.push(...chunkPage(doc, body));
  }

  const hits = chunks.flatMap((c) => scanChunk(c.text).map((reason) => `${c.id}: ${reason}`));
  if (hits.length) throw new Error(`Privacy scan failed:\n${hits.join("\n")}`);

  const df: Record<string, number> = {};
  let total = 0;
  for (const c of chunks) {
    const tokens = tokenize(c.text);
    total += tokens.length;
    for (const t of new Set(tokens)) df[t] = (df[t] ?? 0) + 1;
  }
  const version = createHash("sha256").update(chunks.map((c) => `${c.id}\n${c.text}`).join("\n")).digest("hex").slice(0, 16);
  return { version, builtOn: new Date().toISOString(), docs, chunks, df, avgLen: chunks.length ? total / chunks.length : 0, n: chunks.length };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const pagesDir = process.argv[2] ?? fileURLToPath(new URL("../knowledge/pages/", import.meta.url));
  const outFile = process.argv[3] ?? fileURLToPath(new URL("../knowledge/index.json", import.meta.url));
  try {
    const index = buildIndex(pagesDir);
    writeFileSync(outFile, `${JSON.stringify(index, null, 2)}\n`);
    console.log(`Wrote ${outFile}: ${index.docs.length} pages, ${index.n} chunks, version ${index.version}.`);
  } catch (error) {
    console.error((error as Error).message);
    process.exit(1);
  }
}
