import { createContext, useContext, useEffect, useState, type PropsWithChildren } from "react";
import { browserDatabase } from "@/services/browserDatabase";
import { initializeDatabase } from "@/services/database";
import type { ArchiveDatabase, ArchiveProblem } from "@/types/database";

const Context = createContext<ArchiveDatabase | null>(null);
export function useDatabase(): ArchiveDatabase {
  const value = useContext(Context);
  if (!value) throw new Error("useDatabase must be used inside DatabaseProvider");
  return value;
}

/** Browsers have nowhere to keep a key that is safer than the archive itself. */
export const useEncrypted = (): boolean => false;

/** Only a phone can have a locked archive. */
export const startNewArchive = (): void => {};

/** Opens the archive before anything that needs it is drawn. Every open tab shares it. */
export function DatabaseProvider({ onError, children }: PropsWithChildren<{ onError: (problem: ArchiveProblem) => void }>) {
  const [db, setDb] = useState<ArchiveDatabase | null>(null);
  useEffect(() => {
    let active = true;
    const found = browserDatabase(initializeDatabase);
    found.getFirstAsync("SELECT 1").then(() => { if (active) setDb(found); }, () => { if (active) onError("failed"); });
    return () => { active = false; };
  }, [onError]);
  return db && <Context.Provider value={db}>{children}</Context.Provider>;
}
