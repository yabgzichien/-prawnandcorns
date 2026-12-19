"use client";

import { themeTour } from "@/lib/tour-theme";
import { silentRoomPreview } from "@/lib/live-tour";
import { photoOnly } from "@/lib/reply-places";
import { ArrowLeft, ScanEye } from "lucide-react";
import { createContext, useContext, useRef, useState } from "react";

export const CallPreview = createContext<((id: string) => boolean) | null>(null);

const previews = new Map<string,string>([
  ...Array.from(photoOnly, ([id, names]): [string,string] => ["scene-" + id, names[0]]),
  ["A3", "A3 library entrance"], ["CANTEEN", "D6 front"],
  ["LY3", "LY3 front"], ["B1", "B1 cafeteria"], ["TRACK", "Track and Field"],
]);

// Only destinations verified against the local tour. A building match alone
// never supplies a photo for one of its classrooms.
const roomPreviews = new Map([["A3-LIB", "A3"], ["CANTEEN", "CANTEEN"], ["LY3", "LY3"]]);

export function CampusTour({ place, room, from }: { place?: string; room?: string; from?: "chat" | "timetable" | "booking" }) {
  const openInCall = useContext(CallPreview);
  const dialog = useRef<HTMLDialogElement>(null);
  const [scene, setScene] = useState<string | null>(null);
  const silent = from === "booking" ? silentRoomPreview(room) : undefined;
  if (from === "booking" && !silent) return null;
  if (!silent && room && (!place || roomPreviews.get(room) !== place)) return null;
  if (place && !previews.has(place)) return null;
  if (!place && from && !silent) return null;
  const id = silent?.id ?? place ?? "campus";
  const label = silent?.label ?? previews.get(id) ?? "campus overview";
  if (process.env.NEXT_PUBLIC_LOCAL_TOUR !== "yes") return null;

  return <>
    {silent && <p className="t-caption">{silent.exact ? "Actual room photo" : "Same room type, photographed in N206"}</p>}
    <button type="button" aria-haspopup={openInCall ? undefined : "dialog"} title={`Preview ${label} in 360°`}
      aria-label={from ? "Preview in 360°" : `Preview ${label} in 360°`}
      className={from ? "press btn btn-sm btn-tint min-h-11" : "press glass h-11 shrink-0 rounded-full px-2.5 max-[370px]:min-w-11 max-[370px]:px-1 text-sm font-semibold text-accent"}
      onClick={() => {
        if (openInCall?.(id)) return;
        setScene(id);
        dialog.current?.showModal();
      }}>
      {from ? <><ScanEye size={16} aria-hidden />Preview in 360°</> : <>360°<span className="hidden sm:inline"> {id === "campus" ? "Campus" : label}</span></>}
    </button>
    <dialog ref={dialog} aria-label="360° campus preview"
      className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none overflow-hidden bg-surface p-0 text-label open:flex open:flex-col"
      onClose={() => setScene(null)}
      onKeyDown={event => event.stopPropagation()}>
      <div className="flex shrink-0 items-center justify-between border-b border-sep px-3 pt-[env(safe-area-inset-top)]">
        <button type="button" onClick={() => dialog.current?.close()}
          className="press flex min-h-11 items-center gap-2 text-sm font-semibold text-accent">
          <ArrowLeft size={18} aria-hidden /> Back to {from ?? "map"}
        </button>
        <span className="text-xs text-label-2">{silent?.label ?? "360° campus photos"}</span>
      </div>
      {scene && <iframe title="XMUM panoramic tour" className="min-h-0 w-full flex-1 border-0"
        onLoad={event => {
          // Keyboard events inside the same-origin viewer stay in its document.
          const doc = event.currentTarget.contentDocument;
          themeTour(doc);
          doc?.addEventListener("keydown", key => {
            if (key.key === "Escape" && !doc.fullscreenElement && !key.defaultPrevented) {
              key.preventDefault();
              dialog.current?.close();
            }
          });
        }}
        src={silent ? "/local-tour/silent-room.html" : `/local-tour/viewer.html#${scene}`} allowFullScreen />}
    </dialog>
  </>;
}
