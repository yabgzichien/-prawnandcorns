export function demoFetch(path: string, init?: RequestInit) {
  return fetch(path, init?.method === "POST" ? { ...init, redirect: "error" } : init);
}
