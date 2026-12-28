import { useEffect, useState } from "react";
import { useDatabase } from "@/features/archive/DatabaseProvider";
import { getVoiceAudio } from "@/services/database";
import { openFile } from "@/services/files";
import type { VoiceNote, VoiceRecording } from "@/types/entry";

/** An address that shows a kept photo while the screen is open. Empty for other files, and while its content has not arrived. */
export function usePhoto(file: VoiceNote | VoiceRecording): { uri: string; failed: () => void } {
  const db = useDatabase();
  const [uri, setUri] = useState("");
  const isPhoto = file.mimeType.startsWith("image/");
  useEffect(() => {
    if (!isPhoto) return;
    let stopped = false;
    let release: (() => void) | undefined;
    void (async () => {
      try {
        const data = "audio" in file ? file.audio : await getVoiceAudio(db, file.id);
        if (!data?.length || stopped) return;
        const opened = await openFile(file.id, file.name, data, file.mimeType);
        if (stopped) { opened.release(); return; }
        release = opened.release;
        setUri(opened.uri);
      } catch { /* The photo is left out. Its entry still offers to save the file. */ }
    })();
    return () => { stopped = true; release?.(); };
    // A file never changes once it is added.
  }, [db, file.id, isPhoto]);
  return { uri, failed: () => setUri("") };
}
