import { roster, validTeam, type Member, type Msg } from "./team.ts";

export type Chat = {
  id: string;
  title: string;
  members: string[];
  pinned: boolean;
  history: Msg[];
  updatedAt: number;
};
export type Workspace = { agents: Member[]; chats: Chat[]; active: string };
export const storageKey = "compass.teams.v2";
export function fresh(agents = roster, history: Msg[] = []): Workspace {
  return {
    agents,
    chats: [
      {
        id: "project",
        title: "Project group",
        members: agents.map((a) => a.name),
        pinned: false,
        history,
        updatedAt: history.at(-1)?.at || 0,
      },
    ],
    active: "project",
  };
}
export function readWorkspace(storage: Pick<Storage, "getItem">): Workspace {
  const raw = storage.getItem(storageKey);
  if (!raw) {
    const old = JSON.parse(storage.getItem("compass.teams.v1") || "null");
    return old && validTeam(old.team) && Array.isArray(old.history)
      ? fresh(old.team, old.history)
      : fresh();
  }
  const w = JSON.parse(raw) as Workspace;
  if (
    !validDirectory(w.agents) ||
    !Array.isArray(w.chats) ||
    !w.chats.some((c) => c.id === w.active) ||
    new Set(w.chats.map((c) => c.id)).size !== w.chats.length ||
    !w.chats.every(
      (c) =>
        typeof c.title === "string" &&
        c.title.trim() &&
        Array.isArray(c.history) &&
        c.history.every(
          (m) => typeof m.from === "string" && typeof m.text === "string",
        ) &&
        Array.isArray(c.members) &&
        validTeam(members(w, c)),
    )
  )
    throw Error("Invalid chat data");
  return w;
}
export function validDirectory(agents: Member[]) {
  return (
    Array.isArray(agents) &&
    agents.length > 0 &&
    agents.every((a) => validTeam([a])) &&
    new Set(agents.map((a) => a.name.toLowerCase())).size === agents.length
  );
}
export function members(w: Workspace, c: Chat) {
  return c.members.map((name) => w.agents.find((a) => a.name === name)!);
}
export function updateChat(
  w: Workspace,
  id: string,
  changes: Partial<Omit<Chat, "id">>,
): Workspace {
  return {
    ...w,
    chats: w.chats.map((c) => (c.id === id ? { ...c, ...changes } : c)),
  };
}
export function editAgent(w: Workspace, old: string, agent: Member): Workspace {
  if (!old) return { ...w, agents: [...w.agents, agent] };
  const rename = old !== agent.name;
  const token = new RegExp(
    "(?<![\\p{L}\\p{N}_])" + old + "(?![\\p{L}\\p{N}_])",
    "gu",
  );
  const agents = w.agents
    .map((a) => (a.name === old ? agent : a))
    .map((a) => (rename ? { ...a, job: a.job.replace(token, agent.name) } : a));
  const chats = rename
    ? w.chats.map((c) => ({
        ...c,
        title: c.members.length === 1 && c.title === old ? agent.name : c.title,
        members: c.members.map((n) => (n === old ? agent.name : n)),
      }))
    : w.chats;
  return { ...w, agents, chats };
}
export function sortedChats(w: Workspace, query: string) {
  const q = query.trim().toLowerCase();
  return w.chats
    .filter(
      (c) =>
        [c.title, ...c.members].some((s) => s.toLowerCase().includes(q)) ||
        c.history.some((m) => m.text.toLowerCase().includes(q)),
    )
    .sort(
      (a, b) =>
        Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt,
    );
}
