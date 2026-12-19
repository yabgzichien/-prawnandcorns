import { fetchLibraryDay } from "./client";
import { SLOTS, type LibraryBooking } from "./policy";
import type { RoomOption } from "./search";
import { getTriggeredEvents } from "../world/storage";

export async function bookAvailableRoom(
  { roomId, date, slot, people }: RoomOption,
  book: (roomId: string, date: string, slot: number, people?: number) => { ok: true; booking: LibraryBooking } | { ok: false; error: string },
  signal?: AbortSignal,
) {
  try {
    const day = await fetchLibraryDay(date, getTriggeredEvents(), signal);
    if (signal?.aborted) return { ok: false, error: "Booking cancelled." } as const;
    if (day.date !== date || day.rooms.find(r => r.id === roomId)?.slots[slot]?.status !== "available") {
      return { ok: false, error: roomId + " at " + SLOTS[slot].start + " is no longer free. Ask again for fresh options." } as const;
    }
  } catch {
    return { ok: false, error: "The library booking system did not answer. Try again in a moment." } as const;
  }
  return book(roomId, date, slot, people);
}
