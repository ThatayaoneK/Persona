import { useCallback, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { getSetting, setSetting } from "@/services/database";

/** A preference saved on this device. The value is null until it has loaded. `fallback` must be a constant. */
export function useSetting<T>(key: string, fallback: T) {
  const db = useSQLiteContext();
  const [value, setValue] = useState<T | null>(null);
  const [error, setError] = useState("");
  const latest = useRef<T | null>(null);
  useFocusEffect(useCallback(() => {
    let active = true;
    getSetting(db, key, fallback).then(found => { if (active) { latest.current = found; setValue(found); } })
      .catch(() => { if (active) setError("This setting could not be loaded."); });
    return () => { active = false; };
  }, [db, key, fallback]));
  const save = useCallback(async (next: T) => {
    const before = latest.current;
    latest.current = next; setValue(next); setError("");
    try { await setSetting(db, key, next); return true; }
    catch { latest.current = before; setValue(before); setError("This change could not be saved."); return false; }
  }, [db, key]);
  return { value, save, error };
}
