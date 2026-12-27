import { useCallback, useState } from "react";
import { useFocusEffect } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useSync } from "@/features/sync/SyncProvider";
import { getMonthlyReflection, saveMonthlyReflection } from "@/services/database";

export function useMonthlyReflection(month: string) {
  const db = useSQLiteContext();
  const { revision } = useSync();
  // The month is kept with the text, so one month's words can never be saved under another.
  const [state, setState] = useState({ month: "", note: "", stored: "" });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const loading = state.month !== month;
  useFocusEffect(useCallback(() => {
    let active = true;
    void getMonthlyReflection(db, month).then(found => {
      if (!active) return;
      const stored = found?.note ?? "";
      setError("");
      // Keep words that were typed but not saved when the screen comes back into view.
      setState(now => now.month === month && now.note !== now.stored ? now : { month, note: stored, stored });
    }).catch(() => { if (active) setError("This reflection could not be loaded."); });
    return () => { active = false; };
  }, [db, month, revision]));
  const setNote = useCallback((note: string) => setState(now => ({ ...now, note })), []);
  const save = useCallback(async () => {
    if (loading) return false;
    setSaving(true); setError("");
    try {
      const saved = await saveMonthlyReflection(db, month, state.note, state.stored);
      setState(now => now.month === month ? { month, note: now.note === state.note ? saved.note : now.note, stored: saved.note } : now);
      return true;
    } catch { setError("This reflection could not be saved. Your text is still here."); return false; }
    finally { setSaving(false); }
  }, [db, loading, month, state.note, state.stored]);
  return { note: state.note, setNote, loading, saving, changed: state.note !== state.stored, error, save };
}
