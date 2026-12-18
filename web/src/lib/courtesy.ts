/** Drops a greeting or thanks that only opens a question ("Thanks, ...", "Hi! ..."). A message that is only thanks is left alone. */
export function withoutLeadingCourtesy(raw: string): string {
  const rest = raw.replace(/^\s*(?:(?:thanks|thank you|thx|ty|ok(?:ay)?|cool|great|nice|hi|hey|hello)(?: (?:so|again|compass))?\s*[,.!]+\s*)+/i, "");
  return rest.trim().length >= 8 && rest !== raw ? rest.trim() : raw;
}
