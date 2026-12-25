/** Collects what happened in the browser and sends it in small batches, also when the page is being closed. */
export type BrowserEvent =
  | { kind: "view"; app: string; version: string; failed: boolean }
  | { kind: "vital"; name: string; value: number; page: string }
  | { kind: "exposure"; experiment: string }
  | { kind: "goal"; goal: string };

let queue: BrowserEvent[] = [];
let timer: ReturnType<typeof setTimeout> | undefined;

export function report(event: BrowserEvent, options: { now?: boolean } = {}): void {
  queue.push(event);
  if (options.now || queue.length >= 20) flush();
  else timer ??= setTimeout(flush, 3000);
}

export function flush(): void {
  clearTimeout(timer);
  timer = undefined;
  if (!queue.length) return;
  const body = JSON.stringify(queue);
  queue = [];
  void fetch("/api/events", { method: "POST", body, keepalive: true, headers: { "content-type": "application/json" } }).catch(() => {});
}

/** Runs once when the user leaves or hides the page. "unload" does not fire reliably, above all not on phones. */
export function whenLeaving(callback: () => void): () => void {
  const listener = () => { if (document.visibilityState === "hidden") callback(); };
  document.addEventListener("visibilitychange", listener);
  window.addEventListener("pagehide", callback);
  return () => { document.removeEventListener("visibilitychange", listener); window.removeEventListener("pagehide", callback); };
}
