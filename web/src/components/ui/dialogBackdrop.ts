import type { MouseEvent } from "react";

// Padding and the native backdrop both report the dialog as their target.
function outside(event: MouseEvent<HTMLDialogElement>) {
  if (event.target !== event.currentTarget) return false;
  const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect();
  return event.clientX < left || event.clientX >= right ||
    event.clientY < top || event.clientY >= bottom;
}

const startedOutside = new WeakSet<HTMLDialogElement>();

export const dismissOnBackdrop = {
  onPointerDownCapture(event: React.PointerEvent<HTMLDialogElement>) {
    const dialog = event.currentTarget;
    if (event.button === 0 && outside(event)) startedOutside.add(dialog);
    else startedOutside.delete(dialog);
  },
  onClick(event: MouseEvent<HTMLDialogElement>) {
    const dialog = event.currentTarget;
    // A drag or text selection starting inside must not dismiss the form.
    if (startedOutside.delete(dialog) && outside(event)) {
      event.stopPropagation();
      dialog.close("cancel");
    }
  },
};
