import { CLUBS, type Club } from "./data/life.ts";
import type { ClassSession } from "./data/academics.ts";
import { clubClashes, type ClubClash } from "./club-clash.ts";

export type ClubParticipationStatus = "saved-interest" | "waitlisted" | "confirmed";

export type MyClubEntry = {
  id: string;
  name: string;
  category: Club["category"];
  meets: string;
  room?: string;
  recruiting: boolean;
  status: ClubParticipationStatus;
  statusLabel: string;
};

export type MyClubsResult = {
  savedInterests: MyClubEntry[];
  waitlisted: MyClubEntry[];
  confirmedMemberships: MyClubEntry[];
  items: MyClubEntry[];
  totalSaved: number;
  disclaimer: string;
  message: string;
};

const CLUB_BY_ID = new Map(CLUBS.map((club) => [club.id, club]));

/** Validate browser-stored club IDs against the demo club catalogue. */
export function sanitizeJoinedClubs(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== "string") continue;
    const id = item.trim();
    if (!CLUB_BY_ID.has(id) || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
    if (out.length >= 30) break;
  }
  return out;
}

/**
 * Identify questions about the student's existing club memberships, saved interests, or waitlists.
 * Excludes club discovery/recommendations, club event booking applications, and dashboard layout commands.
 */
export function isMyClubsQuery(text: string): boolean {
  const t = text.toLowerCase().replace(/\s+/g, " ").trim();
  if (!t) return false;
  if (/\b(widgets?|dashboard|home ?screen|layout|hide|reorder|pin)\b/.test(t)) return false;
  if (/\b(event application|chairs?|tables?|speakers?|megaphones?|walkie|classrooms?)\b/.test(t)) return false;
  if (/\b(which|what)\s+(?:clubs?|societ(?:y|ies))\s+(?:fit|fits|match|matches|should i|can i|could i|to join|are recruiting|are open)\b/.test(t)) return false;
  if (/\b(recommend|suggest|match me|i like|i enjoy)\b/.test(t) && /\b(clubs?|societ(?:y|ies))\b/.test(t)) return false;

  if (/\b(what|which)\b.*\b(clubs?|societ(?:y|ies))\b.*\b(?:i|i've|i have|am i|did i)\b.*\b(join|joined|in|belong|saved|signed up|waitlist|waitlisted)\b/.test(t)) {
    return true;
  }
  if (/\b(?:my|your)\s+(?:joined\s+|saved\s+|current\s+)?(?:clubs?|societ(?:y|ies)|club memberships?|club waitlists?)\b/.test(t)) {
    return true;
  }
  if (/\b(?:clubs?|societ(?:y|ies))\s+(?:that\s+)?i\s+(?:have\s+)?(?:join|joined|saved|belong to|signed up for|followed)\b/.test(t)) {
    return true;
  }
  if (/\b(?:am i|have i|did i|do i)\b.*\b(?:join(?:ed)?|belong to|in|on)\b.*\b(?:any\s+)?(?:clubs?|societ(?:y|ies)|club waitlist)\b/.test(t)) {
    return true;
  }
  return false;
}

/** Read-only classification of browser-saved club actions. Never fabricates official membership records. */
export function getMyClubs(joinedIds: readonly string[]): MyClubsResult {
  const validIds = sanitizeJoinedClubs(joinedIds);
  const savedInterests: MyClubEntry[] = [];
  const waitlisted: MyClubEntry[] = [];

  for (const id of validIds) {
    const club = CLUB_BY_ID.get(id);
    if (!club) continue;
    const isWaitlist = !club.recruiting;
    const entry: MyClubEntry = {
      id: club.id,
      name: club.name,
      category: club.category,
      meets: club.meets,
      ...(club.room ? { room: club.room } : {}),
      recruiting: club.recruiting,
      status: isWaitlist ? "waitlisted" : "saved-interest",
      statusLabel: isWaitlist ? "Waitlisted (browser)" : "Interest saved (browser)",
    };
    if (isWaitlist) waitlisted.push(entry);
    else savedInterests.push(entry);
  }

  const items = [...savedInterests, ...waitlisted];
  const disclaimer =
    "Saved in this browser only. Compass does not connect to an official XMUM club membership registry, so no official membership is verified.";

  let message: string;
  if (items.length === 0) {
    message =
      "You have no saved club interests or waitlists in this browser yet. Compass does not connect to an official XMUM club membership registry, so it cannot verify official club memberships. Open Clubs to register interest or join a waitlist.";
  } else {
    const parts: string[] = [];
    if (savedInterests.length > 0) {
      parts.push(
        `Saved club interest (${savedInterests.length}): ${savedInterests.map((c) => `${c.name} (${c.meets})`).join(", ")}`,
      );
    }
    if (waitlisted.length > 0) {
      parts.push(
        `Waitlisted (${waitlisted.length}): ${waitlisted.map((c) => `${c.name}, ${c.meets}`).join(", ")}`,
      );
    }
    message = `${parts.join(". ")}. Confirmed official memberships: 0 verified (this browser only stores saved interests and waitlists; no official club membership system is connected).`;
  }

  return {
    savedInterests,
    waitlisted,
    confirmedMemberships: [],
    items,
    totalSaved: items.length,
    disclaimer,
    message,
  };
}

const CLUB_STOPWORDS = new Set([
  "club", "clubs", "society", "societies", "like", "which", "that", "what", "with",
  "want", "join", "fit", "fits", "match", "matches", "recommend", "suggest", "about",
  "any", "are", "can", "could", "should", "for", "and", "the", "you", "your",
  "find", "looking", "interested", "enjoy", "love", "into", "good", "best",
]);

export type FindClubsResult = {
  clubs: Club[];
  matched: boolean;
  clashes: ClubClash[];
  totalCatalogCount: number;
};

/**
 * Match recruiting clubs in the demo catalogue against a student's interests and check
 * whether their weekly meeting times overlap any non-cancelled class session.
 */
export function findClubs(query: string, classes: readonly ClassSession[] = []): FindClubsResult {
  const words = query
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 2 && !CLUB_STOPWORDS.has(w));

  const recruiting = CLUBS.filter((c) => c.recruiting);
  const scored = recruiting.map((c) => {
    let score = 0;
    const name = c.name.toLowerCase();
    const category = c.category.toLowerCase();
    const blurb = c.blurb.toLowerCase();
    for (const w of words) {
      if (c.tags.some((tag) => tag === w || (w.length >= 4 && (tag.startsWith(w) || w.startsWith(tag))))) {
        score += 2;
      } else if (w.length >= 3 && (name.includes(w) || category.includes(w))) {
        score += 1;
      } else if (w.length >= 4 && blurb.includes(w)) {
        score += 1;
      }
    }
    return { c, score };
  });

  const top = scored
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || b.c.members - a.c.members)
    .slice(0, 3);
  const matched = top.length > 0;
  const clubs = (matched ? top : scored.sort((a, b) => b.c.members - a.c.members).slice(0, 3)).map((x) => x.c);
  const clashes = clubClashes(clubs, classes);

  return {
    clubs,
    matched,
    clashes,
    totalCatalogCount: CLUBS.length,
  };
}
