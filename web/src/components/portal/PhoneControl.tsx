"use client";

import { useState } from "react";
import { MonitorSmartphone } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { ROOMS_ENABLED, saveRoom } from "@/lib/room/connect";
import { isRoomCode, newRoomCode } from "@/lib/room/mirror";
import { useSavedRoom } from "@/components/shell/RoomLink";
import { PButton, PCard } from "./ui";

/** Lets a teammate run this console from a phone while the laptop stays on Compass. */
export function PhoneControl() {
  const saved = useSavedRoom();
  const [code, setCode] = useState("");
  const typed = code.trim().toLowerCase();
  const title = <span className="inline-flex items-center gap-2"><MonitorSmartphone size={17} className="text-[var(--p-primary)]" aria-hidden />Phone control</span>;

  if (!ROOMS_ENABLED) {
    return <PCard title={title} bodyClass="p-4"><p className="text-[0.85rem] text-[var(--p-muted)]">Not set up. Add the Supabase URL and publishable key to the app settings to trigger events from a phone.</p></PCard>;
  }

  if (saved) {
    const phoneLink = `${window.location.origin}/demo?room=${saved.room}`;
    return (
      <PCard title={title} subtitle={`Room ${saved.room}`} action={<PButton small variant="light" onClick={() => saveRoom(null)}>Leave</PButton>} bodyClass="space-y-2 p-4 text-[0.85rem]">
        {saved.role === "student" ? (
          <>
            <p>This browser is the laptop. Keep Compass open in another tab, then scan this code with the phone camera, or open the link below:</p>
            <div className="w-fit rounded-lg bg-white p-3 ring-1 ring-[var(--p-line)]"><QRCodeSVG value={phoneLink} size={160} role="img" aria-label={`QR code for the phone link, room ${saved.room}`} /></div>
            <p className="break-all rounded-lg bg-[var(--p-panel)] px-3 py-2 font-mono text-[0.82rem]">{phoneLink}</p>
            <PButton small variant="light" onClick={() => void navigator.clipboard?.writeText(phoneLink)}>Copy link</PButton>
          </>
        ) : <p>This device is the phone console. Events you trigger here show up on the laptop.</p>}
      </PCard>
    );
  }

  return (
    <PCard title={title} subtitle="Trigger events from a phone, no tab switching" bodyClass="space-y-3 p-4 text-[0.85rem]">
      <p className="text-[var(--p-muted)]">On the laptop, link a phone. The campus scenario starts fresh in the new room.</p>
      <PButton small onClick={() => saveRoom({ room: newRoomCode(), role: "student" })}>Link a phone</PButton>
      <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); if (isRoomCode(typed)) saveRoom({ room: typed, role: "console" }); }}>
        <label className="min-w-[150px] flex-1">
          <span className="mb-1 block text-[0.78rem] font-semibold">On the phone, room code</span>
          <input value={code} onChange={(e) => setCode(e.target.value)} autoCapitalize="none" autoCorrect="off" spellCheck={false} inputMode="text" className="min-h-[40px] w-full rounded-lg border border-[var(--p-line)] bg-white px-3 font-mono outline-none focus:border-[var(--p-primary)] focus:ring-2 focus:ring-[var(--p-primary-soft)]" />
        </label>
        <PButton small type="submit" disabled={!isRoomCode(typed)}>Join</PButton>
      </form>
    </PCard>
  );
}
