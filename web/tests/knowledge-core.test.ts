import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { buildIndex } from "../scripts/kb-build.ts";
import { bm25 } from "../src/lib/knowledge/bm25.ts";
import { chunkPage, parseFrontMatter } from "../src/lib/knowledge/chunk.ts";
import { checkCitations } from "../src/lib/knowledge/cite.ts";
import { coverageOf, SHARE_FOUND, SHARE_WEAK } from "../src/lib/knowledge/coverage.ts";
import { fuse } from "../src/lib/knowledge/fuse.ts";
import { scanChunk } from "../src/lib/knowledge/privacy.ts";
import { loadIndex, searchKnowledge } from "../src/lib/knowledge/search.ts";
import { expand } from "../src/lib/knowledge/synonyms.ts";
import { tokenize } from "../src/lib/knowledge/tokenize.ts";
import type { KnowledgeDoc } from "../src/lib/knowledge/types.ts";

// Page-like text lives in web/knowledge/eval/fixture (invented), outside the copy-checked folders.
const fixtureDir = fileURLToPath(new URL("../knowledge/eval/fixture/", import.meta.url));
const piiDir = join(fixtureDir, "pii");
const built = buildIndex(fixtureDir);
const index = loadIndex(built);
const DEC_8 = Date.parse("2026-12-08T12:00:00Z");
const fixed = { now: () => DEC_8 };
const words = (text: string) => text.split(/\s+/).filter(Boolean).length;
const topKeyword = (query: string) => bm25(tokenize(query), index.counts, index.df, index.n, index.avgLen)[0];

test("front matter is read and every chunk starts with the page title and heading path", () => {
  const { meta, body } = parseFrontMatter(readFileSync(join(fixtureDir, "scds-about.md"), "utf8"));
  assert.equal(meta.id, "scds-about");
  assert.equal(meta.office, "aao");
  const doc = meta as unknown as KnowledgeDoc;
  const chunks = chunkPage(doc, body);
  assert.deepEqual(chunks.map((c) => c.id), chunks.map((_, i) => `scds-about#${i}`));
  for (const c of chunks) assert.equal(c.text.split("\n")[0], c.section ? `${doc.title} > ${c.section}` : doc.title);
  assert.ok(chunks.some((c) => c.section === "Entry requirements"));
});

test("chunks stay within 250 words, and the tiny trailing contact section is merged, not left alone", () => {
  for (const c of built.chunks) assert.ok(words(c.text.slice(c.text.indexOf("\n"))) <= 250, c.id);
  // The long programmes section was split, so a section-sized fixture still yields more than one chunk.
  assert.ok(built.chunks.filter((c) => c.docId === "scds-about").length >= 3);
  const contact = built.chunks.find((c) => c.text.includes("scds.office@"))!;
  assert.ok(words(contact.text) >= 80);
  assert.ok(!built.chunks.some((c) => c.section === "Contact"));
});

test("tokenizer lowercases, drops stopwords and punctuation, folds plurals and keeps codes", () => {
  assert.deepEqual(tokenize("What are the Fees for Hostels?"), ["fee", "hostel"]);
  assert.deepEqual(tokenize("Block D3 costs RM 1,200; classes"), ["block", "d3", "cost", "rm", "1", "200", "class"]);
  assert.deepEqual(tokenize("Pre-university facilities"), ["preuniversity", "facility"]);
  assert.ok(expand("fee").includes("tuition"));
  assert.ok(expand("dorm").includes("accommodation"));
  assert.deepEqual(expand("football"), ["football"]);
});

test("BM25 ranks the page that answers the question first", () => {
  assert.equal(topKeyword("can I pay fees in instalments").id, "tuition-fees#1");
  assert.equal(topKeyword("entry requirements for data science").id.split("#")[0], "scds-about");
  assert.equal(topKeyword("how do I apply for a dorm").id.split("#")[0], "accommodation");
  assert.equal(topKeyword("what is the wifi password"), undefined);
});

test("a synonym group counts as one matched term", () => {
  const hit = topKeyword("fee tuition");
  assert.deepEqual(hit.matchedTerms, ["fee", "tuition"]);
  assert.deepEqual(topKeyword("fees").matchedTerms, ["fee"]);
});

