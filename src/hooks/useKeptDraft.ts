import { useCallback, useEffect, useRef, useState } from "react";
import { useDatabase } from "@/features/archive/DatabaseProvider";
import { getSetting, setSetting } from "@/services/database";

/**
 * Keeps what is typed in a form on this device until it is saved or let go, and gives it back the next time the form opens.
 * An empty `key` keeps nothing. `start` is the untouched form. Photos, files and recordings are kept by useKeptFiles.
 */
export function useKeptDraft<T extends object>(key: string, start: T, now: T, onFound: (found: Partial<T>) => void) {
  const db = useDatabase();
  const [restored, setRestored] = useState(false);
  const written = useRef(JSON.stringify(start));
  const latest = useRef(written.current);
  latest.current = JSON.stringify(now);
  const over = useRef(false);
  const blank = useRef(written.current);
  const found = useRef(onFound);
  found.current = onFound;
  const keep = useCallback(() => {
    if (!key || over.current || latest.current === written.current) return;
    written.current = latest.current;
    // A failure is not worth interrupting someone who is writing. Saving the entry reports its own.
    void setSetting(db, key, latest.current === blank.current ? "" : latest.current).catch(() => undefined);
  }, [db, key]);
  useEffect(() => {
    if (!key) return;
    let active = true;
    getSetting(db, key, "").then(text => {
      if (!active || !text || latest.current !== blank.current) return;
      written.current = text;
      found.current(JSON.parse(text) as Partial<T>);
      setRestored(true);
    }).catch(() => undefined);
    return () => { active = false; keep(); };
  }, [db, keep, key]);
  useEffect(() => {
    // An emptied form starts over, so what is typed next is kept again.
    if (latest.current === blank.current) over.current = false;
    const timer = setTimeout(keep, 500);
    return () => clearTimeout(timer);
  }, [keep, now]);
  /** The words were saved as an entry, or the person let them go. */
  const forget = () => {
    setRestored(false);
    if (!key) return;
    written.current = blank.current;
    over.current = true;
    void setSetting(db, key, "").catch(() => undefined);
  };
  return { restored, forget };
}
