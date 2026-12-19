/** Browser microphone errors in plain words, so a demo laptop without a mic does not show "Requested device not found". */
export function micMessage(error: unknown): string {
  const name = error instanceof DOMException || (error instanceof Error && "name" in error) ? (error as Error).name : "";
  if (name === "NotAllowedError" || name === "SecurityError") return "Microphone permission denied. Allow the microphone for this site, then try again.";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "No microphone found. Plug in or turn on a microphone, then try again.";
  if (name === "NotReadableError" || name === "AbortError") return "The microphone is busy in another app. Close it there, then try again.";
  return error instanceof Error && error.message ? error.message : "Unable to start Live Conversation.";
}
