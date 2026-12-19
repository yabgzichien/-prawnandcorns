"use client";

import Link from "next/link";
import { Box, Navigation } from "lucide-react";
import type { ClassSession } from "@/lib/data/academics";
import { ROOM_BY_CODE } from "@/lib/data/campus";
import { resolveWalkStop } from "@/lib/navigation/route";
import { findSpace } from "@/lib/data/interiors";
import { useCampus } from "@/lib/sync/CampusProvider";
import { CampusTour } from "./CampusTour";

export function ClassDirections({ session, onNavigate }: { session: ClassSession; onNavigate?: () => void }) {
  const { data } = useCampus();
  if (process.env.NEXT_PUBLIC_LOCAL_TOUR !== "yes" || session.status === "cancelled") return null;
  const current = data.classes.find(c => c.id === session.id);
  if (!current || current.status === "cancelled" || current.room !== session.room ||
      current.day !== session.day || current.start !== session.start) {
    return <p className="t-caption">This class has changed. Check the timetable for the latest location.</p>;
  }
  const room = ROOM_BY_CODE[current.room];
  if (!room) return <p className="t-caption">No campus location available for this class.</p>;
  const code = encodeURIComponent(room.code);
  const map = "/hub?section=map&focus=" + code;
  const inside = findSpace(room.code, room.place);
  const walk = resolveWalkStop(room.code);
  return <div role="group" aria-label={`Directions for ${room.code}`} className="space-y-1.5">
    <div className="flex flex-wrap gap-2 [&>*]:min-h-11! max-sm:[&>*]:grow">
      {walk?.stop.building === room.place && <Link href={map + "&walkTo=" + code} prefetch={false} onClick={onNavigate}
        className="press btn btn-sm btn-primary min-h-11"><Navigation size={15} aria-hidden />Navigate</Link>}
      <CampusTour place={room.place} room={room.code} from={onNavigate ? "chat" : "timetable"} />
      {inside && <Link href={map + "&inside=" + encodeURIComponent(room.place) + "&room=" + code}
        prefetch={false} onClick={onNavigate} className="press btn btn-sm btn-plain min-h-11"><Box size={15} aria-hidden />View inside</Link>}
    </div>
  </div>;
}
