import { DEPARTMENTS, type Department } from "./data/life.ts";
import { STUDENT } from "./data/academics.ts";

export type Tone = "formal" | "brief";
export type Draft = { to: Department; subject: string; body: string; tone: Tone };

export function routeDepartment(text: string): { dept: Department; score: number; confidence: number }[] {
  const t = text.toLowerCase();
  const scored = DEPARTMENTS.map((d) => {
    let score = 0;
    for (const k of d.keywords) if (new RegExp(`(^|[^a-z])${k.replace(/[-/\\^$*+?.()|[\]{}]/g, "\\$&")}([^a-z]|$)`).test(t)) score += k.includes(" ") ? 3 : 2;
    const short = d.name.toLowerCase().replace(/ office| unit| centre| services/g, "");
    if (t.includes(short)) score += 6;
    return { dept: d, score };
  }).filter((x) => x.score > 0).sort((a, b) => b.score - a.score);
  const total = scored.reduce((a, b) => a + b.score, 0) || 1;
  return scored.map((s) => ({ ...s, confidence: s.score / total }));
}

/** Pull the "what I need" part out of a prompt like "Draft an email to Finance about my fee instalment". */
export function extractNeed(text: string): string {
  const cleaned = text
    .replace(/^\s*(please\s+)?(can you\s+)?(help me\s+)?(draft|write|compose|prepare)\s+(me\s+)?(an?\s+)?(e-?mail|message|letter)?\s*/i, "")
    .replace(/^(to|for)\s+(the\s+)?[\w&' -]{2,40}?\s+(about|regarding|on|for|asking|to ask|to say|that)\s+/i, "")
    .replace(/^(about|regarding|on)\s+/i, "")
    .trim();
  const out = cleaned || text.trim();
  return out.charAt(0).toLowerCase() + out.slice(1);
}

const sentence = (s: string) => {
  const t = s.trim().replace(/[.?!\s]+$/, "");
  return t ? t.charAt(0).toUpperCase() + t.slice(1) + (s.trim().endsWith("?") ? "?" : ".") : "";
};

/** `name` is passed by the server, which cannot read the name saved in the browser. */
export function composeEmail(dept: Department, need: string, tone: Tone = "formal", name: string = STUDENT.name): Draft {
  const [topic, ...details] = need.trim().split(/\n+/);
  const shortTopic = topic.length > 72 ? topic.slice(0, 69).replace(/\s+\S*$/, "") + "…" : topic;
  const subject = `Enquiry: ${shortTopic.charAt(0).toUpperCase() + shortTopic.slice(1)} (${STUDENT.id})`;
  const intro = `My name is ${name} (${STUDENT.id}), a ${STUDENT.programme} student.`;
  // Preserve the specific request rather than inventing department-specific questions.
  const message = /^(i\b|could\b|can\b|would\b|please\b|what\b|when\b|how\b|is\b|are\b)/i.test(topic)
    ? sentence(topic)
    : /^(?:a |the )?receipt\b/i.test(topic)
      ? "Could you please provide " + topic.replace(/[.!?]+$/, "") + "?"
      : /^(request|ask|confirm|check|clarify|enquire|apply|report|book|cancel)\b/i.test(topic)
      ? sentence("I would like to " + topic)
      : sentence("I am writing regarding " + topic);
  const content = [message, ...details.map(sentence)].join("\n");
  const body = tone === "formal"
    ? `Dear ${dept.name} team,\n\n${intro}\n\n${content}\n\nThank you for your help.\n\nKind regards,\n${name}\n${STUDENT.id}, ${STUDENT.programme}`
    : `Hi ${dept.name} team,\n\n${content}\n\nThank you,\n${name} (${STUDENT.id})`;
  return { to: dept, subject, body, tone };
}

/** A short, polite question to one lecturer. It is only a draft: Compass never sends email. */
export function composeLecturerEmail(name: string, address: string, question: string): Draft {
  const person: Department = { id: "lecturer", name, email: address, handles: "Course questions", keywords: [] };
  const first = name.replace(/\s*\(demo\)\s*$/i, "").trim();
  const body = `Dear ${first},\n\nI hope you are well. I am ${STUDENT.name} (${STUDENT.id}), in your class this semester.\n\n${sentence(question)} Could you please confirm the exact details when you have a moment?\n\nThank you.\n\nKind regards,\n${STUDENT.name}\n${STUDENT.id}, ${STUDENT.programme}`;
  return { to: person, subject: `Question about your recent message (${STUDENT.id})`, body, tone: "formal" };
}

export function mailtoHref(d: Draft) {
  if (!DEPARTMENTS.some(office => office.email === d.to.email) && !/^[a-z0-9._+-]+@demo\.invalid$/i.test(d.to.email)) return undefined;
  return `mailto:${d.to.email}?subject=${encodeURIComponent(d.subject)}&body=${encodeURIComponent(d.body)}`;
}
