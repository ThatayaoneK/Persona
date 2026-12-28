import { describeChanges, type EntryFields } from "@/features/archive/changes";
import { todayKey } from "@/lib/dates";
import { newId } from "@/lib/ids";
import { getEntry, saveEntry } from "@/services/database";
import { getEntrySync } from "@/services/sync";
import type { ArchiveDatabase } from "@/types/database";
import type { ArchiveEntry } from "@/types/entry";

/** Changes only the given parts of an entry as it is right now, and adds the change and any words to its history. */
export async function updateEntry(db: ArchiveDatabase, id: string, next: (entry: ArchiveEntry) => Partial<EntryFields>, words = ""): Promise<void> {
  const [entry, synced] = await Promise.all([getEntry(db, id), getEntrySync(db, id)]);
  if (!entry) throw new Error("This entry is gone.");
  const changed = { ...entry, ...next(entry) };
  // The words come last, so they are read first.
  const updates = [describeChanges(entry, changed), words.trim()].filter(Boolean).map(text => ({ id: newId(), date: todayKey(), text }));
  if (!updates.length) return;
  await saveEntry(db, { ...changed, updatedAt: new Date().toISOString(), history: [], plannedMonths: [] }, updates, undefined, synced.changeId);
}
