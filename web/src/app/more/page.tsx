"use client";

import Link from "next/link";
import Image from "next/image";
import { ChevronRight, Plug, RotateCcw, SunMoon } from "lucide-react";
import { useState } from "react";
import { useApp } from "@/lib/state";
import { ThemeControl } from "@/components/shell/ThemeControl";
import { PwaInstall } from "@/components/shell/PwaInstall";
import { PageHeader } from "@/components/ui/kit";

export default function MorePage() {
  const { resetDemo } = useApp();
  const [confirm, setConfirm] = useState(false);
  return <div className="mx-auto max-w-2xl">
    <PageHeader title="More" />
    <section className="card mb-4 flex items-center gap-3 p-4" aria-label="About Compass">
      <Image src="/brand/corn-prawn-logo.png" alt="" width={52} height={52} className="shrink-0 object-contain" />
      <div className="min-w-0 flex-1"><h2 className="text-base font-semibold">XMUM Compass</h2><p className="t-caption">Campus assistant</p></div>
    </section>
    <h2 className="mb-2 px-1 text-sm font-semibold text-label-2">Settings</h2>
    <section className="card divide-y divide-sep px-3" aria-label="Settings">
      <Link href="/connections" className="group press -mx-1 grid min-h-14 grid-cols-[21px_minmax(0,1fr)_auto] items-center gap-x-3 rounded-xl px-2 py-2 hover:bg-surface-2"><Plug size={21} className="shrink-0 text-accent" aria-hidden /><span className="min-w-0 flex-1 font-medium">Connections</span><ChevronRight size={18} className="text-label-2 transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden /></Link>
      <div className="-mx-1 grid min-h-14 grid-cols-[21px_minmax(0,1fr)_auto] items-center gap-x-3 rounded-xl px-2 py-2" data-appearance-row><SunMoon size={21} className="shrink-0 text-accent" aria-hidden /><span className="min-w-0 break-words font-medium">Appearance</span><ThemeControl /></div>
      <PwaInstall />
    </section>
    <h2 className="mb-2 mt-5 px-1 text-sm font-semibold text-label-2">Demo data</h2>
    <section className="card p-3" aria-label="Demo data">
      <button type="button" onClick={() => setConfirm(true)} className="press flex min-h-11 w-full items-center gap-3 rounded-xl px-2 text-left font-medium text-red"><RotateCcw size={19} aria-hidden />Reset demo</button>
      {confirm && <div className="mt-2 space-y-3 rounded-xl bg-surface-2 p-3"><p className="text-sm">Clear saved chats, plans and demo preferences on this device?</p><div className="flex flex-wrap gap-2"><button type="button" className="btn btn-plain press" onClick={() => setConfirm(false)}>Cancel</button><button type="button" className="btn btn-primary press" onClick={() => { resetDemo(); setConfirm(false); }}>Confirm reset</button></div></div>}
      <p className="t-caption px-2 pb-1">Student and academic data are fictional. University integrations are simulated. Compass is not connected to real Moodle, Academic Centre or other private university systems.</p>
    </section>
  </div>;
}
