"use client";
import { dismissOnBackdrop } from "@/components/ui/dialogBackdrop";
import { useRef, useState, useEffect } from "react";
import { X, Check } from "lucide-react";
import type { Chat } from "@/lib/conversations";
import type { Member } from "@/lib/team";
import { Avatar } from "./ConversationHistoryPanel";
export function ChatSettings({
  chat,
  agents,
  close,
  save,
}: {
  chat?: Chat;
  agents: Member[];
  close: () => void;
  save: (title: string, names: string[]) => void;
}) {
  const [title, setTitle] = useState(chat?.title || "");
  const [chosen, choose] = useState(chat?.members || []);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  const group = chosen.length > 1;
  const valid = chosen.length > 0 && (!group || !!title.trim());
  return (
    <dialog ref={ref} {...dismissOnBackdrop} aria-labelledby="chatSettings" onClose={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (valid) save(title.trim() || chosen[0], chosen);
        }}
      >
        <div className="row">
          <h2 id="chatSettings">{chat ? "Chat details" : "New chat"}</h2>
          <button type="button" aria-label="Close details" onClick={close}>
            <X />
          </button>
        </div>
        <label>
          Chat name
          <input
            value={title}
            maxLength={80}
            placeholder={
              group ? "Name your group" : "Optional for a direct chat"
            }
            required={group}
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>
        <div className="row invite">
          <b>Invite agents</b>
          <small>{chosen.length} of 6</small>
        </div>
        <div className="picker">
          {agents.map((a) => {
            const selected = chosen.includes(a.name);
            return (
              <button
                key={a.name}
                type="button"
                aria-pressed={selected}
                aria-label={"Select " + a.name}
                disabled={chosen.length === 6 && !selected}
                onClick={() =>
                  choose(
                    selected
                      ? chosen.filter((n) => n !== a.name)
                      : [...chosen, a.name],
                  )
                }
              >
                <Avatar name={a.name} />
                <span>
                  <b>{a.name}</b>
                  <small>{a.role}</small>
                </span>
                {selected && <Check />}
              </button>
            );
          })}
        </div>
        <small>
          {chat
            ? "Invited agents can read recent messages in this chat."
            : "Pick one agent for a direct chat or several for a group."}
        </small>
        <div className="row">
          <button type="button" onClick={close}>
            Cancel
          </button>
          <button className="primary" disabled={!valid}>
            {chat ? "Save changes" : group ? "Create group" : "Start chat"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
