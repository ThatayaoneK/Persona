import { SQLiteProvider, useSQLiteContext } from "expo-sqlite";
import type { PropsWithChildren } from "react";
import { initializeDatabase } from "@/services/database";
import type { ArchiveDatabase } from "@/types/database";

/** Opens the archive before anything that needs it is drawn. Browsers use DatabaseProvider.web.tsx. */
export function DatabaseProvider({ onError, children }: PropsWithChildren<{ onError: () => void }>) {
  return <SQLiteProvider databaseName="persona.db" onInit={initializeDatabase} onError={onError}>{children}</SQLiteProvider>;
}
export const useDatabase = (): ArchiveDatabase => useSQLiteContext();
