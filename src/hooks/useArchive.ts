import { useCallback, useState } from "react";
import { useFocusEffect } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { listEntries } from "@/services/database";
import type { ArchiveEntry } from "@/types/entry";

/** Entries for a screen, newest first. Reloads whenever the screen comes back into view. */
export function useArchive() {
  const db = useSQLiteContext();
  const [entries, setEntries] = useState<ArchiveEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const refresh = useCallback(async () => {
    try {
      setEntries(await listEntries(db));
      setError(null);
    } catch {
      setError("Your archive could not be loaded. Your saved entries are still on this device.");
    } finally { setLoading(false); }
  }, [db]);
  useFocusEffect(useCallback(() => { void refresh(); }, [refresh]));
  return { entries, loading, error, refresh };
}
