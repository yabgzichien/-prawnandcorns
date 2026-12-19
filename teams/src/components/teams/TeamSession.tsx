"use client";
import {createContext, useContext, useEffect, useState, useRef} from "react";
import Image from "next/image";
import {withCommittee} from "@/lib/run-committee";
import {fresh, readWorkspace, storageKey} from "@/lib/conversations";
import type {Msg} from "@/lib/team";

function useSessionState() {
  const [workspace, setWorkspace] = useState(() => withCommittee(fresh()));
  const drafts = useRef(new Map<string, { text: string; reply?: Msg }>());
  const canSave = useRef(true);
  const [remote, setRemote] = useState(false);
  const [loaded, load] = useState(false);
  const [model, setModel] = useState("");
  const [warning, warn] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/teams", { signal: controller.signal, cache: "no-store" })
      .then((r) => r.json())
      .then((v) => {
        setRemote(v.remote);
        setModel(v.ready ? v.model : "Unavailable");
        if (!v.remote) {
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
  }, []);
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

  return { workspace, setWorkspace, drafts, remote, model, loaded, warning };
}
const Context = createContext<ReturnType<typeof useSessionState> | null>(null);
export function useTeamSession() {
  const session = useContext(Context);
  if (!session) throw Error("Missing Teams session");
  return session;
}
export function TeamSession({ children }: {children: React.ReactNode}) {
  const value = useSessionState();
  const { model, loaded } = value;
  if (model === "Unavailable" || !loaded)
    return (
      <div className="teams-root"><div className="lobby">
        <form onSubmit={(event) => { event.preventDefault(); location.reload(); }}>
          <Image src="/brand/icon-192.png" width={60} height={60} unoptimized alt="" />
          <h1>XMUM Compass</h1>
          {model === "Unavailable" ? (
            <>
              <p role="alert">Can’t connect to the model. Check the server configuration or network.</p>
              <button type="submit">Reconnect</button>
            </>
          ) : <p role="status">Checking connection…</p>}
        </form>
      </div></div>
    );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
