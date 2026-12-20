"use client";

import { useId, useLayoutEffect, useRef } from "react";
import { FileText, ImagePlus, Plus } from "lucide-react";

export function AttachmentMenu({ disabled, onSelect }: {
  disabled: boolean;
  onSelect: (file: File, photo: boolean) => void;
}) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const photo = useRef(true);

  useLayoutEffect(() => {
    const button = trigger.current!;
    const popup = menu.current!;
    const composer = button.closest(".chat-composer, .composer") ?? button;
    const viewport = window.visualViewport;
    function position() {
      const rect = composer.getBoundingClientRect();
      const x = viewport?.offsetLeft ?? 0;
      const y = viewport?.offsetTop ?? 0;
      const right = x + (viewport?.width ?? document.documentElement.clientWidth);
      const bottom = y + (viewport?.height ?? window.innerHeight);
      const width = Math.min(240, right - x - 16);
      const above = rect.top - y - 16;
      const below = bottom - rect.bottom - 16;
      const up = above >= 144 || above >= below;
      Object.assign(popup.style, {
        position: "fixed", inset: "auto", margin: "0",
        left: Math.max(x + 8, Math.min(rect.left, right - width - 8)) + "px",
        top: up ? "auto" : rect.bottom + 8 + "px",
        bottom: up ? window.innerHeight - rect.top + 8 + "px" : "auto",
        width: width + "px", maxHeight: Math.max(48, up ? above : below) + "px",
      });
    }
    const observer = new ResizeObserver(position);
    observer.observe(composer);
    popup.addEventListener("beforetoggle", position);
    window.addEventListener("resize", position);
    window.addEventListener("scroll", position, true);
    viewport?.addEventListener("resize", position);
    viewport?.addEventListener("scroll", position);
    return () => {
      observer.disconnect();
      popup.removeEventListener("beforetoggle", position);
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", position, true);
      viewport?.removeEventListener("resize", position);
      viewport?.removeEventListener("scroll", position);
    };
  }, []);

  function pick(image: boolean) {
    menu.current?.hidePopover();
    photo.current = image;
    const input = picker.current!;
    input.accept = image ? "image/png,image/jpeg,image/webp,image/gif" : ".pdf,.docx,.txt,.md,.csv";
    input.click();
  }
  const row = "press flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm hover:bg-surface-2";
  return <>
    <input ref={picker} type="file" hidden onChange={event => {
      const file = event.target.files?.[0];
      event.target.value = "";
      if (file) onSelect(file, photo.current);
    }} />
    <button ref={trigger} type="button" popoverTarget={id} aria-label="Add attachments or tools" title="Add attachments or tools" disabled={disabled} className="press grid h-11 w-11 shrink-0 place-items-center rounded-full text-label hover:bg-surface-2 disabled:opacity-40">
      <Plus size={20} strokeWidth={1.75} />
    </button>
    <div ref={menu} id={id} popover="auto" aria-label="Attachments" className="composer-menu-popover compass-assistant-surface overflow-y-auto bg-surface p-1.5 text-label">
      <button type="button" onClick={() => pick(true)} aria-label="Attach an event poster or screenshot" className={row}>
        <ImagePlus size={20} strokeWidth={1.75} /> Add photo
      </button>
      <button type="button" onClick={() => pick(false)} aria-label="Add file" className={row}>
        <FileText size={20} strokeWidth={1.75} className="shrink-0" />
        <span>Add file<small className="block text-xs text-label-2">PDF, DOCX, TXT, MD, CSV</small></span>
      </button>
    </div>
  </>;
}
