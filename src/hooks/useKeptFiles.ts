import { useCallback, useEffect, useRef, useState } from "react";
import { useDatabase } from "@/features/archive/DatabaseProvider";
import { clearDraftFiles, interruptedAfterMs, keepDraftFile, keepTranscript, listDraftFiles, removeDraftFile, type DraftFile } from "@/services/captures";
import type { VoiceRecording } from "@/types/entry";

/**
 * The recordings, photos and files of a form that is not saved yet. Each is kept on this device as soon as it is there,
 * and comes back when the form opens again, also after Persona was closed. `draft` names the form.
 */
export function useKeptFiles(draft: string) {
  const db = useDatabase();
  const [files, setFiles] = useState<DraftFile[]>([]);
  const [restored, setRestored] = useState(false);
  const [problem, setProblem] = useState("");
  const latest = useRef(files);
  latest.current = files;
  /** Everything this form has had, so what was removed does not come back. */
  const known = useRef(new Set<string>());
  const timers = useRef(new Map<string, { timer: ReturnType<typeof setTimeout>; write: () => void }>());
  useEffect(() => {
    let active = true;
    const waiting = timers.current;
    const look = () => { listDraftFiles(db, draft).then(found => {
      if (!active) return;
      const missing = found.filter(item => !known.current.has(item.id));
      if (!missing.length) return;
      for (const item of missing) known.current.add(item.id);
      setFiles(now => [...missing, ...now]); setRestored(true);
    }, () => { if (active) setProblem("Something you added earlier could not be read. It is still on this device."); }); };
    look();
    // A recording that was cut off a moment ago may still be on its way, or look as if someone is speaking.
    const again = [2000, interruptedAfterMs + 2000].map(wait => setTimeout(look, wait));
    return () => { active = false; again.forEach(clearTimeout); for (const { write } of [...waiting.values()]) write(); };
  }, [db, draft]);

  const add = useCallback((items: VoiceRecording[]) => {
    const whole = items.map((item): DraftFile => ({ transcript: "", keep: true, ...item }));
    for (const item of whole) known.current.add(item.id);
    setFiles(now => [...now, ...whole]);
    for (const item of whole) keepDraftFile(db, draft, item).catch(() => setProblem("There may be too little storage left to keep this safe until you save. Save your entry soon, and do not close Persona before that."));
  }, [db, draft]);
  const remove = useCallback((id: string) => {
    clearTimeout(timers.current.get(id)?.timer); timers.current.delete(id);
    setFiles(now => now.filter(item => item.id !== id));
    void removeDraftFile(db, id).catch(() => undefined);
  }, [db]);
  /** What was heard, or whether the sound itself is saved too. What was just written down is kept at once, and typing a moment after the last letter. */
  const change = useCallback((id: string, next: Partial<Pick<DraftFile, "transcript" | "keep">>) => {
    const before = latest.current.find(item => item.id === id);
    if (!before) return;
    const changed = { ...before, ...next };
    latest.current = latest.current.map(item => item.id === id ? changed : item);
    setFiles(now => now.map(item => item.id === id ? { ...item, ...next } : item));
    clearTimeout(timers.current.get(id)?.timer);
    const write = () => { clearTimeout(timer); timers.current.delete(id); void keepTranscript(db, id, changed.transcript, changed.keep).catch(() => undefined); };
    const timer = setTimeout(write, before.transcript && next.transcript !== undefined ? 500 : 0);
    timers.current.set(id, { timer, write });
  }, [db]);
  /** The person let them go. */
  const forget = useCallback(async () => {
    for (const { timer } of timers.current.values()) clearTimeout(timer);
    timers.current.clear();
    setFiles([]); setRestored(false);
    await clearDraftFiles(db, draft).catch(() => undefined);
  }, [db, draft]);
  return { files, restored, problem, add, remove, change, forget };
}
