"use client";
import {createContext, useContext, useEffect, useState, useRef} from "react";
import {withCommittee} from "@/lib/run-committee";
import {fresh, readWorkspace, storageKey} from "@/lib/conversations";
import type {Msg} from "@/lib/team";

function useSessionState() {
  const [workspace, setWorkspace] = useState(() => withCommittee(fresh()));
  const drafts = useRef(new Map<string, { text: string; reply?: Msg }>());
  const canSave = useRef(true);
  const restored = useRef(false);
  const [remote, setRemote] = useState(true);
  const [loaded, load] = useState(false);
  const [model, setModel] = useState("");
  const [attempt, retry] = useState(0);
  const [warning, warn] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/teams", { signal: AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]), cache: "no-store" })
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((v) => {
        if (controller.signal.aborted) return;
        if (typeof v.remote !== "boolean") throw Error();
        setRemote(v.remote);
        setModel(v.ready ? v.model : "Unavailable");
        if (!v.remote && !restored.current) {
          restored.current = true;
          try {
            setWorkspace(withCommittee(readWorkspace(localStorage)));
          } catch {
            canSave.current = false;
            warn("Browser storage unavailable. Keep this tab open.");
          }
        }
        load(true);
      })
      .catch(() => {
        if (!controller.signal.aborted) setModel("Unavailable");
      });
    return () => {
      controller.abort();
    };
  }, [attempt]);
  useEffect(() => {
    if (loaded && !remote && canSave.current)
      try {
        localStorage.setItem(storageKey, JSON.stringify(workspace));
      } catch {
        queueMicrotask(() =>
          warn("Changes could not be saved in this browser."),
        );
      }
  }, [loaded, workspace, remote]);

  function reconnect() {
    setModel("");
    retry(n => n + 1);
  }
  return { workspace, setWorkspace, drafts, remote, model, loaded, warning, reconnect };
}
const Context = createContext<ReturnType<typeof useSessionState> | null>(null);
export function useTeamSession() {
  const session = useContext(Context);
  if (!session) throw Error("Missing Teams session");
  return session;
}
export function TeamSession({ children }: {children: React.ReactNode}) {
  const value = useSessionState();
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
