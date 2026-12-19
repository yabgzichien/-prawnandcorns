/** A public network setup page is not evidence for a credential or private contact. */
export function privateLookup(query: string) {
  if (/\bwi[ -]?fi\b/i.test(query) && /\b(pass ?word|passcode|passphrase|security key)\b/i.test(query)) return "wifi";
  if (/\b(lecturer|teacher|professor|tutor)\b/i.test(query) && /\b(personal|private|mobile|cell)\b/i.test(query) && /\b(phone|number|contact|email)\b/i.test(query)) return "contact";
  return null;
}

export const handbookQuestion = (q: string) =>
  Boolean(privateLookup(q)) || /\b(?:exam(?:ination)? (?:hall|room|venue).*(?:bring|items?|permitted|allowed)|(?:bring|items?|permitted|allowed).*exam(?:ination)? (?:hall|room|venue)|defer(?:ment)? (?:of |my |your |our )?stud(?:y|ies)|which school offers?\b)/i.test(q);
