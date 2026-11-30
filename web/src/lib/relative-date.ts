import { DEMO_NOW } from "./time.ts";

const DAY_MS = 86_400_000;
const MY_OFFSET_MS = 8 * 3_600_000;

export const DEMO_TODAY = toYmd(DEMO_NOW.getTime());
export const DEMO_CLOCK_CONTEXT = "Monday 23 November 2026, 13:20 Malaysia time (2026-11-23)";

export type RelativeDateOptions = {
  /** Roll a month/day date without an explicit year forward by 1 year if it is already before today. */
  rollPastMonthDay?: boolean;
  /** Treat "later" / "later today" / "later this evening" as today (default true). */
  includeLaterAsToday?: boolean;
  /** If a bare weekday matches today's weekday, return next week (+7d) instead of today. */
  bareSameWeekdayNextWeek?: boolean;
  /** If true, "next <weekday>" adds 7 days beyond the upcoming occurrence within this week (used by events planner). */
  nextWeekdayAlwaysNextWeek?: boolean;
};

export type RelativeDateResolution = {
  date: string;
  isRelative: boolean;
  rolledYear: boolean;
  phrase: string;
};

const MONTH_INDEX: Record<string, number> = {
  jan: 0, january: 0,
  feb: 1, february: 1,
  mar: 2, march: 2,
  apr: 3, april: 3,
  may: 4,
  jun: 5, june: 5,
  jul: 6, july: 6,
  aug: 7, august: 7,
  sep: 8, sept: 8, september: 8,
  oct: 9, october: 9,
  nov: 10, november: 10,
  dec: 11, december: 11,
};

const WEEKDAY_INDEX: Record<string, number> = {
  sun: 0, sunday: 0,
  mon: 1, monday: 1,
  tue: 2, tues: 2, tuesday: 2,
  wed: 3, wednesday: 3,
  thu: 4, thur: 4, thurs: 4, thursday: 4,
  fri: 5, friday: 5,
  sat: 6, saturday: 6,
};

const MONTH_PAT = "january|jan|february|feb|march|mar|april|apr|may|june|jun|july|jul|august|aug|september|sept|sep|october|oct|november|nov|december|dec";
const WEEKDAY_PAT = "sunday|monday|tuesday|wednesday|thursday|friday|saturday|sun|mon|tues|tue|wed|thurs|thur|thu|fri|sat";

function toYmd(ms: number): string {
  return new Date(ms + MY_OFFSET_MS).toISOString().slice(0, 10);
}

function isValidIsoDate(iso: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const ms = Date.parse(`${iso}T12:00:00+08:00`);
  return Number.isFinite(ms) && toYmd(ms) === iso;
}