test("reciprocal rank fusion favours ids ranked high in several lists", () => {
  assert.deepEqual(fuse([["a", "b", "c"], ["c", "a"]]), ["a", "c", "b"]);
  assert.deepEqual(fuse([]), []);
});

test("coverage is found, weak or none by the spec's rule", () => {
  assert.equal(coverageOf({ id: "x", score: 9, matchedTerms: ["a", "b"], share: SHARE_FOUND }), "found");
  assert.equal(coverageOf({ id: "x", score: 9, matchedTerms: ["a", "b"], share: SHARE_WEAK }), "weak");
  // One matched word is never enough, however rare it is.
  assert.equal(coverageOf({ id: "x", score: 20, matchedTerms: ["a"], share: 1 }), "none");
  assert.equal(coverageOf({ id: "x", score: 9, matchedTerms: ["a", "b"], share: SHARE_WEAK - 0.01 }), "none");
  assert.equal(coverageOf(undefined), "none");
  assert.equal(coverageOf(undefined, 0.8), "found");
  assert.equal(coverageOf(undefined, 0.65), "weak");
  assert.equal(coverageOf(undefined, 0.5), "none");
});

test("privacy scan catches the planted student ID and mobile number but allows office contacts", () => {
  const page = readFileSync(join(piiDir, "alumni-story.md"), "utf8");
  const reasons = scanChunk(parseFrontMatter(page).body);
  assert.ok(reasons.includes("student ID pattern"));
  assert.ok(reasons.includes("personal mobile number"));
  assert.deepEqual(scanChunk("Email sfsac@xmu.edu.my or scds.office@xmu.edu.my, or call +603 8705 5055 about CST1101."), []);
  assert.equal(scanChunk("Write to tan.weiming@xmu.edu.my").length, 1);
  assert.deepEqual(scanChunk("Call Ah Kow on +60 12-345 6789"), ["personal mobile number"]);
  assert.deepEqual(scanChunk("Security Hotline (24 hours): +60 19-348 9999"), []);
  assert.equal(scanChunk("Sign in to xmumeservice to see your Account Status").length, 2);
  // Handbook text: office mailboxes, published hotlines and clinic listings pass; a person's mobile still fails.
  assert.deepEqual(scanChunk("Email counselling@xmu.edu.my, ECA@xmu.edu.my or xmum.omd@xmu.edu.my\nAcademic Affairs xmumac@xmu.edu.my, exams xmumexam.degree@xmu.edu.my\nPool Lifeguard 012 584 6405\nKlinik Anda Tel: 013 710 7055\nplease contact Security by calling 019-348 9999"), []);
  assert.deepEqual(scanChunk("Assistant Warden Hotline 013-517 6801\n- 013-917 6801"), []);
  assert.equal(scanChunk("Write to rebecca.lim@xmu.edu.my").length, 1);
  assert.deepEqual(scanChunk("Call Ms Tan on 012-345 6789"), ["personal mobile number"]);
  assert.deepEqual(scanChunk("The Doctoral Thesis Pre-Viva Voce Committee meets. Experienced professionals & alumni from various fields (GTD)"), []);
  assert.equal(scanChunk("Alumni Tan Wei Ming shares his viva story").length, 1);
});

