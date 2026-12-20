"use client";
import { dismissOnBackdrop } from "@/components/ui/dialogBackdrop";

import { useEffect, useMemo, useRef, useState } from "react";
import { useTeamSession } from "@/components/teams/TeamSession";
import { sortedChats, updateChat } from "@/lib/conversations";
import { UsersRound, Archive, ArchiveRestore, Check, MessageSquare, Pencil, Pin, PinOff, Search, SquarePen, Trash2, X } from "lucide-react";
import {
  groupConversationsByDate,
  previewOfConversation,
  searchConversations,
} from "@/lib/chat-history/helpers";
import type { ConversationRecord } from "@/lib/chat-history/types";

export type ConversationHistoryPanelProps = {
  activeGroup?: string;
  onNewChat: () => void;
  onCreateGroup: () => void;
  onTeams?: (id?: string) => void;
  conversations: ConversationRecord[];
  activeId: string | null;
  isTemporary: boolean;
  mobileOverlay: boolean;
  animatedDrawer?: boolean;
  wide?: boolean;
  onSelect: (id: string) => void;
  onRename: (id: string, title: string) => void;
  onTogglePin: (id: string) => void;
  onToggleArchive: (id: string) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
};

function shortWhen(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return "";
  return new Date(ms).toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Kuala_Lumpur",
  });
}