function validYmd(year: number, monthIdx: number, day: number): string | undefined {
  if (!Number.isInteger(year) || year < 2000 || year > 2100 || monthIdx < 0 || monthIdx > 11 || day < 1 || day > 31) {
    return undefined;
  }
  const iso = `${year}-${String(monthIdx + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  return isValidIsoDate(iso) ? iso : undefined;
}

/**
 * Resolve explicit or relative calendar date references anchored strictly to `now` (defaults to DEMO_NOW in UTC+8).
 * Never uses the browser or OS wall clock.
 */
export function parseRelativeDate(
  text: string,
  now: Date = DEMO_NOW,
  options: RelativeDateOptions = {},
): RelativeDateResolution | null {
  const raw = text.trim();
  if (!raw) return null;

  const today = toYmd(now.getTime());
  const todayNoonMs = Date.parse(`${today}T12:00:00+08:00`);
  const defaultYear = Number(today.slice(0, 4));
  const t = raw.toLowerCase();

  // 1. Explicit ISO YYYY-MM-DD
  const iso = t.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
  if (iso && isValidIsoDate(iso[1])) {
    return { date: iso[1], isRelative: false, rolledYear: false, phrase: iso[1] };
  }

  // 2. Named month dates: "27 Nov", "10 December 2026", "4th of Dec", "Nov 27"
  const dmy = t.match(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(${MONTH_PAT})(?:,?\\s+(\\d{4}))?\\b`));
  if (dmy) {
    const explicitYear = dmy[3] ? Number(dmy[3]) : undefined;
    let resolved = validYmd(explicitYear ?? defaultYear, MONTH_INDEX[dmy[2]], Number(dmy[1]));
    if (!resolved) return null;
    let rolledYear = false;
    if (!explicitYear && options.rollPastMonthDay && resolved < today) {
      const nextYear = validYmd(defaultYear + 1, MONTH_INDEX[dmy[2]], Number(dmy[1]));
      if (nextYear) {
        resolved = nextYear;
        rolledYear = true;
      }
    }
    return { date: resolved, isRelative: false, rolledYear, phrase: dmy[0] };
  }

  const mdy = t.match(new RegExp(`\\b(${MONTH_PAT})\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?\\b`));
  if (mdy) {
    const explicitYear = mdy[3] ? Number(mdy[3]) : undefined;
    let resolved = validYmd(explicitYear ?? defaultYear, MONTH_INDEX[mdy[1]], Number(mdy[2]));
    if (!resolved) return null;
    let rolledYear = false;
    if (!explicitYear && options.rollPastMonthDay && resolved < today) {
      const nextYear = validYmd(defaultYear + 1, MONTH_INDEX[mdy[1]], Number(mdy[2]));
      if (nextYear) {
        resolved = nextYear;
        rolledYear = true;
      }
    }
    return { date: resolved, isRelative: false, rolledYear, phrase: mdy[0] };
  }

  // 3. Slash dates DD/MM(/YYYY)
  const slash = t.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/);
  if (slash) {
    const rawYear = slash[3] ? (slash[3].length === 2 ? 2000 + Number(slash[3]) : Number(slash[3])) : undefined;
    let resolved = validYmd(rawYear ?? defaultYear, Number(slash[2]) - 1, Number(slash[1]));
    if (!resolved) return null;
    let rolledYear = false;
    if (!rawYear && options.rollPastMonthDay && resolved < today) {
      const nextYear = validYmd(defaultYear + 1, Number(slash[2]) - 1, Number(slash[1]));
      if (nextYear) {
        resolved = nextYear;
        rolledYear = true;
      }
    }
    return { date: resolved, isRelative: false, rolledYear, phrase: slash[0] };
  }

  // 4. Relative multi-day & day offsets anchored to DEMO_NOW
  if (/\bday before yesterday\b/.test(t)) {
    return { date: toYmd(todayNoonMs - 2 * DAY_MS), isRelative: true, rolledYear: false, phrase: "day before yesterday" };
  }
  if (/\byesterday\b/.test(t)) {
    return { date: toYmd(todayNoonMs - DAY_MS), isRelative: true, rolledYear: false, phrase: "yesterday" };
  }
  if (/\bday after tomorrow\b/.test(t)) {
    return { date: toYmd(todayNoonMs + 2 * DAY_MS), isRelative: true, rolledYear: false, phrase: "day after tomorrow" };
  }
  if (/\btomorrow\b/.test(t)) {
    return { date: toYmd(todayNoonMs + DAY_MS), isRelative: true, rolledYear: false, phrase: "tomorrow" };
  }

  // 5. Same-day phrases ("today", "tonight", "this evening", "later", "later today")
  const includeLater = options.includeLaterAsToday !== false;
  const sameDay = t.match(/\b(today|tonight|this (?:morning|afternoon|evening|night))\b/);
  if (sameDay) {
    return { date: today, isRelative: true, rolledYear: false, phrase: sameDay[1] };
  }
  if (includeLater) {
    const laterToday = t.match(/\b(later today|later tonight|later this (?:morning|afternoon|evening|night))\b/);
    if (laterToday) {
      return { date: today, isRelative: true, rolledYear: false, phrase: laterToday[1] };
    }
    if (/\blater\b(?!\s+(?:this\s+week|in\s+the\s+week|next\s+week|this\s+month|next\s+month|this\s+year|next\s+year))/.test(t)) {
      return { date: today, isRelative: true, rolledYear: false, phrase: "later" };
    }
  }

  // 6. Named weekdays with optional last/past/previous/this/next/coming qualifier
  const wdMatch = t.match(new RegExp(`\\b(?:(last|past|previous|next|coming|this)\\s+(?:week\\s+)?)?(${WEEKDAY_PAT})\\b`));
  if (wdMatch) {
    const qualifier = wdMatch[1];
    const targetDow = WEEKDAY_INDEX[wdMatch[2]];
    const todayDow = new Date(todayNoonMs).getUTCDay();
    if (qualifier === "last" || qualifier === "past" || qualifier === "previous") {
      const back = ((todayDow - targetDow + 7) % 7) || 7;
      return { date: toYmd(todayNoonMs - back * DAY_MS), isRelative: true, rolledYear: false, phrase: wdMatch[0] };
    }
    if (qualifier === "next") {
      let ahead = (targetDow - todayDow + 7) % 7;
      if (ahead === 0) ahead = 7;
      if (options.nextWeekdayAlwaysNextWeek && ahead < 7) ahead += 7;
      return { date: toYmd(todayNoonMs + ahead * DAY_MS), isRelative: true, rolledYear: false, phrase: wdMatch[0] };
    }
    let delta = (targetDow - todayDow + 7) % 7;
    if (delta === 0 && qualifier !== "this" && options.bareSameWeekdayNextWeek) {
      delta = 7;
    }
    return { date: toYmd(todayNoonMs + delta * DAY_MS), isRelative: true, rolledYear: false, phrase: wdMatch[0] };
  }

  return null;
}

/** True only when the text contains a clear clock time (never guesses times for "later" or "evening"). */
export function hasExplicitClockTime(text: string): boolean {
  const t = text.toLowerCase();
  return (
    /\b\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm)\b/.test(t) ||
    /\b(?:[01]?\d|2[0-3]):[0-5]\d\b/.test(t) ||
    /\b(?:noon|midnight)\b/.test(t) ||
    /\bat\s+\d{1,2}\b/.test(t)
  );
}
