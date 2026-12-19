import { useCallback, useEffect, useState } from "react";
import { useSQLiteContext } from "expo-sqlite";
import { getMonthlyReflection, saveMonthlyReflection } from "@/services/database";

export function useMonthlyReflection(month: string) {
  const db = useSQLiteContext();
  const [note, setNote] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    setLoading(true);
    void getMonthlyReflection(db, month).then(reflection => { if (active) setNote(reflection?.note ?? ""); })
      .catch(() => { if (active) setError("Could not load this reflection."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [db, month]);
  const save = useCallback(async () => {
    setSaving(true); setError("");
    try { await saveMonthlyReflection(db, month, note); }
    catch { setError("Could not save this reflection. Your text remains here while the screen stays open."); throw new Error("Monthly reflection save failed"); }
    finally { setSaving(false); }
  }, [db, month, note]);
  return { note, setNote, loading, saving, error, save };
}
