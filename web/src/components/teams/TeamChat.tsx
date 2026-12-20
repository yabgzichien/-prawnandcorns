"use client";
import { AttachmentMenu } from "@/components/agent/AttachmentMenu";
import { readDocument } from "@/lib/read-document";
import { shrinkPicture } from "@/lib/eventfit/picture-client";
import { dismissOnBackdrop } from "@/components/ui/dialogBackdrop";
import { useState, useRef, useEffect, useLayoutEffect } from "react";

import {
  ArrowDown, ArrowLeft, ArrowRight,
  Search,
  Ellipsis, FileText,
  Copy,
  Check,
  AtSign,
  ArrowUp,
  Reply,
  Square,
  X,
  History, UsersRound,
  ChevronDown,
  RotateCcw,
  ChevronRight,
} from "lucide-react";
import {
  dispatch,
  directed,
  isGreeting,
  contextFor,
  limit,
  tags,
  teamSource,
  type TeamSource,
  type Msg,
  type Member,
  type Task,
} from "@/lib/team";

import {
  ConversationHistoryPanel,
  Faces,
} from "@/components/teams/ConversationHistoryPanel";
import { Avatar } from "@/components/teams/ConversationHistoryPanel";
import { ChatSettings } from "@/components/teams/ChatSettings";
import {
  editAgent,
  validDirectory,
  members,
  updateChat,
  type Chat,
} from "@/lib/conversations";
const example =
  "We have 90 seconds to pitch a campus study app. What should we show? Challenge each other’s ideas and agree on a plan.";
type StagedFile = { chat: string; name: string; source?: TeamSource; error?: string; fromReply?: boolean };

function FileLabel({name, source}: {name:string; source?:TeamSource}) {
  return <span className="teamFile">
    {source?.kind === "photo" ? (
      // eslint-disable-next-line @next/next/no-img-element -- in-memory JPEG thumbnail
      <img src={source.url} alt="" />
    ) : <FileText size={20} aria-hidden />}
    <span title={name}>{name}</span>
  </span>;
}

function eventTime() {
  return Date.now();
}

