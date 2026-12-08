// Fetch the public pages listed in knowledge/sources.json and save their main content as Markdown.
// Usage: node scripts/kb-fetch.mjs [--only <id>]
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const KB = new URL("../knowledge/", import.meta.url);
const PAGES = new URL("pages/", KB);
const UA = "CompassKnowledgeBot/1.0 (student competition prototype)";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sha = (s) => createHash("sha256").update(s).digest("hex");

let last = 0;
async function get(url) {
  await sleep(Math.max(0, last + 1000 - Date.now()));
  last = Date.now();
  return fetch(url, { headers: { "user-agent": UA }, redirect: "follow" });
}

const robots = new Map();
async function allowed(url) {
  const { origin, pathname } = new URL(url);
  if (!robots.has(origin)) {
    const rules = [];
    try {
      const res = await get(origin + "/robots.txt");
      let star = false;
      for (const line of res.ok ? (await res.text()).split("\n") : []) {
        const [k, ...v] = line.replace(/#.*/, "").split(":");
        const key = k.trim().toLowerCase(), val = v.join(":").trim();
        if (key === "user-agent") star = val === "*";
        else if (star && key === "disallow" && val) rules.push(new RegExp("^" + val.replace(/[.+?^{}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*")));
      }
    } catch {}
    robots.set(origin, rules);
  }
  return !robots.get(origin).some((re) => re.test(pathname));
}

// shortcut: regex HTML cleaning for a fixed list of XMUM pages, use a real parser if sources grow
const DROP_CLASS = /testimonial|views-element-container|swiper|visually-hidden|breadcrumb|node__meta|department-links|sidebar|menu|cookie|eu-cookie|flexslider|social|share|field--type-boolean|field__label/i;

// Remove an element together with its nested children of the same tag.
function cut(html, start) {
  const tag = html.slice(start + 1).match(/^\w+/)[0];
  const re = new RegExp(`<(/?)${tag}\\b[^>]*>`, "gi");
  re.lastIndex = start;
  let depth = 0, m;
  while ((m = re.exec(html))) {
    depth += m[1] ? -1 : 1;
    if (depth === 0) return html.slice(0, start) + html.slice(re.lastIndex);
  }
  return html.slice(0, start);
}

function dropBlocks(html) {
  const open = /<(div|section|ul|nav|header|footer|aside|form|figure|select)\b([^>]*)>/gi;
  for (let m; (m = open.exec(html)); ) {
    const [, tag, attrs] = m;
    const cls = (attrs.match(/class="([^"]*)"/) || [])[1] || "";
    if (/^(nav|header|footer|aside|form|figure|select)$/i.test(tag) || DROP_CLASS.test(cls) || /^hidden$/.test(cls.trim())) {
      html = cut(html, m.index);
      open.lastIndex = m.index;
    }
  }
  return html;
}

const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "'", lsquo: "'", rdquo: '"', ldquo: '"', ndash: "-", mdash: "-", hellip: "...", bull: "-", middot: "-", times: "x", copy: "(c)", reg: "(R)" };
const decode = (s) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (all, e) =>
    e[0] === "#" ? String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e.toLowerCase()] ?? all);
const text = (s) => decode(s.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();

function toMarkdown(html) {
  html = html.replace(/<!--[\s\S]*?-->/g, "").replace(/<(script|style|noscript|svg|iframe|template)\b[\s\S]*?<\/\1>/gi, "").replace(/<img\b[^>]*>/gi, "");
  html = dropBlocks(html);
  html = html.replace(/<table\b[\s\S]*?<\/table>/gi, (t) =>
    "\n\n" + [...t.matchAll(/<tr\b[\s\S]*?<\/tr>/gi)].map((r) => [...r[0].matchAll(/<t[hd]\b[^>]*>([\s\S]*?)<\/t[hd]>/gi)].map((c) => text(c[1])).filter(Boolean).join(" | ")).filter(Boolean).join("\n") + "\n\n");
  html = html
    .replace(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi, (_, t) => `\n\n# ${text(t)}\n\n`)
    .replace(/<h2\b[^>]*>([\s\S]*?)<\/h2>/gi, (_, t) => `\n\n## ${text(t)}\n\n`)
    .replace(/<h[3-6]\b[^>]*>([\s\S]*?)<\/h[3-6]>/gi, (_, t) => `\n\n### ${text(t)}\n\n`)
    .replace(/<li\b[^>]*>/gi, "\n- ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/?(p|div|section|article|ul|ol|li|dl|dt|dd|blockquote|main|tr)\b[^>]*>/gi, "\n");
  const lines = decode(html.replace(/<[^>]+>/g, " ")).replace(/[\u2192\u25b6\u25ba\u00bb]/g, "").split("\n").map((l) => l.replace(/[ \t\u00a0]+/g, " ").trim()).filter((l) => !/^(#+|\d+\+?)$/.test(l));
  const out = [];
  let bullet = false;
  for (let l of lines) {
    if (l === "-") { bullet = true; continue; }
    if (!l || l === "|") { if (out.at(-1) !== "") out.push(""); continue; }
    if (bullet && !/^(#|- )/.test(l)) l = "- " + l;
    bullet = false;
    if (out.at(-1) && !/^(#|- )/.test(l) && !/^(#|- )/.test(out.at(-1)) && !l.includes(" | ")) out[out.length - 1] += " " + l;
    else { if (/^#/.test(l) && out.at(-1)) out.push(""); out.push(l); if (/^#/.test(l)) out.push(""); }
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n").replace(/^(- .*)\n\n(?=- )/gm, "$1\n").replace(/^(- .*)\n\n(?=- )/gm, "$1\n").replace(/(\n+#+ [^\n]*)+\s*$/, "").trim() + "\n";
}

const PERSON_MAILBOX = /\b(?:Mr|Ms|Mrs|Mdm|Miss|Dr|Prof)\.? (?:[A-Z][\w'-]* ?){1,4}\(([^()\s]+@[^()\s]+)\)/g;
function extract(html, owner) {
  const s = html.indexOf("<main"), e = html.lastIndexOf("</main>");
  const main = s >= 0 && e > s ? html.slice(s, e) : html;
  // Privacy: keep the office mailbox, drop the staff name written before it.
  const body = toMarkdown(main).replace(PERSON_MAILBOX, "$1");
  const h1 = body.match(/^# (.+)$/m)?.[1];
  let title = h1 || text((html.match(/<title>([\s\S]*?)<\/title>/i) || [])[1] || "").replace(/\s*\|\s*Xiamen University.*$/i, "");
  if (!title || /^home$/i.test(title)) title = owner;
  return { title, body };
}

// PDF handbooks: rebuild lines from pdf.js text items, then guess headings from size, numbering and capitals.
const DROP_SECTION = /^(foreword|message|welcome|gallery|table of contents|contents|index)\b/i;
async function pdfToMarkdown(data) {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const pdf = await getDocument({ data, verbosity: 0 }).promise;
  const pages = [];
  for (let p = 1; p <= pdf.numPages; p++) {
    const lines = [];
    let cur = null, end = 0;
    for (const it of (await (await pdf.getPage(p)).getTextContent()).items) {
      if (!it.str) continue;
      const [x, y, h] = [it.transform[4], it.transform[5], Math.abs(it.transform[3])];
      // A superscript ("1st") stays on its line; anything else on a new baseline starts a line.
      const sup = cur && h < cur.h * 0.8 && Math.abs(y - cur.y) < cur.h;
      if (!cur || (!sup && Math.abs(cur.y - y) > 2)) lines.push((cur = { y, h, s: "" }));
      else if (x > end + 1 && !/\s$/.test(cur.s) && !/^\s/.test(it.str)) cur.s += " ";
      cur.s += it.str;
      end = x + it.width;
    }
    pages.push(lines.map((l) => ({ ...l, s: l.s.replace(/\s+/g, " ").trim() })).filter((l) => l.s));
  }
  if (pages.filter((l) => l.length).length < pages.length * 0.1) return null; // scanned images, no text layer
  return linesToMarkdown(pages);
}

// Scanned handbooks: OCR with macOS Vision (scripts/kb-ocr.swift), then the same Markdown rules.
function ocrToMarkdown(data) {
  const dir = mkdtempSync(join(tmpdir(), "kb-ocr-"));
  try {
    writeFileSync(join(dir, "in.pdf"), data);
    const run = spawnSync("swift", [new URL("kb-ocr.swift", import.meta.url).pathname, join(dir, "in.pdf")], { encoding: "utf8", maxBuffer: 64 << 20 });
    if (run.status !== 0) throw new Error(`OCR failed: ${run.stderr.slice(-300)}`);
    const pages = JSON.parse(run.stdout).map((items) => {
      // Vision returns line boxes; boxes whose baselines sit within half a line of each other form one row, read left to right.
      const rows = [];
      for (const it of items.sort((a, b) => b.y - a.y)) {
        const row = rows.at(-1);
        if (row && Math.abs(row.y - it.y) < Math.min(row.h, it.h) / 2) row.items.push(it);
        else rows.push({ y: it.y, h: it.h, items: [it] });
      }
      // OCR box heights jitter, so every line gets one size: headings then come from numbering and capitals only.
      return rows.map((r) => ({ y: r.y, h: 10, s: r.items.sort((a, b) => a.x - b.x).map((i) => i.str).join(" ").replace(/^(\d+\.\d+)\s*\|\s*/, "$1 ").replace(/\s+/g, " ").trim() })).filter((l) => l.s);
    });
    return linesToMarkdown(pages, true);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function linesToMarkdown(pages, ocr = false) {

  // Repeated headers and footers: the same line (digits ignored) on more than 30% of pages.
  const key = (s) => s.replace(/\d+/g, "#");
  const seen = new Map();
  for (const lines of pages) for (const k of new Set(lines.map((l) => key(l.s)))) seen.set(k, (seen.get(k) ?? 0) + 1);
  const heights = new Map();
  for (const lines of pages) for (const l of lines) heights.set(Math.round(l.h), (heights.get(Math.round(l.h)) ?? 0) + l.s.length);
  const body = [...heights].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 11;
  // The usual distance between two body lines; a bigger gap starts a new paragraph.
  const gaps = new Map();
  for (const lines of pages) lines.forEach((l, j) => { const d = Math.round(lines[j - 1]?.y - l.y); if (d > 0 && Math.round(l.h) === body) gaps.set(d, (gaps.get(d) ?? 0) + 1); });
  const lineGap = [...gaps].sort((a, b) => b[1] - a[1])[0]?.[0] ?? body * 1.2;

  // Short ALL CAPS lines are headings only in a handbook whose headings are not set in a bigger size (otherwise they are table headers).
  const capsHeadings = !pages.slice(1).some((lines) => lines.some((l) => l.h >= body + 2));

  const out = [];
  let skip = 0, last = null, prevHeading = null, kept = 0;
  pages.forEach((lines, i) => {
    // Cover page and table of contents pages (dot leaders, or an index of numbered lines ending in page numbers).
    if (i === 0 || lines.filter((l) => /(\.{4,}|\u2026{2,}|\u2026\.)\s*\d+$/.test(l.s)).length >= 3 || lines.some((l) => /^(table of )?contents$|^index$/i.test(l.s)) || (ocr && lines.filter((l) => /^(\d{1,3} )?\d+\.\d+\s/.test(l.s)).length > Math.max(8, lines.length * 0.6))) return; // OCR puts each page number on its title's row
    // A paragraph may run on from the previous page, so the gap test only applies within a page.
    let top = true;
    const before = out.length;
    for (const l of lines) {
      let s = decode(l.s).replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2013\u2014]/g, "-").replace(/\u2026/g, "...");
      if (seen.get(key(l.s)) > pages.length * 0.3 || /^(\d+\s*)?\|?\s*P a g e\b|^\d+$/.test(s)) continue;
      const words = s.split(" ").length;
      const numbered = /^\d+(\.\d+)*\.?\s+[A-Z]/.test(s) && !/[.:;,]$/.test(s) && words <= 14;
      const big = l.h >= body + 2 && words <= 14 && !/[.,;]$/.test(s);
      const caps = capsHeadings && /^[A-Z][^a-z\d]*$/.test(s) && words <= 10 && /[A-Z]{2}.*[A-Z]{3}|[A-Z]{5}/.test(s) && !/[.:=]$/.test(s);
      const depth = (s.match(/^\d+(?:\.\d+)*/)?.[0].replace(/\.0$/, "").split(".").length) ?? 1;
      if ((numbered && (depth > 1 || big || /^\d+\.0\s/.test(s))) || big || caps) {
        s = s.replace(/^(\d+(?:\.\d+)*)\.(\s)/, "$1$2");
        const level = depth > 1 ? 3 : 2;
        // A heading that wraps onto a second line at the same size continues it.
        if (prevHeading && last === prevHeading && Math.abs(prevHeading.h - l.h) < 1 && !numbered) { if (!skip) out[out.length - 2] += " " + s; continue; }
        if (skip && level <= skip) skip = 0;
        if (DROP_SECTION.test(s.replace(/^[\d.]+\s*/, ""))) { skip = level; continue; }
        if (!skip) out.push("", `${"#".repeat(level)} ${s}`, "");
        prevHeading = last = l;
        continue;
      }
      if (skip) continue;
      const bullet = /^([\u2022\u25aa\u25cf\u25e6\u2023\u2043\u2705\u274c\uf0b7\uf0a7\uf0d8\uf076\uf0fc-]|o\s)\s*/u.test(s);
      const marker = /^(\(?(?:[a-z]|[ivx]+)[.)]|\(?\d{1,2}\)|\d{1,2}\.)\s/i.test(s);
      if (bullet) s = "- " + s.replace(/^\S\s*/, "");
      else if (marker) s = "- " + s;
      const gap = !top && last.y - l.y > lineGap * 1.4;
      top = false;
      if (!bullet && !marker && last && last !== prevHeading && !gap && out.at(-1)) out[out.length - 1] += " " + s;
      else { if (!/^- /.test(s) || !/^- /.test(out.at(-1) ?? "")) out.push(""); out.push(s); }
      last = l;
    }
    if (out.length > before) kept++;
  });
  console.log(`  PDF: kept text from ${kept} of ${pages.length} pages`);
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
}

function readOld(path) {
  if (!existsSync(path)) return null;
  const raw = readFileSync(path, "utf8");
  const end = raw.indexOf("\n---\n", 4);
  const fm = Object.fromEntries(raw.slice(4, end).split("\n").map((l) => [l.slice(0, l.indexOf(":")), l.slice(l.indexOf(":") + 1).trim()]));
  return { hash: fm.hash, body: raw.slice(end + 5) };
}

const args = process.argv.slice(2);
const only = args.includes("--only") ? args[args.indexOf("--only") + 1] : null;
const sources = JSON.parse(readFileSync(new URL("sources.json", KB), "utf8")).filter((s) => !only || s.id === only);
if (only && !sources.length) throw new Error(`No source with id ${only}`);
mkdirSync(PAGES, { recursive: true });
const today = new Date().toISOString().slice(0, 10);
const report = { ranOn: today, changed: [], unchanged: [], missing: [], added: [] };

for (const src of sources) {
  const path = new URL(`${src.id}.md`, PAGES);
  const old = readOld(path);
  const miss = (reason) => { report.missing.push({ id: src.id, reason }); console.warn(`missing ${src.id}: ${reason}`); };
  try {
    if (src.ocr && process.platform !== "darwin") { miss("OCR source: run kb:fetch on a Mac to refresh it"); continue; }
    if (!(await allowed(src.url))) { miss("disallowed by robots.txt"); continue; }
    const res = await get(src.url);
    if (res.redirected && /ac\.xmu\.edu\.my|\/user\/login|login/i.test(res.url)) { miss(`redirected to login ${res.url}`); continue; }
    if (res.status !== 200) { miss(`HTTP ${res.status}`); continue; }
    let title, body;
    if (src.type === "pdf") {
      const data = new Uint8Array(await res.arrayBuffer());
      const md = src.ocr ? ocrToMarkdown(data) : await pdfToMarkdown(data);
      if (!md) { miss("image-only PDF, no text layer: set \"ocr\": true in sources.json"); continue; }
      title = src.title;
      // Privacy: a staff name before a phone number becomes "Staff line"; the register's "replace" pairs fix the rest by hand.
      body = md.replace(PERSON_MAILBOX, "$1").replace(/\b(?:Mr|Ms|Mrs|Mdm|Miss|Dr|Prof)\.? (?:[A-Z][\w'-]* ?){1,4}[,:]\s*(?=\+?\d)/g, "Staff line: ");
      for (const [from, to] of src.replace ?? []) body = body.replaceAll(from, to);
    } else ({ title, body } = extract(await res.text(), src.owner));
    if (old && body.length < old.body.length * 0.3) { miss(`body shrank to ${body.length} from ${old.body.length} characters`); continue; }
    const hash = sha(body);
    if (old && old.hash === hash) { report.unchanged.push(src.id); continue; }
    const fm = ["---", `id: ${src.id}`, `title: ${title}`, `url: ${src.url}`, `scope: ${src.scope}`, `owner: ${src.owner}`, `office: ${src.office ?? ""}`, `fetchedOn: ${today}`, `hash: ${hash}`, "---", ""].join("\n");
    writeFileSync(path, fm + body);
    report[old ? "changed" : "added"].push(src.id);
  } catch (err) {
    miss(`fetch failed: ${err.message}`);
  }
}

if (!only) writeFileSync(new URL("fetch-report.json", KB), JSON.stringify(report, null, 2) + "\n");
console.log(`kb:fetch ${today}: ${report.added.length} added, ${report.changed.length} changed, ${report.unchanged.length} unchanged, ${report.missing.length} missing`);
