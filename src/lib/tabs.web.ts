/** How Persona's open tabs in one browser talk to each other. */
let channel: BroadcastChannel | null | undefined;
const changeListeners = new Set<() => void>();
const wantedListeners = new Set<() => void>();
let missed = false;

const tellChange = () => { missed = false; for (const listener of changeListeners) listener(); };
function tabs(): BroadcastChannel | null {
  if (channel !== undefined) return channel;
  if (typeof window === "undefined" || !("BroadcastChannel" in window)) return channel = null;
  channel = new BroadcastChannel("persona-tabs");
  channel.onmessage = ({ data }: MessageEvent<unknown>) => {
    if (data === "take") for (const listener of wantedListeners) listener();
    // A tab nobody is looking at catches up when it is opened again.
    if (data === "changed") { if (document.hidden) missed = true; else tellChange(); }
  };
  document.addEventListener("visibilitychange", () => { if (!document.hidden && missed) tellChange(); });
  return channel;
}

/** Calls back after another tab changed the archive. Returns a function that stops it. */
export function onOtherTabChange(listener: () => void): () => void {
  tabs();
  changeListeners.add(listener);
  return () => { changeListeners.delete(listener); };
}
/** Calls back when another tab needs the archive. */
export function onArchiveWanted(listener: () => void): void { tabs(); wantedListeners.add(listener); }
/** Asks the tab that has the archive to pass it on. Tabs still running an older Persona also understand this word. */
export function wantArchive(): void { tabs()?.postMessage("take"); }

let telling: ReturnType<typeof setTimeout> | undefined;
/** Tells the other tabs that the archive changed. Several changes close together are told once. */
export function announceChange(): void {
  telling ??= setTimeout(() => { telling = undefined; tabs()?.postMessage("changed"); }, 50);
}

/** Lets one tab sync at a time, which saves work. Syncing is safe without it, so a tab that the browser has stopped is not waited for long. */
export async function oneTabAtATime<T>(work: () => Promise<T>): Promise<T> {
  if (!("locks" in navigator)) return work();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);
  let started = false;
  try {
    return await navigator.locks.request("persona-sync", { signal: controller.signal }, () => { started = true; clearTimeout(timer); return work(); }) as T;
  } catch (error) {
    if (started) throw error;
    return work();
  } finally { clearTimeout(timer); }
}
