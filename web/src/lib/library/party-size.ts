import { LIBRARY_ROOMS } from "./rooms.ts";

export const MAX_PARTY = Math.max(...LIBRARY_ROOMS.map(r => r.capacity));
export const PARTY_ERROR = "Enter a whole number from 1 to " + MAX_PARTY + " for the number of people.";
export function validParty(value: string | number) {
  return /^\d+$/.test(String(value)) && Number(value) >= 1 && Number(value) <= MAX_PARTY;
}
export const asksParty = (text: string) => /\b(people|persons?|participants?|attendees|students|group size|party size|headcount|seats?|pax|how many of you|how many will|how many are)\b|人数|几人|几位/i.test(text);

export function explicitParty(text: string): string | undefined {
  for (const line of text.split("\n")) {
    const split = line.search(/:\s+/);
    if (split > 0 && asksParty(line.slice(0, split)) && !line.startsWith("Original request:")) {
      const answer = line.slice(split + 1).trim();
      if (/^[+.\d-]/.test(answer)) return answer;
    }
  }
  return text.match(/(?:^|\s)([+-]?(?:\d*\.)?\d+)\s*(?:people|persons?|pax|of us|students?|friends|members)\b/i)?.[1]
    ?? text.match(/\b(?:for|group of|party of)\s+([+-]?(?:\d*\.)?\d+)\b(?![:.]?\d|\s*(?:am|pm|hours?|minutes?|days?|nov|dec)\b)/i)?.[1];
}
