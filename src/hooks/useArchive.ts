import { useCallback, useState } from "react";
import { useFocusEffect } from "expo-router";
import { useDatabase } from "@/features/archive/DatabaseProvider";
import { useSync } from "@/features/sync/SyncProvider";
import { listEntries, listFiles, listMonthlyReflections, type MonthlyReflection } from "@/services/database";
import type { ArchiveEntry, KeptFile } from "@/types/entry";

const noFiles: ReadonlyMap<string, KeptFile[]> = new Map();
/** Entries for a screen, newest first, with the life threads apart. Reloads whenever the screen comes back into view or records arrive from the account. */
export function useArchive() {
  const db = useDatabase();
  const { revision } = useSync();
  const [entries, setEntries] = useState<ArchiveEntry[]>([]);
  const [threads, setThreads] = useState<ArchiveEntry[]>([]);
  const [reflections, setReflections] = useState<MonthlyReflection[]>([]);
  const [files, setFiles] = useState(noFiles);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const refresh = useCallback(async () => {
    try {
      const [found, notes, kept] = await Promise.all([listEntries(db), listMonthlyReflections(db), listFiles(db)]);
      setEntries(found.filter(entry => !entry.extra.thread)); setThreads(found.filter(entry => entry.extra.thread)); setReflections(notes); setFiles(kept);
      setError(null);
    } catch {
      setError("Your archive could not be loaded. Your saved entries are still on this device.");
    } finally { setLoading(false); }
  }, [db]);
  useFocusEffect(useCallback(() => { void refresh(); }, [refresh, revision]));
  return { entries, threads, reflections, files, loading, error, refresh };
}
