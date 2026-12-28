import type { SQLiteBindValue } from "expo-sqlite";

/** The parts of a database that Persona uses. Phones get this from expo-sqlite, and browsers from services/browserDatabase.ts. */
export interface ArchiveDatabase {
  execAsync(source: string): Promise<void>;
  runAsync(source: string, ...params: SQLiteBindValue[]): Promise<{ changes: number }>;
  getFirstAsync<T>(source: string, ...params: SQLiteBindValue[]): Promise<T | null>;
  getAllAsync<T>(source: string, ...params: SQLiteBindValue[]): Promise<T[]>;
  withTransactionAsync(task: () => Promise<void>): Promise<void>;
}
/** Why an archive could not be opened. "locked" is one that this phone has no key for. */
export type ArchiveProblem = "failed" | "locked";