import { campusChecks } from "@/lib/team-campus";
import { getTriggeredEvents } from "@/lib/world/storage";
import { loadSyncState } from "@/lib/sync/store";
import { useApp } from "@/lib/state";
import { useEventData } from "@/components/events/useEventData";
import { committeeId, eventName, kickoff, extraRunners, proposal } from "@/lib/run-committee";
import { VENUE_BY_ID } from "@/lib/events/catalogue";
import { dateLabel } from "@/lib/events/checks";
import { useTeamSession } from "./TeamSession";
export default function TeamChat({ onBack, onHistory, historyOpen, actions }: {
  onBack: () => void;
  onHistory?: () => void;
  historyOpen?: boolean;
  actions?: React.ReactNode;
}) {
  const {workspace,setWorkspace,drafts,remote,model,loaded,warning,reconnect}=useTeamSession();
  const active = workspace.chats.find((c) => c.id === workspace.active)!;
  const history = active.history;
  const team = members(workspace, active);
  const running = active.id === committeeId;
  const seen = useRef<string[]>([]);
  const { openEventApplication, submitted } = useApp();
  const { all, decisions } = useEventData();
  const [settings, configure] = useState<Chat | null | undefined>(undefined);
  function commit(messages: Msg[]) {
    const updatedAt = eventTime();
    setWorkspace((w) =>
      updateChat(w, active.id, { history: messages, updatedAt }),
    );
  }
  const [search, setSearch] = useState(false);
  const [query, setQuery] = useState("");
  const [away, setAway] = useState(false);
  const following = useRef(true);
  const [copied, setCopied] = useState<number>();

  const [draft, write] = useState(() => drafts.current.get(active.id)?.text || "");
  const [reply, quote] = useState<Msg | undefined>(() => drafts.current.get(active.id)?.reply);
  useEffect(() => {drafts.current.set(active.id,{text:draft,reply})}, [drafts,active.id,draft,reply]);
  const [pending, stage] = useState<StagedFile>();
  const file = pending?.chat === active.id ? pending : undefined;
  const reading = !!file && !file.source;
  const ready = !reading && (!!draft.trim() || !!file?.source);
  const [busy, setBusy] = useState("");
  const [status, say] = useState("");
  const [editing, edit] = useState<Member>();
  const [form, setForm] = useState<Member>({ name: "", role: "", job: "" });
  const [menu, show] = useState(false);
  const [queued, setQueued] = useState<string[]>([]);
  const currentTurn = useRef<AbortController | null>(null);
  const skipped = useRef(new Set<string>());
  const [drawer, open] = useState(false);
  const mentionButton = useRef<HTMLButtonElement>(null);
  const mentionList = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menu) return;
    function dismiss(event: PointerEvent) {
      const target = event.target;
      if (target instanceof Node && !mentionList.current?.contains(target) &&
          !mentionButton.current?.contains(target)) show(false);
    }
    document.addEventListener("pointerdown", dismiss, true);
    return () => document.removeEventListener("pointerdown", dismiss, true);
  }, [menu]);
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const run = useRef<AbortController | null>(null);

  useEffect(() => () => run.current?.abort(), []);
  useLayoutEffect(() => {
    const el = log.current;
    if (!el || !following.current) return;
    el.scrollTop = el.scrollHeight;
  }, [history, busy, status, draft, queued, search]);
  function stop() {
    run.current?.abort();
    run.current = null;
    currentTurn.current = null;
    setBusy("");
    setQueued([]);
    say("Discussion stopped.");
  }
  function stopOne(name: string) {
    skipped.current.add(name);
    if (name === busy) currentTurn.current?.abort();
    else setQueued((q) => q.filter((n) => n !== name));
  }
  async function discuss(messages: Msg[], first: Task[], retryId?: number) {
    if (run.current || !first.length) return;
    const controller = new AbortController();
    run.current = controller;
    skipped.current = new Set();
    const turns = new Map<string, number>();
    const root = contextFor(messages, retryId).findLast(
      (m) => m.from === "You",
    )!;
    if (root.fileName && !root[teamSource]) {
      run.current = null;
      say("Please attach this file again.");
      return;
    }
    const restricted = retryId !== undefined || isGreeting(root.text) || directed(root, team);
    let thread = messages;
    let queue = first;
    let attempts = 0;
    say("");
    while (queue.length && attempts < limit) {
      const [task, ...rest] = queue;
      const turn = new AbortController();
      currentTurn.current = turn;
      setBusy(task.name);
      setQueued(rest.map((t) => t.name).filter((n) => !skipped.current.has(n)));
      attempts++;
      const base = {
        id: retryId ?? thread.at(-1)!.id + 1,
        from: task.name,
        role: team.find((a) => a.name === task.name)?.role,
        reply: task.target,
      };
      let msg: Msg;
      try {
        if (skipped.current.has(task.name)) throw Error();
        const context = contextFor(thread, retryId);
        const signal = AbortSignal.any([controller.signal, turn.signal, AbortSignal.timeout(8000)]);
        const outageSeen = [...new Set([...seen.current, ...loadSyncState().outageSeen])];
        const checks = await campusChecks({
          previous: context.filter(m => m.from === "You" && m.id < root.id).reverse().map(m => m.text),
          text: root.text, role: base.role, running: running && !root[teamSource], direct: restricted, submitted, all, decisions,
          env: {
            events: getTriggeredEvents(), outageSeen, custom: [], now: () => new Date().toISOString(),
            fetcher: (url, init) => {
              if (typeof url !== "string" || !/^\/api\/mock\/(ac\/|moodle\?)/.test(url)) throw Error();
              return fetch(url, {...init, signal, redirect: "error", credentials: "omit"});
            },
          },
        });
        if (controller.signal.aborted || turn.signal.aborted) throw Error();
        seen.current = outageSeen;
        const res = await fetch("/api/teams", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          signal: AbortSignal.any([
            controller.signal,
            turn.signal,
            AbortSignal.timeout(55000),
          ]),
          body: JSON.stringify({
            team,
            history: context.map(m => ({...m, checks: undefined, fileName: undefined})),
            source: root[teamSource],
            checks,
            task,
            last: restricted || attempts === limit || turns.has(task.name),
          }),
        });
        if (controller.signal.aborted) return;
        if (!res.ok) throw Error(String(res.status));
        const result = await res.json();
        if (
          turn.signal.aborted ||
          typeof result.text !== "string" ||
          !result.text.trim()
        )
          throw Error();
        msg = {
          ...base,
          checks,
          text: result.text,
          reply: result.reply ?? task.target,
        };
      } catch (error) {
        if (controller.signal.aborted) return;
        const stopped = turn.signal.aborted || skipped.current.has(task.name);
        msg = {
          ...base,
          issue: stopped ? "stopped" : "failed",
          text: stopped ? "Reply stopped"
            : error instanceof Error && error.message === "429" ? "Service busy. Retry shortly."
            : error instanceof Error && error.name === "TimeoutError" ? "Reply timed out"
            : "Couldn’t generate a reply",
        };
      }
      if (controller.signal.aborted) return;
      msg.at = eventTime();
      thread =
        retryId === undefined
          ? [...thread, msg]
          : thread.map((m) => (m.id === retryId ? msg : m));
      commit(thread);
      const previous = turns.get(task.name) || 0;
      turns.set(task.name, msg.issue ? 2 : previous + 1);
      queue =
        restricted || msg.issue || previous > 0
          ? rest
          : dispatch(msg, team, thread, rest, turns);
      // Let all invited members answer before any follow-up.
      queue.sort((a, b) => (turns.get(a.name) || 0) - (turns.get(b.name) || 0));
    }
    currentTurn.current = null;
    setQueued([]);
    setBusy("");
    run.current = null;
    say(
      attempts >= limit
        ? "Six replies reached. Send a follow-up to continue."
        : "",
    );
  }
  async function attach(file: File, photo: boolean) {
    const request = {chat: active.id, name: file.name.slice(0, 120)};
    stage(request);
    say("");
    show(false);
    try {
      if (photo && (!/^image\/(png|jpeg|webp|gif)$/.test(file.type) || file.size > 15000000))
        throw Error("Choose a PNG, JPEG, WebP or GIF up to 15 MB.");
      const source: TeamSource = photo
        ? { kind: "photo", url: await shrinkPicture(file) }
        : { kind: "document", ...await readDocument(file) };
      stage(current => current === request ? {...request, source} : current);
    } catch (error) {
      stage(current => current === request ? {...request, error: error instanceof Error && error.name === "Error"
        ? error.message : "Could not read this attachment."} : current);
    }
  }
  function send() {
    const question = draft.trim();
    const text = file && (!question || isGreeting(question) || !question.replace(/@[\p{L}\p{N}_]+/gu,"").trim())
      ? (question + " Review this attachment together and share your findings.").trim()
      : question;
    if (!ready || !loaded || !model || model === "Unavailable") return;
    const unknown = [...text.matchAll(/(?<![\w@])@([\p{L}\p{N}_]+)/gu)].find(
      ([, name]) =>
        name.toLowerCase() !== "everyone" &&
        !team.some((a) => a.name.toLowerCase() === name.toLowerCase()),
    );
    if (unknown) {
      say(
        "@" +
          unknown[1] +
          " is not in this chat. Open chat details to invite them.",
      );
      return;
    }
    if (run.current) stop();
    const msg = {
      id: (history.at(-1)?.id ?? 0) + 1,
      at: eventTime(),
      from: "You",
      text,
      reply: reply?.id,
      ...(file?.source ? {fileName:file.name, [teamSource]:file.source} : {}),
    };
    following.current = true;
    setAway(false);
    setQuery("");
    setSearch(false);
    const messages = [...history, msg];
    commit(messages);
    stage(undefined);
    write("");
    quote(undefined);
    show(false);
    void discuss(messages, dispatch(msg, team, messages, [], new Map()));
    input.current?.focus();
  }
  function editor(m: Member) {
    edit(m);
    setForm(m);
    open(false);
    dialog.current?.showModal();
  }
  function select(id: string) {
    open(false);
    if (id === active.id) return;
    stage(undefined);
    if (run.current) stop();
    drafts.current.set(active.id, { text: draft, reply });
    write(drafts.current.get(id)?.text || "");
    quote(drafts.current.get(id)?.reply);
    show(false);
    say("");

    setSearch(false);
    setQuery("");
    setAway(false);
    setCopied(undefined);
    following.current = true;
    setWorkspace((w) => ({ ...w, active: id }));
  }
  function create(title: string, names: string[]) {
    const id = crypto.randomUUID();
    const chat = {
      id,
      title,
      members: names,
      history: [],
      pinned: false,
      updatedAt: eventTime(),
    };
    setWorkspace((w) => ({ ...w, chats: [chat, ...w.chats] }));
    select(id);
  }
  function direct(agent: Member) {
    const old = workspace.chats.find(
      (c) => c.members.length === 1 && c.members[0] === agent.name,
    );
    if (old) select(old.id);
    else create(agent.name, [agent.name]);
  }
  function saveSettings(title: string, names: string[]) {
    if (settings) {
      if (run.current) stop();

      setWorkspace((w) =>
        updateChat(w, settings.id, { title, members: names }),
      );
    } else create(title, names);
    configure(undefined);
  }
  const revised = editAgent(workspace, editing?.name || "", form);
  const valid = validDirectory(revised.agents);
  function save() {
    if (!valid || busy) return;
    setWorkspace(revised);

    dialog.current?.close();
  }
  const match = draft.match(/(?:^|\s)@([\p{L}\p{N}_]*)$/u);
  const choices = team.filter(
    (a) => !match || a.name.toLowerCase().startsWith(match[1].toLowerCase()),
  );
  function mention(name: string) {
    const prefix = match ? draft.slice(0, -1 - match[1].length) : draft;
    write(
      (
        prefix +
        (prefix && !prefix.endsWith(" ") ? " " : "") +
        "@" +
        name +
        " "
      ).slice(0, 1000),
    );
    show(false);
    input.current?.focus();
  }
  function jump(id: number) {
    setSearch(false);
    setQuery("");
    requestAnimationFrame(() => {
      const el = document.getElementById("msg" + id);
      el?.scrollIntoView({ block: "center" });
      el?.focus({ preventScroll: true });
    });
  }
  const plan = !busy && !search ? proposal(active.id, history, all, decisions) : null;
  const room = plan && plan.lines.find(l => l.kind === "venue");
  const marshal = team.find(member => member.role === "Marshal lead");
  const canUpdate = running && marshal && history.findLast(m => m.from === "You")?.text === kickoff;
  function prefill(text: string) {
    write(text);
    quote(undefined);
    input.current?.focus();
  }
  const visible = history.filter((m) =>
    (m.from + " " + m.text).toLowerCase().includes(query.trim().toLowerCase()),
  );
  return (
    <div className="teams-root" data-assistant-mode="fullscreen"><div className="teams-main" data-embedded={!!onHistory}
      onKeyDown={(e) => {
        if (e.key === "Escape" && menu) {
          e.preventDefault();
          e.stopPropagation();
          show(false);
          input.current?.focus();
          return;
        }
        if (
          e.key === "Escape" &&
          !(e.target as HTMLElement).closest("dialog")
        ) {
          show(false);
          open(false);
          setQuery("");
          setSearch(false);
        }
      }}
    >
      {drawer && (
        <button
          aria-label="Close agent list"
          className="shade"
          onClick={() => open(false)}
        />
      )}
      <ConversationHistoryPanel
        directoryOnly={!!onHistory}
        onLeave={() => {
          if (confirm("Clear all temporary agent chats and reload Compass?")) { stop(); location.reload(); }
        }}
        workspace={workspace}
        drawer={drawer}
        close={() => open(false)}
        select={select}
        editor={editor}
        direct={direct}
        mention={mention}
        busy={!!busy}
        remote={remote}
        configure={() => {
          open(false);
          configure(null);
        }}
        togglePin={(id) =>
          setWorkspace((w) =>
            updateChat(w, id, {
              pinned: !w.chats.find((c) => c.id === id)!.pinned,
            }),
          )
        }
      />
      {settings !== undefined && (
        <ChatSettings
          chat={settings ?? undefined}
          agents={workspace.agents}
          close={() => configure(undefined)}
          save={saveSettings}
        />
      )}
      <section>
        <div className="row heading agent-identity-header">
          <button type="button" aria-label="Back to Ask Compass" title="Back to Ask Compass" onClick={onBack}><ArrowLeft size={18}/></button>
          <button type="button" className={onHistory ? "" : "mobile"} aria-label={onHistory ? "Toggle conversation history" : "Open chats"} aria-expanded={onHistory ? historyOpen : drawer} title="Conversation history" onClick={onHistory ?? (() => open(!drawer))}><History size={17}/></button>
          <button
            className="group agent-identity-trigger"
            title="Rename chat or invite agents"
            aria-label="Chat details"
            onClick={() => configure(active)}
          >
            <Faces names={active.members} />
            <span>
              <strong className="agent-identity-name">{active.title}</strong>
              <small>
                {team.length === 1 ? team[0].role : active.members.join(", ")}
              </small>
            </span>
            <ChevronDown size={16} />
          </button>
          {onHistory && <button aria-label="Manage agents" title="Manage agents" onClick={() => open(!drawer)}><UsersRound size={18}/></button>}
          <button
            aria-label="Search messages"
            title="Search messages"
            onClick={() => {
              setSearch(!search);
              setQuery("");
            }}
          >
            <Search />
          </button>
          <button
            title="Clear chat"
            aria-label="Clear chat"
            disabled={!!busy || !history.length}
            onClick={() => {
              if (confirm("Clear this chat? Your agents will stay.")) {
                setQuery("");
                setSearch(false);
                commit([]);
                stage(undefined);
                drafts.current.delete(active.id);
                quote(undefined);
                say("");

                write("");
              }
            }}
          >
            <RotateCcw />
          </button>
          {actions}
        </div>
        {search && (
          <div className="find">
            <input
              type="search"
              aria-label="Search this group"
              placeholder="Find a message or name"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                if (log.current) log.current.scrollTop = 0;
              }}
            />
            <small>{visible.length} found</small>
            <button
              aria-label="Close search"
              onClick={() => {
                setSearch(false);
                setQuery("");
              }}
            >
              <X />
            </button>
          </div>
        )}
        <div
          onScroll={(e) => {
            const el = e.currentTarget;
            following.current =
              el.scrollHeight - el.scrollTop - el.clientHeight < 60;
            setAway(!following.current);
          }}
          className="log"
          ref={log}
          role="log"
          aria-label="Team conversation"
        >
          {!history.length && running && (
            <div className="intro runIntro">
              <h2>{eventName}</h2>
              <p>Friday, 8 January 2027, 4 to 5 pm</p>
              <p>Find a room for 110 runners, 8 marshals and 2 staff. Check class times and deadlines before you decide.</p>
              <div className="runMembers" aria-label="Mention a group member">
                {team.map(a => <button key={a.name} title={a.job} aria-label={"Ask " + a.name} onClick={() => mention(a.name)}>
                  <Avatar name={a.name}/><span><strong>{a.name}</strong><small>{a.role}</small></span>
                </button>)}
              </div>
              <button className="primary" disabled={!!draft.trim() || !!file} onClick={() => prefill(kickoff)}>
                Prepare team message <ArrowRight size={20} strokeWidth={1.75} aria-hidden />
              </button>
            </div>
          )}
          {!history.length && !running && (
            <div className="intro">
              <h2>
                {team.length === 1
                  ? "Chat with " + team[0].name
                  : "Bring a question to the team"}
              </h2>
              <p>
                {team.length === 1
                  ? team[0].role
                  : "Ask everyone, or mention one agent. Select the chat name to invite others."}
              </p>
              <button
                className="example"
                onClick={() => {
                  write(
                    team.length === 1
                      ? "How would you improve a 90-second campus map demo?"
                      : example,
                  );
                  input.current?.focus();
                }}
              >
                {team.length === 1
                  ? "How would you improve a 90-second campus map demo?"
                  : example}
                <ChevronRight />
              </button>
            </div>
          )}
          {visible.map((m, index) => {
            const parent = m.reply
              ? history.find((p) => p.id === m.reply)
              : null;
            const people = tags(m.text, team);
            return (
              <div key={m.id}>
                {m.at &&
                  new Date(m.at).toDateString() !==
                    new Date(visible[index - 1]?.at || 0).toDateString() && (
                    <div className="day">
                      <span>
                        {new Date(m.at).toDateString() ===
                        new Date().toDateString()
                          ? "Today"
                          : new Date(m.at).toLocaleDateString()}
                      </span>
                    </div>
                  )}
                <article
                  tabIndex={-1}
                  data-you={m.from === "You"}
                  id={"msg" + m.id}
                >
                  <Avatar name={m.from} />
                  <div className="body">
                    <div className="bubble">
                      <div className="by">
                        <div>
                          <b>{m.from}</b>
                          {m.role && (
                            <small className="identity">{m.role}</small>
                          )}
                        </div>
                      </div>
                      {parent && (
                        <button
                          className="quote"
                          onClick={() => jump(parent.id)}
                        >
                          <b>{parent.from}</b>
                          <span>{parent.text}</span>
                        </button>
                      )}
                      {m.fileName && <FileLabel name={m.fileName} source={m[teamSource]} />}
                      <div className="text">
                        {m.text.split(/(@[\p{L}\p{N}_]+)/gu).map((s, i) =>
                          s.startsWith("@") &&
                          people.some(
                            (n) => n.toLowerCase() === s.slice(1).toLowerCase(),
                          ) ? (
                            <button
                              className="inlineTag"
                              key={i}
                              onClick={() =>
                                mention(
                                  people.find(
                                    (n) =>
                                      n.toLowerCase() ===
                                      s.slice(1).toLowerCase(),
                                  )!,
                                )
                              }
                            >
                              {s}
                            </button>
                          ) : (
                            s
                          ),
                        )}
                      </div>
                      {!!m.checks?.length && (
                        <details className="campusChecks">
                          <summary>Demo sources: {m.checks.map(c => c.source).join(" + ")}</summary>
                          {m.checks.map(c => <p key={c.source}><strong>{c.source}</strong> {c.detail}</p>)}
                        </details>
                      )}
                      {m.issue &&
                        m.reply &&
                        team.some((a) => a.name === m.from) && (
                          <button
                            className="retry"
                            disabled={!!busy}
                            onClick={() =>
                              void discuss(
                                history,
                                [{ name: m.from, target: m.reply! }],
                                m.id,
                              )
                            }
                          >
                            <RotateCcw size={16} />
                            Retry {m.from}
                          </button>
                        )}
                      {m.at && (
                        <time dateTime={new Date(m.at).toISOString()}>
                          {new Date(m.at).toLocaleTimeString("en-GB", {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </time>
                      )}
                    </div>
                    {!m.issue && (
                      <div className="tools">
                        <button
                          title="Copy"
                          aria-label={"Copy message " + m.id}
                          onClick={async () => {
                            try {
                              await navigator.clipboard.writeText(m.text);
                              setCopied(m.id);
                              setTimeout(
                                () =>
                                  setCopied((id) =>
                                    id === m.id ? undefined : id,
                                  ),
                                1800,
                              );
                            } catch {
                              say(
                                "Copy unavailable. Select the message text to copy it.",
                              );
                            }
                          }}
                        >
                          {copied === m.id ? (
                            <Check size={16} />
                          ) : (
                            <Copy size={16} />
                          )}
                        </button>
                        <button
                          title="Reply"
                          className="replyAction"
                          aria-label={"Reply to " + m.from + " message " + m.id}
                          onClick={() => {
                            quote(m);
                            if (!file || file.fromReply) {
                              stage(m.fileName && m[teamSource]
                                ? {chat:active.id, name:m.fileName, source:m[teamSource], fromReply:true}
                                : undefined);
                            }
                            input.current?.focus();
                          }}
                        >
                          <Reply size={16} />
                          Reply
                        </button>
                        {team.some((a) => a.name === m.from) && (
                          <button
                            aria-label={
                              "Tag " + m.from + " from message " + m.id
                            }
                            onClick={() => mention(m.from)}
                          >
                            <AtSign size={16} />
                            {m.from}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </article>
              </div>
            );
          })}
          {busy && !search && (
            <div className="replyProgress" role="status" aria-label={busy + " is responding"}>
              <Avatar name={busy} />
              {busy}
              <span aria-hidden="true"><i /><i /><i /></span>
            </div>
          )}
          {plan && (
            <section className="handoff" aria-label="Compass event draft">
              <strong>{plan.name || "Club event"}</strong>
              <p>{plan.organisers}, {dateLabel(plan.date)}, {plan.start}-{plan.end}</p>
              <p>{plan.participants} people{room && plan.lines.length === 1 && <>, {room.venueId}, about {VENUE_BY_ID[room.venueId].capacity} seats</>}</p>
              <small>Demo draft. Review the room and team notes before submitting.</small>
              <div className="actions">
                <button className="primary" onClick={() => openEventApplication(plan)}>
                  Send to Compass <ArrowRight size={20} strokeWidth={1.75} aria-hidden />
                </button>
                {canUpdate && <button disabled={!!draft.trim() || !!file} onClick={() => prefill(extraRunners(marshal.name))}>Add 10 runners</button>}
              </div>
            </section>
          )}
        </div>
        <div className="bottom">
          {away && (
            <button
              aria-label="Jump to latest"
              className="latest"
              onClick={() => {
                setQuery("");
                setSearch(false);
                following.current = true;
                requestAnimationFrame(() => {
                  if (log.current)
                    log.current.scrollTop = log.current.scrollHeight;
                });
              }}
            >
              <ArrowDown />
            </button>
          )}
          {model === "Unavailable" ? (
            <div className="sourceNote" role="alert">Agent replies unavailable.
              <button onClick={reconnect}>Reconnect</button>
            </div>
          ) : !model ? <div className="sourceNote" role="status">Connecting…</div> : null}
          <div className="sourceNote">
            <small>Demo campus data. Use fictional details only.</small>
          </div>
          {warning && <p role="alert">{warning}</p>}
          <div className="status" role="status">{!busy && status}</div>
          <div className="composer">
            {menu &&
              (choices.length > 0 ||
                (team.length > 1 &&
                  "everyone".startsWith(match?.[1].toLowerCase() || ""))) && (
                <div ref={mentionList} className="choices">
                  {team.length > 1 &&
                    "everyone".startsWith(match?.[1].toLowerCase() || "") && (
                      <button onClick={() => mention("everyone")}>
                        <AtSign />
                        @everyone
                      </button>
                    )}
                  {choices.map((a) => (
                    <button key={a.name} onClick={() => mention(a.name)}>
                      <Avatar name={a.name} />
                      <span>
                        @{a.name}
                        <small>{a.role}</small>
                      </span>
                    </button>
                  ))}
                </div>
              )}
            {reply && (
              <div className="row">
                <span className="quote">
                  Replying to {reply.from}: {reply.text}
                </span>
                <button
                  aria-label="Cancel reply"
                  onClick={() => {quote(undefined); if (file?.fromReply) stage(undefined);}}
                >
                  <X />
                </button>
              </div>
            )}
            {file && <div className="filePreview">
              <div>
                <FileLabel name={file.name} source={file.source} />
                <small role={file.error ? "alert" : "status"}>
                  {file.error || (reading ? "Reading on this device…" :
                    (file.source?.kind === "document" ? file.source.truncated ? "First 10,000 characters" : "Extracted text" : "Photo") +
                    " will go to each responding agent when you send.")}
                </small>
              </div>
              <button type="button" aria-label="Remove attachment" onClick={() => stage(undefined)}><X /></button>
            </div>}
            <textarea
              aria-label="Message"
              ref={input}
              onPaste={e => {
                const item = e.clipboardData.files[0];
                if (item && !reading) {
                  e.preventDefault();
                  void attach(item, item.type.startsWith("image/"));
                }
              }}
              rows={1}
              maxLength={1000}
              value={draft}
              placeholder={"Message " + active.title + "…"}
              onChange={(e) => {
                write(e.target.value);
                show(/(?:^|\s)@[\p{L}\p{N}_]*$/u.test(e.target.value));
              }}
              onKeyDown={(e) => {
                if (
                  e.key === "Enter" &&
                  !e.shiftKey &&
                  !e.nativeEvent.isComposing
                ) {
                  e.preventDefault();
                  if (
                    menu &&
                    choices.length === 0 &&
                    match &&
                    "everyone".startsWith(match[1].toLowerCase())
                  )
                    mention("everyone");
                  else if (menu && choices.length === 1)
                    mention(choices[0].name);
                  else send();
                }
              }}
            />
            <div className="row fileActions">
              <AttachmentMenu disabled={reading} onSelect={attach} />
              <button
                ref={mentionButton}
                className="mention"
                aria-expanded={menu}
                aria-label="Mention agent"
                onClick={() => show(!menu)}
              >
                <AtSign />
              </button>
              {busy && (
                <details className="replyControls" key={busy}
                  onBlur={e => {
                    if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false;
                  }}
                  onKeyDown={e => {
                    if (e.key === "Escape") {
                      e.currentTarget.open = false;
                      e.currentTarget.querySelector("summary")?.focus();
                      e.stopPropagation();
                    }
                  }}>
                  <summary aria-label="Reply controls" title="Reply controls"><Ellipsis /></summary>
                  <div>
                    <button onClick={() => stopOne(busy)}>Stop {busy}</button>
                    {queued.map(name => (
                      <button key={name} onClick={() => stopOne(name)}>Skip {name}</button>
                    ))}
                    {draft.trim() && <button onClick={stop}>Stop all</button>}
                  </div>
                </details>
              )}
              {busy && !ready ? (
                <button aria-label="Stop all" title="Stop all" className="primary send" onClick={stop}>
                  <Square size={16} fill="currentColor" />
                </button>
              ) : (
                <button
                  aria-label={busy ? "Interrupt & send" : "Send"}
                  title={busy ? "Interrupt & send" : "Send"}
                  className="primary send"
                  disabled={!loaded || !ready || !model || model === "Unavailable"}
                  onClick={send}
                >
                  <ArrowUp />
                </button>
              )}
            </div>
          </div>
        </div>
      </section>
      <dialog ref={dialog} {...dismissOnBackdrop} aria-labelledby="editor">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <div className="row">
            <h2 id="editor">{editing?.name ? "Edit agent" : "Add agent"}</h2>
            <button
              type="button"
              aria-label="Close"
              onClick={() => dialog.current?.close()}
            >
              <X />
            </button>
          </div>
          <label>
            Name
            <input
              required
              maxLength={20}
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </label>
          <small>
            Choose a unique @name starting with a letter. No spaces. You,
            Everyone and None are reserved.
          </small>
          <label>
            Identity
            <input
              required
              maxLength={48}
              placeholder="e.g. Debate coach"
              value={form.role}
              onChange={(e) => setForm({ ...form, role: e.target.value })}
            />
          </label>
          <label>
            Work instructions
            <textarea
              required
              rows={5}
              maxLength={400}
              placeholder="What should this agent do? Who should they consult?"
              value={form.job}
              onChange={(e) => setForm({ ...form, job: e.target.value })}
            />
          </label>
          {form.name &&
            workspace.agents.some(
              (a) =>
                a.name !== editing?.name &&
                a.name.toLowerCase() === form.name.toLowerCase(),
            ) && <p role="alert">This name is taken.</p>}
          <div className="row">
            {editing?.name &&
              (workspace.chats.some((c) => c.members.includes(editing.name)) ? (
                <small>
                  Edits apply to every chat with this agent. Remove members in
                  Chat details.
                </small>
              ) : (
                <button
                  type="button"
                  className="danger"
                  onClick={() => {
                    if (
                      confirm(
                        "Remove " + editing.name + " from your agent list?",
                      )
                    ) {
                      setWorkspace((w) => ({
                        ...w,
                        agents: w.agents.filter((a) => a.name !== editing.name),
                      }));
                      dialog.current?.close();
                    }
                  }}
                >
                  Remove agent
                </button>
              ))}
            <button className="primary" disabled={!valid}>
              Save agent
            </button>
          </div>
        </form>
      </dialog>
    </div></div>
  );
}
