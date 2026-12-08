// Best effort only: these patterns catch the obvious cases (a student ID, a personal mobile number, a personal
// email, a named testimonial, text from a signed-in page). A person still reviews every fetched page.

// A mailbox is treated as an office one when its local part contains one of these words (sece.info,
// studentaccommodation, scds.office). Anything else, such as tan.weiming, is treated as personal.
const ROLE_WORDS = /info|admission|sfsac|enquir|inquir|helpdesk|support|librar|finance|accommodation|aao|office|registry|security|affairs|centre|counsel|career|exam|^(?:eca|eled|it|xmum\.omd|xmumac)$/;
// XMUM publishes some office hotlines on mobile numbers, so a line that names a hotline or helpline is allowed, and so
// is a handbook's list of clinics, the pool lifeguard and the laundry vendor. The security and lost-key lines also
// appear without the word "hotline" (in a sentence, or alone in a table cell), so those two numbers are allowed by digits.
const HOTLINE = /hotline|helpline|lifeguard|clinic|klinik|happy wash/i;
const PUBLISHED_MOBILES = ["0193489999", "0139176801"];
const SIGNED_IN_PAGE_TEXT = ["Account Status", "AskA - XMUM", "Dashboard.html", "xmumeservice"];

export function scanChunk(text: string): string[] {
  const reasons: string[] = [];
  // Letters then 7 to 10 digits, such as CYS2404000. Course codes like CST1101 have only 4 digits.
  if (/\b[A-Z]{2,5}-?\d{7,10}\b/.test(text)) reasons.push("student ID pattern");
  for (const line of text.split("\n")) {
    if (HOTLINE.test(line) || PUBLISHED_MOBILES.some((n) => line.replace(/\D/g, "").includes(n))) continue;
    // Malaysian mobiles are 01x or +60 1x; office landlines (03, +603) are not.
    if (/(?<![\d+])(?:\+?60[\s-]?1\d|01\d)[\s-]?\d{3,4}[\s-]?\d{4}(?!\d)/.test(line)) reasons.push("personal mobile number");
    for (const [, local] of line.matchAll(/([a-z0-9._%+-]+)@[a-z0-9.-]+\.[a-z]{2,}/gi)) {
      if (!ROLE_WORDS.test(local.toLowerCase())) reasons.push(`personal email ${local}@...`);
    }
  }
  const name = String.raw`[A-Z][a-z]+(?: [A-Z][a-z]+)+`;
  // "Viva voce" is the thesis examination, not a person's viva; a bracket ends the phrase ("Series (GTD): ... alumni").
  const word = String.raw`\b(?:[Tt]estimonial|[Aa]lumn(?:i|us|a)|[Vv]iva(?! [Vv]oce))\b`;
  if (new RegExp(`${word}[^.()\\n]{0,40}${name}|${name}[^.()\\n]{0,40}${word}`).test(text)) reasons.push("testimonial, alumni or viva next to a name");
  for (const s of SIGNED_IN_PAGE_TEXT) if (text.toLowerCase().includes(s.toLowerCase())) reasons.push(`signed-in page text "${s}"`);
  return reasons;
}
