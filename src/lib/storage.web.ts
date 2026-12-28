let asked = false;
/** Asks the browser not to clear the archive when it runs low on space. Asked after something was saved, because some browsers show a question. */
export function keepStorage(): void {
  if (asked) return;
  asked = true;
  void navigator.storage?.persist?.().catch(() => undefined);
}
