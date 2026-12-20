"use client";
import { useState } from "react";
import {
  AtSign,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Search,
  SquarePen,
  X,
} from "lucide-react";
import { sortedChats, type Workspace, type Chat } from "@/lib/conversations";
import type { Member } from "@/lib/team";

export function Avatar({ name }: { name: string }) {
  return (
    <span
      className="avatar"
      data-tone={
        Array.from(name).reduce((n, c) => n + c.codePointAt(0)!, 0) % 4
      }
      aria-hidden
    >
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}
export function Faces({ names }: { names: string[] }) {
  return (
    <span className="cluster" aria-hidden>
      {names.slice(0, 3).map((n) => (
        <Avatar key={n} name={n} />
      ))}
    </span>
  );
}
export function ConversationHistoryPanel({
  workspace,
  directoryOnly,
  onLeave,
  drawer,
  close,
  select,
  togglePin,
  editor,
  configure,
  direct,
  mention,
  busy,
  remote,
}: {
  directoryOnly?: boolean;
  onLeave: () => void;
  workspace: Workspace;
  drawer: boolean;
  close: () => void;
  select: (id: string) => void;
  togglePin: (id: string) => void;
  editor: (a: Member) => void;
  configure: (c?: Chat) => void;
  direct: (a: Member) => void;
  mention: (name: string) => void;
  busy: boolean;
  remote: boolean;
}) {
  const [query, setQuery] = useState("");
  const list = sortedChats(workspace, query);
  const current = workspace.chats.find((c) => c.id === workspace.active)!;
  return (
    <aside aria-label={directoryOnly ? "Manage agents" : "Conversation history"} className={drawer ? "open" : ""}>
      <div className="row sideTitle">
        <h2>{directoryOnly ? "Manage agents" : "Chats"}</h2>
        <button className="mobile" aria-label="Close chats" onClick={close}>
          <X />
        </button>
      </div>
      {!directoryOnly && <button className="newChat" onClick={() => configure()}>
        <SquarePen />
        New chat
      </button>}
      <div className="chatSearch">
        <Search size={16} />
        <input
          type="search"
          aria-label={directoryOnly ? "Search agents" : "Search chats"}
          placeholder={directoryOnly ? "Search agents" : "Search chats"}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      <div className="sidebarList">
        {!directoryOnly && [true, false].map((pinned) => {
          const chats = list.filter((c) => c.pinned === pinned);
          return chats.length ? (
            <div key={String(pinned)}>
              <h3>{pinned ? "Pinned" : "Recent"}</h3>
              {chats.map((c) => (
                <div
                  className="chatItem"
                  key={c.id}
                  data-selected={workspace.active === c.id}
                >
                  <button
                    className="selectChat"
                    aria-label={"Open " + c.title}
                    aria-current={
                      workspace.active === c.id ? "true" : undefined
                    }
                    onClick={() => {
                      select(c.id);
                      setQuery("");
                    }}
                  >
                    {c.members.length === 1 ? (
                      <Avatar name={c.members[0]} />
                    ) : (
                      <Faces names={c.members} />
                    )}
                    <span>
                      <b>{c.title}</b>
                      <small>
                        {c.history.at(-1)?.text || c.members.join(", ")}
                      </small>
                    </span>
                  </button>
                  <button
                    className="pinChat"
                    aria-label={(pinned ? "Unpin " : "Pin ") + c.title}
                    title={pinned ? "Unpin chat" : "Pin chat"}
                    onClick={() => togglePin(c.id)}
                  >
                    {pinned ? <PinOff size={16} /> : <Pin size={16} />}
                  </button>
                </div>
              ))}
            </div>
          ) : null;
        })}
        {!directoryOnly && !list.length && <p>No matching chats.</p>}
        <div className="row directory">
          <h3>Agents</h3>
          <button
            aria-label="Add agent"
            title="Create agent"
            disabled={busy}
            onClick={() => editor({ name: "", role: "", job: "" })}
          >
            <Plus />
          </button>
        </div>
        {workspace.agents
          .filter((a) =>
            (a.name + " " + a.role).toLowerCase().includes(query.toLowerCase()),
          )
          .map((a) => (
            <div className="member" key={a.name}>
              <button
                className="profile"
                aria-label={"Chat with " + a.name}
                title={"Chat with " + a.name}
                onClick={() => {
                  direct(a);
                  setQuery("");
                }}
              >
                <Avatar name={a.name} />
                <span>
                  <b>{a.name}</b>
                  <small>{a.role}</small>
                </span>
              </button>
              {current.members.includes(a.name) ? (
                <button
                  aria-label={"Mention " + a.name}
                  title={"Mention " + a.name}
                  onClick={() => {
                    mention(a.name);
                    close();
                  }}
                >
                  <AtSign size={16} />
                </button>
              ) : null}
              <button
                disabled={busy}
                aria-label={"Edit " + a.name}
                title={"Edit " + a.name}
                onClick={() => editor(a)}
              >
                <Pencil size={16} />
              </button>
            </div>
          ))}
      </div>
      {remote && <footer><details>
        <summary>Session settings</summary>
        <button className="danger" onClick={onLeave}>Clear temporary chats</button>
      </details></footer>}
    </aside>
  );
}
