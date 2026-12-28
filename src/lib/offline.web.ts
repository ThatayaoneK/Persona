/** Keeps a copy of the website in this browser, so it opens without a connection. */
export function keepOfflineCopy(): void {
  // The page opened, so app/+html.tsx may start counting again.
  try { sessionStorage.removeItem("persona-tries"); } catch { /* Nothing was counted. */ }
  if (__DEV__ || !("serviceWorker" in navigator)) return;
  const { serviceWorker } = navigator;
  void (async () => {
    const registration = await serviceWorker.register("/sw.js");
    // A newer version that finished downloading last time takes over now, before anything is typed.
    if (!registration.waiting || !serviceWorker.controller) return;
    serviceWorker.addEventListener("controllerchange", () => window.location.reload(), { once: true });
    registration.waiting.postMessage("activate");
  })().catch(() => { /* Persona still works with a connection. */ });
}
