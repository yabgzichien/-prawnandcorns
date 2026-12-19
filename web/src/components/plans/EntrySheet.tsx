"use client";

import { createPortal } from "react-dom";
import { Sheet } from "@/components/ui/Sheet";
import { useApp } from "@/lib/state";
import type { EntryDraft } from "@/lib/plans/entries";
import { EntryEditor } from "./EntryEditor";

export type Editor = { draft: EntryDraft; mode: "create" | "edit"; key: number };

export function EntrySheet({ editor, onClose, onDate }: {
  editor: Editor | null;
  onClose: () => void;
  onDate?: (date: string) => void;
}) {
  const { saveEntry, deleteEntry } = useApp();
  if (typeof document === "undefined") return null;
  return createPortal(
    <Sheet open={!!editor} onClose={onClose} label={editor?.mode === "edit" ? "Edit entry" : "Add to calendar"} modalOnDesktop fitContent>
      {editor && (
        <>
          <div className="flex items-center justify-between px-5 pb-2 pt-3 lg:pt-5">
            <h2 className="t-headline">{editor.mode === "edit" ? (editor.draft.kind === "todo" ? "Edit to-do" : editor.draft.kind === "reminder" ? "Edit reminder" : "Edit event") : "Add to your calendar"}</h2>
            <button type="button" onClick={onClose} className="press btn btn-sm btn-plain">Close</button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-4">
            <EntryEditor
              key={editor.key}
              initial={editor.draft}
              mode={editor.mode}
              idPrefix="cal"
              stickyActions
              onCancel={onClose}
              onDelete={editor.draft.id ? () => { deleteEntry(editor.draft.kind, editor.draft.id!); onClose(); } : undefined}
              onSave={(d) => {
                const r = saveEntry(d);
                if (!r.ok) return r;
                onClose();
                if (d.date) onDate?.(d.date);
                return { ok: true };
              }}
            />
          </div>
        </>
      )}
    </Sheet>,
    document.body,
  );
}
