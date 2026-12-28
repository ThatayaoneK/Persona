import { useCallback, useState } from "react";
import { useFocusEffect } from "expo-router";
import { useDatabase } from "@/features/archive/DatabaseProvider";
import { useSync } from "@/features/sync/SyncProvider";
import { listEntries, listMonthlyReflections, type MonthlyReflection } from "@/services/database";
import type { ArchiveEntry } from "@/types/entry";

/** Entries for a screen, newest first. Reloads whenever the screen comes back into view or records arrive from the account. */
export function useArchive() {
  const db = useDatabase();
  const { revision } = useSync();
  const [entries, setEntries] = useState<ArchiveEntry[]>([]);
  const [reflections, setReflections] = useState<MonthlyReflection[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const refresh = useCallback(async () => {
    try {
      const [found, notes] = await Promise.all([listEntries(db), listMonthlyReflections(db)]);
      setEntries(found); setReflections(notes);
      setError(null);
    } catch {
      setError("Your archive could not be loaded. Your saved entries are still on this device.");
    } finally { setLoading(false); }
  }, [db]);
  useFocusEffect(useCallback(() => { void refresh(); }, [refresh, revision]));
  return { entries, reflections, loading, error, refresh };
}
