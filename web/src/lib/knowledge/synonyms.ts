import { stem } from "./tokenize.ts";

// Applied to query terms only, so the index stays the plain page text. "it" (information technology) is left
// out because it is also a stopword and would match almost every page.
const GROUPS = [
  "fee tuition",
  "hostel accommodation dorm residence room",
  "apply application admission enrol",
  "requirement entry eligibility qualification",
  "programme program course degree",
  "computing computer",
  "ai artificial intelligence",
  "helpdesk help support aska",
  "foundation preuniversity",
  // The handbooks write "examination" and "Ph.D." (tokenized as "ph").
  "exam examination",
  "phd ph doctoral",
  // "How long" questions: the handbooks give a "duration of study".
  "long duration",
].map((group) => group.split(" ").map(stem));

export function expand(term: string): string[] {
  return GROUPS.find((group) => group.includes(term)) ?? [term];
}
