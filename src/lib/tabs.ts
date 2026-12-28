/** Only browsers have tabs. See tabs.web.ts. */
export function onOtherTabChange(_listener: () => void): () => void { return () => undefined; }
export function onArchiveWanted(_listener: () => void): void {}
export function wantArchive(): void {}
export function announceChange(): void {}
export function oneTabAtATime<T>(work: () => Promise<T>): Promise<T> { return work(); }
