import { useCallback, useState } from "react";
import { useFocusEffect } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { listEntries, saveEntry, type EntryFilters } from "@/services/database";
import type { ArchiveEntry } from "@/types/entry";

export function useArchive() {
  const db = useSQLiteContext();
  const [entries, setEntries] = useState<ArchiveEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const refresh = useCallback(async (filters: EntryFilters = {}) => {
    setError(null);
    try {
      setEntries(await listEntries(db, filters));
    } catch {
      setError("Your archive could not be loaded. Your saved entries remain on this device.");
      throw new Error("Archive load failed");
    }
  }, [db]);
  useFocusEffect(useCallback(() => {
    let active = true;
    void (async () => {
      try {
        const current = await listEntries(db);
        if (active) { setEntries(current); setError(null); }
      } catch {
        if (active) setError("Your archive could not be loaded. Try again.");
      } finally { if (active) setLoading(false); }
    })();
    return () => { active = false; };
  }, [db]));
  const upsert = useCallback(async (entry: ArchiveEntry, previous?: ArchiveEntry) => {
    const changes: string[] = [];
    if (previous) {
      if (previous.title !== entry.title) changes.push(`Title: ${previous.title} → ${entry.title}`);
      if (previous.note !== entry.note) changes.push("Updated notes");
      if (previous.area !== entry.area) changes.push(`Workspace: ${previous.area} → ${entry.area}`);
      if (previous.kind !== entry.kind) changes.push(`Type: ${previous.kind} → ${entry.kind}`);
      if (previous.status !== entry.status) changes.push(`Status: ${previous.status} → ${entry.status}`);
      if (previous.progress !== entry.progress) changes.push(`Progress: ${previous.progress}% → ${entry.progress}%`);
      if (previous.date !== entry.date) changes.push(`Date: ${previous.date} → ${entry.date}`);
    }
    const addedUpdate = changes.length ? [{ id: `${entry.id}-${Date.now()}`, date: new Date().toISOString().slice(0, 10), text: changes.join(" · ") }] : [];
    await saveEntry(db, { ...entry, history: [...entry.history, ...addedUpdate] }, addedUpdate);
    await refresh();
  }, [db, refresh]);
  return { entries, loading, error, refresh, upsert };
}
