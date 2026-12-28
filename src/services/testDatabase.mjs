import { DatabaseSync } from "node:sqlite";

/** Runs the app's SQL against real SQLite in Node, with the parts of the expo-sqlite API the app uses. */
export function openTestDatabase(path = ":memory:") {
  const db = new DatabaseSync(path);
  const api = {
    raw: db,
    execAsync: async sql => { db.exec(sql); },
    runAsync: async (sql, ...args) => db.prepare(sql).run(...args.flat()),
    getAllAsync: async (sql, ...args) => db.prepare(sql).all(...args.flat()).map(row => ({ ...row })),
    getFirstAsync: async (sql, ...args) => { const row = db.prepare(sql).get(...args.flat()); return row ? { ...row } : null; },
    withTransactionAsync: async work => {
      db.exec("BEGIN");
      try { await work(); db.exec("COMMIT"); } catch (error) { db.exec("ROLLBACK"); throw error; }
    },
  };
  return api;
}

/** A backup with the content of its files already read, the way one saved outside the archive would be. */
export async function keepBackup(archive) {
  return { ...archive, voice: await Promise.all(archive.voice.map(async note => { const content = await note.read(); return { ...note, read: async () => content }; })) };
}
