import { Info } from "lucide-react";
import type { ReactNode } from "react";

export function CardInfo({ label, children }: { label: string; children: ReactNode }) {
  return (
    <details className="group pointer-events-none absolute inset-x-0 bottom-0 z-10">
      <summary className="pointer-events-auto ml-auto grid size-6 cursor-pointer list-none place-items-center rounded-full text-label-2 hover:bg-surface-2 group-open:bg-surface-2 [&::-webkit-details-marker]:hidden">
        <Info size={17} aria-hidden="true" />
        <span className="sr-only">{label}</span>
      </summary>
      <p className="t-caption pointer-events-auto absolute right-0 bottom-full mb-1 w-full max-w-sm rounded-xl border border-sep bg-surface px-3 py-2 shadow-md">{children}</p>
    </details>
  );
}