export function ConversationHistoryPanel({
  conversations, onTeams, onNewChat, onCreateGroup, activeGroup,
  activeId,
  isTemporary,
  mobileOverlay,
  animatedDrawer = false,
  wide = false,
  onSelect,
  onRename,
  onTogglePin,
  onToggleArchive,
  onDelete,
  onClose,
}: ConversationHistoryPanelProps) {
  const {workspace,setWorkspace,loaded} = useTeamSession();
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<"active" | "archived">("active");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState("");
  const [pendingDelete, setPendingDelete] = useState<ConversationRecord | null>(null);
  const deleteDialogRef = useRef<HTMLDialogElement>(null);

  const archivedCount = useMemo(() => conversations.filter((c) => c.archived && !c.temporary).length, [conversations]);
  const activeCount = useMemo(() => conversations.filter((c) => !c.archived && !c.temporary).length, [conversations]);

  const dateGroups = useMemo(() => {
    const groups = groupConversationsByDate(conversations);
    // Keep the shortcut available before the first message of the day.
    if (!groups.some(group => group.bucket === "Today")) {
      groups.splice(groups[0]?.bucket === "Pinned" ? 1 : 0, 0, { bucket: "Today", items: [] });
    }
    return groups;
  }, [conversations]);
  const searchResults = useMemo(
    () => searchConversations(conversations, query, { includeArchived: tab === "archived" }),
    [conversations, query, tab],
  );

  useEffect(() => {
    const dialog = deleteDialogRef.current;
    if (!dialog) return;
    if (pendingDelete) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [pendingDelete]);

  const handleDialogClose = () => {
    const dialog = deleteDialogRef.current;
    if (!dialog) return;
    const action = dialog.returnValue;
    dialog.returnValue = "";
    const target = pendingDelete;
    setPendingDelete(null);
    if (action === "confirm" && target) {
      onDelete(target.id);
    }
  };

  const commitRename = (id: string) => {
    const trimmed = draftTitle.trim();
    if (trimmed) onRename(id, trimmed);
    setEditingId(null);
  };

  const renderRow = (conv: ConversationRecord, snippet: string) => {
    const selected = !isTemporary && conv.id === activeId;
    const isEditing = editingId === conv.id;

    return (
      <li
        key={conv.id}
        className={`group rounded-xl border transition-colors ${
          selected
            ? "border-accent/40 bg-accent-soft/60"
            : "border-transparent bg-surface-2 hover:border-sep hover:bg-surface"
        }`}
      >
        {isEditing ? (
          <div className="flex items-center gap-1.5 p-2">
            <input
              type="text"
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  commitRename(conv.id);
                } else if (e.key === "Escape") {
                  e.preventDefault();
                  e.stopPropagation();
                  setEditingId(null);
                }
              }}
              aria-label="Rename conversation"
              maxLength={80}
              autoFocus
              className="min-w-0 flex-1 rounded-lg border border-sep bg-surface px-2 py-1 text-[0.82rem] text-label outline-none focus-visible:ring-2 focus-visible:ring-accent"
            />
            <button
              type="button"
              onClick={() => commitRename(conv.id)}
              aria-label="Save conversation name"
              className="press grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-accent text-accent-fg"
            >
              <Check size={13} />
            </button>
            <button
              type="button"
              onClick={() => setEditingId(null)}
              aria-label="Cancel rename"
              className="press grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-surface-3 text-label-2"
            >
              <X size={13} />
            </button>
          </div>
        ) : (
          <div className="p-2">
            <button
              type="button"
              onClick={() => {
                onSelect(conv.id);
                if (mobileOverlay) onClose();
              }}
              aria-current={selected ? "true" : undefined}
              className="block w-full text-left"
            >
              <div className="flex items-center gap-1.5">
                {conv.pinned && <Pin size={11} className="shrink-0 text-accent" aria-hidden="true" />}
                <span className="min-w-0 flex-1 truncate text-[0.83rem] font-semibold text-label">{conv.title}</span>
                <span className="shrink-0 text-[0.68rem] tabular-nums text-label-3">{shortWhen(conv.updatedAt)}</span>
              </div>
              <p className="mt-0.5 line-clamp-2 text-[0.74rem] leading-snug text-label-2">{snippet}</p>
            </button>
            <div className="mt-1.5 flex items-center justify-end gap-1 border-t border-sep/60 pt-1">
              <button
                type="button"
                onClick={() => onTogglePin(conv.id)}
                aria-label={conv.pinned ? `Unpin ${conv.title}` : `Pin ${conv.title}`}
                title={conv.pinned ? "Unpin chat" : "Pin chat"}
                className="press grid h-7 w-7 place-items-center rounded-lg text-label-2 hover:bg-surface-3 hover:text-label"
              >
                {conv.pinned ? <PinOff size={12} /> : <Pin size={12} />}
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingId(conv.id);
                  setDraftTitle(conv.title);
                }}
                aria-label={`Rename ${conv.title}`}
                title="Rename chat"
                className="press grid h-7 w-7 place-items-center rounded-lg text-label-2 hover:bg-surface-3 hover:text-label"
              >
                <Pencil size={12} />
              </button>
              <button
                type="button"
                onClick={() => onToggleArchive(conv.id)}
                aria-label={conv.archived ? `Unarchive ${conv.title}` : `Archive ${conv.title}`}
                title={conv.archived ? "Restore from archive" : "Archive chat"}
                className="press grid h-7 w-7 place-items-center rounded-lg text-label-2 hover:bg-surface-3 hover:text-label"
              >
                {conv.archived ? <ArchiveRestore size={12} /> : <Archive size={12} />}
              </button>
              <button
                type="button"
                onClick={() => setPendingDelete(conv)}
                aria-label={`Delete ${conv.title}`}
                title="Delete chat"
                className="press grid h-7 w-7 place-items-center rounded-lg text-red hover:bg-red-soft"
              >
                <Trash2 size={12} />
              </button>
            </div>
          </div>
        )}
      </li>
    );
  };

  const agentChats = sortedChats(workspace, query);
  return (
    <aside
      aria-label="Conversation history"
      className={
        animatedDrawer
          ? "mobile-history-panel flex h-full min-h-0 flex-col"
          : mobileOverlay
          ? "absolute inset-0 z-30 flex flex-col bg-surface"
          : `flex shrink-0 flex-col border-r border-sep bg-surface-2/80 ${wide ? "w-[284px]" : "w-[256px]"}`
      }
    >
      <div className="history-panel-header flex items-center justify-between gap-2 border-b border-sep px-3 py-2.5">
        <div className="flex items-center gap-1.5">
          <MessageSquare size={14} className="text-accent" aria-hidden="true" />
          <span className="text-[0.84rem] font-semibold text-label">History</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close conversation history"
          className="press grid h-8 w-8 place-items-center rounded-full bg-surface-3 text-label-2"
        >
          <X size={14} />
        </button>
      </div>

      <div className="space-y-2 border-b border-sep p-2.5">
        <div className="relative flex items-center">
          <Search size={13} className="pointer-events-none absolute left-2.5 text-label-3" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape" && query) {
                e.preventDefault();
                e.stopPropagation();
                setQuery("");
              }
            }}
            placeholder="Search chats..."
            aria-label="Search chats"
            className="w-full rounded-xl border border-sep bg-surface py-1.5 pl-8 pr-7 text-[0.8rem] text-label outline-none placeholder:text-label-3 focus-visible:ring-2 focus-visible:ring-accent"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search"
              className="press absolute right-1.5 grid h-6 w-6 place-items-center rounded-full text-label-3 hover:text-label"
            >
              <X size={12} />
            </button>
          )}
        </div>

        {(archivedCount > 0 || tab === "archived") && (
          <div className="grid grid-cols-2 gap-1 rounded-lg bg-surface-3 p-0.5 text-[0.75rem] font-semibold" role="tablist" aria-label="Conversation folders">
            <button
              type="button"
              role="tab"
              aria-selected={tab === "active"}
              onClick={() => setTab("active")}
              className={`rounded-md py-1 ${tab === "active" ? "bg-surface text-label shadow-xs" : "text-label-2"}`}
            >
              Active ({activeCount})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "archived"}
              onClick={() => setTab("archived")}
              className={`rounded-md py-1 ${tab === "archived" ? "bg-surface text-label shadow-xs" : "text-label-2"}`}
            >
              Archived ({archivedCount})
            </button>
          </div>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-2.5">
        {tab === "active" && <section aria-label="Agent chats" className="mb-3 border-b border-sep pb-2">
          <div className="flex items-center justify-between gap-1 pl-2">
            <h3 className="text-xs font-semibold text-label-2">Agent chats</h3>
            <button type="button" aria-label="New group chat" title="New group chat" disabled={!onTeams || !loaded} onClick={onCreateGroup} className="flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-xs font-medium text-accent hover:bg-surface-3"><UsersRound size={16}/>New group</button>
          </div>
          {agentChats.map(chat => (
            <div key={chat.id} className={`flex items-center rounded-lg ${activeGroup === chat.id ? "bg-accent-soft" : "hover:bg-surface-3"}`}>
            <button aria-label={chat.title} aria-current={activeGroup === chat.id ? "true" : undefined} disabled={!onTeams} type="button" onClick={()=>onTeams?.(chat.id)} className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-lg px-2 text-sm">
              {chat.members.length > 1 ? <UsersRound size={16} className="shrink-0 text-accent"/> : <MessageSquare size={16} className="shrink-0 text-label-2"/>}
              <span className="min-w-0 flex-1 py-2 text-left">
                <span className="block truncate font-semibold">{chat.title}</span>
                <span className="block truncate text-xs text-label-2">{chat.history.at(-1)?.text || chat.members.join(", ")}</span>
              </span>
            </button>
            <button disabled={!loaded} className="grid h-11 w-11 shrink-0 place-items-center rounded-lg text-label-2 hover:bg-surface-2" aria-label={(chat.pinned ? "Unpin " : "Pin ") + chat.title}
              onClick={() => setWorkspace(w => updateChat(w, chat.id, {pinned: !chat.pinned}))}>
              <Pin size={14} fill={chat.pinned ? "currentColor" : "none"}/>
            </button>
            </div>
          ))}
        </section>}
        {query.trim() || tab === "archived" ? (
          searchResults.length === 0 && tab === "active" && agentChats.length ? null : searchResults.length === 0 ? (
            <p className="px-2 py-4 text-center text-[0.8rem] text-label-2">
              {query.trim() ? "No matching chats found." : "No archived chats."}
            </p>
          ) : (
            <ul className="space-y-1.5" aria-label={tab === "archived" ? "Archived conversations" : "Search results"}>
              {searchResults.map((match) => renderRow(match.conversation, match.snippet))}
            </ul>
          )
        ) : (
          <div className="space-y-3">
            {dateGroups.map((group) => (
              <section key={group.bucket} aria-label={group.bucket}>
                <div className="flex items-center justify-between gap-1 pl-1.5">
                  <h4 className="text-[0.7rem] font-semibold uppercase tracking-wider text-label-3">
                    {group.bucket}
                  </h4>
                  {group.bucket === "Today" && (
                    <button
                      type="button"
                      aria-label="New chat with Compass"
                      onClick={onNewChat}
                      className="press flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-lg px-2 text-xs font-medium text-accent hover:bg-surface-3"
                    >
                      <SquarePen size={16} strokeWidth={1.75} aria-hidden="true" />
                      New chat
                    </button>
                  )}
                </div>
                {group.items.length > 0 ? (
                  <ul className="space-y-1.5">
                    {group.items.map((conv) => renderRow(conv, previewOfConversation(conv)))}
                  </ul>
                ) : activeCount === 0 && (
                  <p className="px-2 py-4 text-center text-[0.8rem] text-label-2">
                    Personal chats appear here after your first message.
                  </p>
                )}
              </section>
            ))}
          </div>
        )}
      </div>

      <dialog
        ref={deleteDialogRef} {...dismissOnBackdrop}
        aria-labelledby="delete-chat-title"
        onClose={handleDialogClose}
        className="m-auto w-[min(92vw,360px)] rounded-2xl border border-sep bg-surface p-5 text-label shadow-lg"
      >
        <h3 id="delete-chat-title" className="text-[1rem] font-semibold text-label">
          Delete this chat?
        </h3>
        <p className="mt-2 text-[0.85rem] leading-relaxed text-label-2">
          Delete &ldquo;{pendingDelete?.title ?? "this conversation"}&rdquo; from your conversation history? Saved campus plans, library bookings, and calendar entries are not affected.
        </p>
        <form method="dialog" className="mt-4 flex justify-end gap-2">
          <button type="submit" value="cancel" autoFocus className="press btn btn-sm btn-plain">
            Cancel
          </button>
          <button type="submit" value="confirm" className="press btn btn-sm bg-red text-white">
            Delete chat
          </button>
        </form>
      </dialog>
    </aside>
  );
}
