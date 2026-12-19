import type { KnowledgeChunk, KnowledgeDoc } from "./types.ts";

const MIN_WORDS = 80;
const MAX_WORDS = 250;

/** Reads the `key: value` lines between the opening and closing `---`. */
export function parseFrontMatter(raw: string): { meta: Record<string, string>; body: string } {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(raw);
  if (!match) return { meta: {}, body: raw };
  const meta: Record<string, string> = {};
  for (const line of match[1].split(/\r?\n/)) {
    const i = line.indexOf(":");
    if (i > 0) meta[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  return { meta, body: raw.slice(match[0].length) };
}

const wordCount = (text: string) => text.split(/\s+/).filter(Boolean).length;

type Piece = { section: string; text: string };

/**
 * Splits a page by heading into chunks of about 80 to 250 words. Long sections split on paragraph boundaries;
 * small pieces join a neighbour, keeping the heading as a line so its words stay searchable. Each chunk text
 * starts with "<title> > <heading path>" so a chunk read alone still says where it came from.
 */
export function chunkPage(doc: KnowledgeDoc, body: string): KnowledgeChunk[] {
  const sections: { path: string[]; paragraphs: string[] }[] = [{ path: [], paragraphs: [] }];
  let path: string[] = [];
  let paragraph: string[] = [];
  const endParagraph = () => {
    if (paragraph.length) sections.at(-1)!.paragraphs.push(paragraph.join("\n"));
    paragraph = [];
  };
  for (const line of body.split(/\r?\n/)) {
    const heading = /^(#{1,6})\s+(.*)$/.exec(line);
    if (heading) {
      endParagraph();
      // Level 1 is the page title, already in the prefix.
      const level = heading[1].length;
      path = level === 1 ? [] : [...path.slice(0, level - 2), heading[2].trim()];
      sections.push({ path, paragraphs: [] });
    } else if (line.trim()) paragraph.push(line.trim());
    else endParagraph();
  }
  endParagraph();

  const pieces: Piece[] = [];
  for (const { path, paragraphs } of sections) {
    const section = path.join(" > ");
    let current: string[] = [];
    for (const p of paragraphs) {
      if (current.length && wordCount([...current, p].join(" ")) > MAX_WORDS) {
        pieces.push({ section, text: current.join("\n\n") });
        current = [];
      }
      current.push(p);
    }
    if (current.length) pieces.push({ section, text: current.join("\n\n") });
  }

  const merged: Piece[] = [];
  for (const piece of pieces) {
    const last = merged.at(-1);
    const small = last && (wordCount(piece.text) < MIN_WORDS || wordCount(last.text) < MIN_WORDS);
    if (!last || !small || wordCount(last.text) + wordCount(piece.text) > MAX_WORDS) {
      merged.push({ ...piece });
      continue;
    }
    const lastLabel = last.section.split(" > ").at(-1);
    const pieceLabel = piece.section.split(" > ").at(-1);
    if (piece.section === last.section) last.text += `\n\n${piece.text}`;
    // The bigger piece names the section, so a citation points where most of the text is.
    else if (wordCount(piece.text) > wordCount(last.text)) {
      last.text = `${lastLabel ? `${lastLabel}\n` : ""}${last.text}\n\n${pieceLabel}\n${piece.text}`;
      last.section = piece.section;
    } else last.text += `\n\n${pieceLabel}\n${piece.text}`;
  }

  // Only for bare titles: naming the owner on every passage made words like "school" too common to rank on.
  const heading = doc.owner && doc.title.split(/\s+/).length <= 3 && !doc.title.toLowerCase().includes(doc.owner.toLowerCase()) ? `${doc.owner}: ${doc.title}` : doc.title;
  return merged.map((piece, n) => ({
    id: `${doc.id}#${n}`,
    docId: doc.id,
    section: piece.section,
    text: `${heading}${piece.section ? ` > ${piece.section}` : ""}\n${piece.text}`,
  }));
}
