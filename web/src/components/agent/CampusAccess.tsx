"use client";

import { useState } from "react";
import { ConsentSheet } from "@/components/connections/ConsentSheet";
import { useCampus } from "@/lib/sync/CampusProvider";
import { serviceStatus } from "@/lib/campus-access";
import { SYSTEM_LABEL, type SystemId } from "@/lib/world/types";

export function CampusAccess({ systems, latest, expanded, changed, zh }: {
  systems: SystemId[]; zh: boolean; latest: boolean; expanded: boolean; changed: boolean;
}) {
  const campus = useCampus();
  const [asking, setAsking] = useState<SystemId | null>(null);
  if (!systems.length) return null;
  if (!latest) return <p className="text-xs text-label-2">{systems.map(s => SYSTEM_LABEL[s]).join(", ")} (simulated data)</p>;
  return <aside aria-label="Campus data sources" className="max-w-[62ch] text-sm text-label-2">
    {systems.map(system => {
      const enabled = !!campus.connections[system];
      const declined = campus.declined.includes(system);
      const failed = campus.failed.some(f => f.system === system);
      const status = serviceStatus(system, enabled, failed, declined);
      const stamp = campus.snapshot?.fetchedAt[system];
      const last = stamp && new Date(stamp).toLocaleTimeString("en-GB", {hour:"2-digit", minute:"2-digit", timeZone:"Asia/Kuala_Lumpur"});
      const title = failed ? (last ? "Saved records" : "Waiting for data") : status.demo;
      const offer = !enabled && !declined;
      return <details key={system} open={failed || (expanded && offer)} className="rounded-lg">
        <summary className="cursor-pointer py-2 font-medium focus-visible:outline-2">
          {status.label} ({title}){zh ? "，模拟数据" : ", Simulated data"}{enabled && last ? ", " + last + " MYT" : ""}
          {failed ? <span className="ml-2 text-orange">{zh ? "正在等待重试" : "Retry pending"}</span>
            : !enabled && <span className="ml-2 text-accent">{zh ? "同步选项" : "Sync options"}</span>}
        </summary>
        <div className="space-y-1 rounded-xl border border-sep bg-surface px-3 py-2">
          {failed && <p role="status">{zh ? "暂时无法更新。在线时会自动重试。" : "Updates are delayed. We’ll retry automatically while you’re online."}</p>}
          {offer && <p className="font-semibold text-label">{zh ? "连接后会继续核对当前查询。" : "Connect to check this question again."}</p>}
          {!failed && <p>{status.purpose} Official access is unavailable.</p>}
          {!failed && system === "moodle" && <p>Completion is local. Compass cannot upload work. Submit manually on your school’s Moodle.</p>}
          {!enabled && <div className="flex flex-wrap gap-x-3">
            <button type="button" className="press min-h-11 font-semibold text-accent" onClick={() => setAsking(system)}>{declined ? (zh ? "查看同步选项" : "Review sync options") : "Connect " + status.label}</button>
            {!declined && <button type="button" className="press min-h-11" onClick={() => campus.decline(system)}>Not now</button>}
          </div>}
          {enabled && <button type="button" disabled={campus.syncing} className="press min-h-11 font-semibold text-accent" onClick={() => void campus.syncNow()}>{campus.syncing ? "Checking…" : failed ? "Retry now" : "Refresh"}</button>}
          {declined && <p>{zh ? "可以继续使用模拟数据，也可以提供不含个人信息的内容。" : "Keep using examples or share non-sensitive details here."}</p>}
        </div>
      </details>;
    })}
    {changed && <p>{zh ? "这条回答使用的是先前的记录。" : "This answer uses earlier records."}</p>}
    {asking && <ConsentSheet inlineStatus system={asking} onClose={() => setAsking(null)} onDecline={() => campus.decline(asking)} />}
  </aside>;
}
