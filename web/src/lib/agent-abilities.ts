/**
 * What Compass can do, in the words the assistant panel shows. Each example is a prompt that really works:
 * tests/agent-abilities.test.ts runs every one through the same readers the agent routes with.
 */
export type AbilityId = "plan" | "check" | "add" | "review";

export type Ability = {
  id: AbilityId;
  title: string;
  /** One sentence on what the student gets. */
  promise: string;
  /** What to say. Tapping the card sends exactly this. */
  prompt: string;
};

export const ABILITIES: readonly Ability[] = [
  { id: "plan", title: "Find time for a task", promise: "Give me a task and a deadline. I place the work around your classes and keep your routine free.", prompt: "I need to finish my part of the group presentation slides by Thursday. When should I work on it?" },
  { id: "check", title: "Check before you commit", promise: "Ask if you should take something on. I show what it does to your week, with the numbers.", prompt: "Is it a good idea for me to join the committee for Robotics Night on 24 December? Will it clash with my assignments?" },
  { id: "add", title: "Add to your calendar", promise: "Tell me what you have on. I check it against everything else and offer free times if it clashes.", prompt: "I have a meeting this Thursday from 3pm to 5pm" },
  { id: "review", title: "Review what changed", promise: "I read your connected systems, spot clashes with your plan and propose fixes for you to approve.", prompt: "Review my latest campus updates" },
];

export const AGENT_PROMISE = "Tell me what you need to get done. I check your timetable, deadlines and routine, then propose a plan. You approve before anything is saved.";
