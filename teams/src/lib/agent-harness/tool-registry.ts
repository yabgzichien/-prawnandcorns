/** Server-owned policy. All model tools are read, compute, proposal or clarification only. */
export type AgentChannel = "chat" | "live" | "proactive";
export type ToolEffect = "read" | "compute" | "propose" | "clarify";
export const TOOL_EFFECTS = Object.freeze({
  ask_guided_questions: "clarify",
  evaluate_smart_gap: "compute",
  simulate_what_if: "compute",
  propose_day_recovery: "propose",
  get_demo_assignments: "read",
  get_demo_timetable: "read",
  propose_study_plan: "propose",
  find_demo_room: "read",
  get_demo_finance: "read",
  get_recent_changes: "read",
  read_notice: "read",
  extract_notice: "compute",
  detect_conflicts: "compute",
  propose_updates: "propose",
  plan_goal: "propose",
  assess_commitment: "compute",
  prepare_preference: "propose",
  get_my_library_bookings: "read",
  get_my_clubs: "read",
  find_clubs: "read",
  get_upcoming_events: "read",
  get_event_applications: "read",
  assess_reported_lecturer_absence: "compute",
  find_library_rooms: "propose",
  prepare_event_application: "propose",
  find_finance_documents: "read",
  prepare_aska_ticket: "propose",
  suggest_general_electives: "compute",
  check_event_fit: "compute",
  prepare_calendar_entry: "propose",
  get_semester_status: "read",
  search_campus_info: "read",
  prepare_leave_slip: "propose",
  draft_email: "propose",
} as const satisfies Record<string, ToolEffect>);
export type RegisteredToolName = keyof typeof TOOL_EFFECTS;
export type ToolSchema = Readonly<{
  type: "OBJECT" | "ARRAY" | "STRING" | "NUMBER" | "INTEGER" | "BOOLEAN";
  properties?: Readonly<Record<string, ToolSchema>>;
  required?: readonly string[];
  items?: ToolSchema;
  enum?: readonly string[];
  description?: string;
}>;
export type ToolDeclaration = Readonly<{ name: string; description: string; parameters?: ToolSchema }>;
export type ToolPolicy = Readonly<{ name: RegisteredToolName; effect: ToolEffect; channel: "chat" }>;
export type ToolRejection = "unknown_tool" | "channel_disabled" | "invalid_arguments";
export type ToolValidation = { ok: true; policy: ToolPolicy; args: Record<string, unknown> } | { ok: false; code: ToolRejection };
const EMPTY_SCHEMA: ToolSchema = { type: "OBJECT", properties: {} };
const hasOwn = (object: object, key: PropertyKey) => Object.prototype.hasOwnProperty.call(object, key);
const unsafeKey = (key: string) => key === "__proto__" || key === "constructor" || key === "prototype";
const knownName = (name: string): name is RegisteredToolName => hasOwn(TOOL_EFFECTS, name);
const plainObject = (value: unknown): value is Record<string, unknown> => {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
};
type Checked = { valid: true; value: unknown } | { valid: false };
const invalid: Checked = { valid: false };
function validateSchema(schema: ToolSchema, input: unknown, remaining: { nodes: number }, depth = 0): Checked {
  if (--remaining.nodes < 0 || depth > 8) return invalid;
  switch (schema.type) {
    case "STRING":
      return typeof input === "string" && input.length <= 4096 && (!schema.enum || schema.enum.includes(input))
        ? { valid: true, value: input } : invalid;
    case "NUMBER":
    case "INTEGER":
      return typeof input === "number" && Number.isFinite(input) && (schema.type !== "INTEGER" || Number.isSafeInteger(input))
        ? { valid: true, value: input } : invalid;
    case "BOOLEAN":
      return typeof input === "boolean" ? { valid: true, value: input } : invalid;
    case "ARRAY": {
      if (!Array.isArray(input) || input.length > 32 || !schema.items) return invalid;
      const values: unknown[] = [];
      for (let i = 0; i < input.length; i++) {
        const entry = Object.getOwnPropertyDescriptor(input, String(i));
        if (!entry || !("value" in entry)) return invalid;
        const result = validateSchema(schema.items, entry.value, remaining, depth + 1);
        if (!result.valid) return invalid;
        values.push(result.value);
      }
      return { valid: true, value: values };
    }
    case "OBJECT": {
      if (!plainObject(input)) return invalid;
      const properties = schema.properties ?? {};
      const keys = Reflect.ownKeys(input);
      if (keys.length > 32 || keys.some(key => typeof key !== "string" || unsafeKey(key) || !hasOwn(properties, key))) return invalid;
      if (schema.required?.some(key => !hasOwn(input, key))) return invalid;
      const value: Record<string, unknown> = {};
      for (const key of keys as string[]) {
        const entry = Object.getOwnPropertyDescriptor(input, key);
        if (!entry || !("value" in entry) || !entry.enumerable) return invalid;
        const result = validateSchema(properties[key], entry.value, remaining, depth + 1);
        if (!result.valid) return invalid;
        value[key] = result.value;
      }
      return { valid: true, value };
    }
    default: return invalid;
  }
}
function validBatch(name: RegisteredToolName, args: Record<string, unknown>) {
  if (name === "ask_guided_questions") {
    const questions = args.questions as Record<string, unknown>[];
    return Array.isArray(questions) && questions.length >= 1 && questions.length <= 4 && questions.every(q =>
      typeof q.prompt === "string" && q.prompt.trim().length > 0 && q.prompt.length <= 120 &&
      (!Array.isArray(q.options) || q.options.length <= 5) &&
      (typeof q.min !== "number" || typeof q.max !== "number" || q.min <= q.max));
  }
  if (name === "propose_updates") return Array.isArray(args.items) && args.items.length >= 1 && args.items.length <= 12;
  return true;
}
/** Reuse the actual provider declarations as schema source. Fail closed on drift. */
export function createToolRegistry(declarations: readonly ToolDeclaration[]) {
  const byName = new Map<RegisteredToolName, ToolDeclaration>();
  for (const declaration of declarations) {
    if (!knownName(declaration.name)) throw new Error("Unclassified agent tool.");
    if (byName.has(declaration.name)) throw new Error("Duplicate agent tool declaration.");
    if (declaration.parameters && declaration.parameters.type !== "OBJECT") throw new Error("Tool arguments must be an object.");
    byName.set(declaration.name, structuredClone(declaration));
  }
  if (byName.size !== Object.keys(TOOL_EFFECTS).length) throw new Error("Incomplete agent tool registry.");
  function list(channel: AgentChannel): ToolDeclaration[] {
    return channel === "chat" ? Array.from(byName.values(), value => structuredClone(value)) : [];
  }
  function validate(channel: AgentChannel, name: string, input: unknown): ToolValidation {
    if (!knownName(name) || !byName.has(name)) return { ok: false, code: "unknown_tool" };
    if (channel !== "chat") return { ok: false, code: "channel_disabled" };
    const schema = byName.get(name)?.parameters ?? EMPTY_SCHEMA;
    const result = validateSchema(schema, input, { nodes: 512 });
    if (!result.valid || !plainObject(result.value) || !validBatch(name, result.value)) return { ok: false, code: "invalid_arguments" };
    return { ok: true, policy: Object.freeze({ name, effect: TOOL_EFFECTS[name], channel: "chat" }), args: result.value };
  }
  return { list, validate };
}
