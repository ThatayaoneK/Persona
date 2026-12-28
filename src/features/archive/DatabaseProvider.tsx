import { createContext, useContext, useEffect, useState, type PropsWithChildren } from "react";
import { LockedArchiveError, openPrivateArchive, setLockedArchiveAside, type OpenArchive } from "@/services/privateArchive";
import type { ArchiveDatabase, ArchiveProblem } from "@/types/database";

const Context = createContext<OpenArchive | null>(null);
function useArchive(): OpenArchive {
  const value = useContext(Context);
  if (!value) throw new Error("useDatabase must be used inside DatabaseProvider");
  return value;
}
export const useDatabase = (): ArchiveDatabase => useArchive().db;
/** Whether the archive is stored encrypted on this device. */
export const useEncrypted = (): boolean => useArchive().encrypted;

/** Keeps a locked archive aside, so the next opening starts a new one. */
export const startNewArchive = setLockedArchiveAside;

/** Opens the archive before anything that needs it is drawn. Browsers use DatabaseProvider.web.tsx. */
export function DatabaseProvider({ onError, children }: PropsWithChildren<{ onError: (problem: ArchiveProblem) => void }>) {
  const [archive, setArchive] = useState<OpenArchive | null>(null);
  useEffect(() => {
    let active = true;
    openPrivateArchive().then(found => { if (active) setArchive(found); }, error => { if (active) onError(error instanceof LockedArchiveError ? "locked" : "failed"); });
    return () => { active = false; };
  }, [onError]);
  return archive && <Context.Provider value={archive}>{children}</Context.Provider>;
}
