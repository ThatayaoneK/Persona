import { createContext, useContext, useEffect, useState, type PropsWithChildren } from "react";
import { useDatabase } from "@/features/archive/DatabaseProvider";
import { useSync } from "@/features/sync/SyncProvider";
import { finishedYears } from "@/features/wrapped/report";
import { useNow } from "@/hooks/useNow";
import { toDateKey } from "@/lib/dates";
import { listRecordYears, onArchiveChange } from "@/services/database";

const Context = createContext<string[]>([]);
/** Finished years with something in them, newest first. Wrapped stays out of sight while there are none. */
export const useWrappedYears = () => useContext(Context);

export function WrappedYearsProvider({ children }: PropsWithChildren) {
  const db = useDatabase();
  const { revision } = useSync();
  const [recorded, setRecorded] = useState<string[]>([]);
  useEffect(() => {
    let active = true;
    // Wrapped stays hidden if this fails. The screens themselves report an archive that cannot be read.
    const load = () => { listRecordYears(db).then(found => { if (active) setRecorded(found); }, () => undefined); };
    load();
    const stop = onArchiveChange(load);
    return () => { active = false; stop(); };
  }, [db, revision]);
  // Follows the clock, so a new year opens the last one without a restart.
  return <Context.Provider value={finishedYears(recorded, toDateKey(useNow()).slice(0, 4))}>{children}</Context.Provider>;
}