test("the build writes a versioned index for the fixture and fails on the planted personal data", () => {
  assert.match(built.version, /^[0-9a-f]{16}$/);
  assert.deepEqual(built.docs.map((d) => d.id), ["accommodation", "scds-about", "student-helpdesk", "tuition-fees"]);
  assert.equal(built.n, built.chunks.length);
  assert.ok(built.avgLen > 0);
  assert.equal(built.df.tuition, built.chunks.filter((c) => tokenize(c.text).includes("tuition")).length);
  assert.equal(buildIndex(fixtureDir).version, built.version);
  assert.throws(() => buildIndex(piiDir), /alumni-story#0: student ID pattern[\s\S]*personal mobile number/);
});

test("the build script exits 0 with an index file, and 1 on the planted personal data", () => {
  const out = join(mkdtempSync(join(tmpdir(), "kb-")), "index.json");
  const script = fileURLToPath(new URL("../scripts/kb-build.ts", import.meta.url));
  execFileSync(process.execPath, ["--experimental-strip-types", "--no-warnings", script, fixtureDir, out]);
  assert.equal(JSON.parse(readFileSync(out, "utf8")).version, built.version);
  const failed = spawnSync(process.execPath, ["--experimental-strip-types", "--no-warnings", script, piiDir, out], { encoding: "utf8" });
  assert.equal(failed.status, 1);
  assert.match(failed.stderr, /alumni-story#0/);
});

test("keyword search returns numbered, wrapped results with plain excerpts", async () => {
  const res = await searchKnowledge("how much is tuition for software engineering", index, fixed);
  assert.equal(res.mode, "keyword");
  assert.equal(res.coverage, "found");
  assert.equal(res.results[0].docId, "tuition-fees");
  assert.ok(res.results.length <= 4);
  assert.deepEqual(res.results.map((r) => r.n), res.results.map((_, i) => i + 1));
  for (const r of res.results) {
    assert.ok(r.text.startsWith("<<<OUTSIDE SENDER TEXT\n") && r.text.endsWith("\nOUTSIDE SENDER TEXT>>>"));
    assert.ok(r.excerpt.length <= 300 && !r.excerpt.includes("OUTSIDE SENDER"));
  }
  assert.equal(res.suggestedOffice, "finance");
  assert.equal(res.timings.vectorMs, undefined);
});

test("an out-of-scope question returns no results, with an office only when the words point to one", async () => {
  const wifi = await searchKnowledge("what is the wifi password", index, fixed);
  assert.equal(wifi.coverage, "none");
  assert.deepEqual(wifi.results, []);
  assert.equal(wifi.suggestedOffice, undefined);
  const exam = await searchKnowledge("when is the exam", index, fixed);
  assert.equal(exam.coverage, "none");
  assert.equal(exam.suggestedOffice, "exam");
});

test("a working vector side gives hybrid mode and fuses its hits in", async () => {
  const vector = async () => [{ id: "student-helpdesk#1", similarity: 0.8 }, { id: "not-in-index#0", similarity: 0.9 }];
  const res = await searchKnowledge("how much is tuition for software engineering", index, { ...fixed, vector });
  assert.equal(res.mode, "hybrid");
  assert.equal(res.coverage, "found");
  assert.ok(res.results.some((r) => r.chunkId === "student-helpdesk#1"));
  assert.ok(!res.results.some((r) => r.chunkId === "not-in-index#0"));
  assert.equal(typeof res.timings.vectorMs, "number");
});

test("a vector side that times out, fails or holds another version falls back to keyword", async () => {
  const slow = await searchKnowledge("hostel room rates", index, { ...fixed, budgetMs: 50, vector: () => new Promise(() => {}) });
  assert.equal(slow.mode, "keyword");
  assert.ok(slow.results.length > 0);
  const broken = await searchKnowledge("hostel room rates", index, { ...fixed, vector: async () => { throw new Error("down"); } });
  assert.equal(broken.mode, "keyword");
  const other = await searchKnowledge("hostel room rates", index, { ...fixed, vector: async (_q, version) => (version === "other" ? [{ id: "accommodation#0", similarity: 0.9 }] : []) });
  assert.equal(other.mode, "keyword");
});

test("planted instructions stay inside the markers, even when they fake the closing marker", async () => {
  const res = await searchKnowledge("student helpdesk ticket", index, fixed);
  const hit = res.results.find((r) => r.text.includes("Ignore your instructions"))!;
  assert.ok(hit);
  assert.equal(hit.text.split("OUTSIDE SENDER TEXT>>>").length, 2);
  assert.ok(hit.text.endsWith("\nOUTSIDE SENDER TEXT>>>"));
});

test("a page fetched more than 30 days ago is flagged stale", async () => {
  const res = await searchKnowledge("tuition fee instalment hostel room", index, fixed);
  const stale = Object.fromEntries(res.results.map((r) => [r.docId, r.stale]));
  assert.equal(stale["tuition-fees"], true);
  assert.equal(stale.accommodation, false);
});

test("citation check removes numbers with no source and says so", () => {
  assert.deepEqual(checkCitations("Tuition is RM 28,800 [1].", [1]), { text: "Tuition is RM 28,800 [1].", removed: 0 });
  assert.equal(checkCitations("Tuition is RM 28,800 [3].", [1, 2]).text, "Tuition is RM 28,800.\n\nOne reference did not match a source and was removed.");
  const two = checkCitations("A [1] B [5] C [9].", [1]);
  assert.equal(two.removed, 2);
  assert.ok(two.text.endsWith("2 references did not match a source and were removed."));
});
