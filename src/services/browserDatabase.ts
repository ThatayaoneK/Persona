import type { SQLiteBindValue } from "expo-sqlite";
import type { ArchiveDatabase } from "@/types/database";
import { announceChange, onArchiveWanted, wantArchive } from "@/lib/tabs";

const lock = "persona-archive";
const fileName = "persona.db";
/** How long to wait for another tab that is busy with the archive. */
const patience = 20_000;
/** After a reload, a browser can take a moment to let go of the files. Safari does this most. */
const openAttempts = 10;
/** A tab in the background closes the archive after this long, because a browser may stop such a tab at any time. */
const backgroundPause = 500;

const pause = (ms: number) => new Promise<void>(resolve => { setTimeout(resolve, ms); });
type Answer = { id?: number; type?: string; result?: unknown; error?: string };

/** Talks to expo-sqlite's worker directly, because only the worker can let go of the archive's files, and expo-sqlite never asks it to. */
class DatabaseWorker {
  private worker: Worker | null = null;
  private nextId = 0;
  private nextStatement = 0;
  private waiting = new Map<number, { resolve: (value: unknown) => void; reject: (error: Error) => void }>();
  private onShutdown: (() => void) | null = null;

  private start(): Worker {
    if (this.worker) return this.worker;
    const worker = new Worker(new URL("./sqliteWorker", window.location.href));
    worker.onmessage = ({ data }: MessageEvent<Answer>) => {
      if (data.type === "workerShutdown") { this.onShutdown?.(); return; }
      const call = data.id === undefined ? undefined : this.waiting.get(data.id);
      if (!call) return;
      this.waiting.delete(data.id!);
      if (data.error) call.reject(new Error(data.error)); else call.resolve(data.result);
    };
    worker.onerror = () => this.stop();
    worker.postMessage({ type: "configure", data: {} });
    this.worker = worker;
    return worker;
  }
  private stop() {
    this.worker?.terminate();
    this.worker = null;
    for (const { reject } of this.waiting.values()) reject(new Error("The database stopped."));
    this.waiting.clear();
    this.onShutdown?.();
  }
  private call<T>(type: string, data: object): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const id = this.nextId++;
      this.waiting.set(id, { resolve: resolve as (value: unknown) => void, reject });
      this.start().postMessage({ type, id, isSync: false, data: { nativeDatabaseId: 0, ...data } });
    });
  }
  open() { return this.call<void>("open", { databasePath: fileName, options: {} }); }
  exec(source: string) { return this.call<void>("exec", { source }); }
  /** Closes the database and lets go of its files. */
  async close() {
    await this.call<void>("close", {}).catch(() => undefined);
    await new Promise<void>(resolve => {
      const giveUp = setTimeout(() => this.stop(), 3000);
      this.onShutdown = () => { clearTimeout(giveUp); this.onShutdown = null; resolve(); };
      this.start().postMessage({ type: "shutdown" });
    });
    // Loads SQLite again without touching the files, so the next opening is quick.
    this.worker?.postMessage({ type: "init" });
  }
  async statement(source: string, params: SQLiteBindValue[], rows: "none" | "first" | "all") {
    const nativeStatementId = this.nextStatement++;
    await this.call("prepare", { nativeStatementId, source });
    try {
      const { changes, firstRowValues } = await this.call<{ changes: number; firstRowValues: unknown[] }>("run", { nativeStatementId, bindParams: params, bindBlobParams: {}, shouldPassAsArray: true });
      if (rows === "none" || !firstRowValues.length) return { changes, rows: [] };
      const [names, rest] = await Promise.all([
        this.call<string[]>("getColumnNames", { nativeStatementId }),
        rows === "all" ? this.call<unknown[][]>("getAll", { nativeStatementId }) : [],
      ]);
      return { changes, rows: [firstRowValues, ...rest].map(values => Object.fromEntries(names.map((name, i) => [name, values[i]]))) };
    } finally { await this.call("finalize", { nativeStatementId }); }
  }
}

/**
 * The archive in a browser, shared by every open tab. A browser lets one tab at a time open the files, so tabs take turns:
 * each opens the archive when it has something to do, and passes it on as soon as another tab asks. Nobody has to choose a tab.
 */
class BrowserDatabase implements ArchiveDatabase {
  private worker = new DatabaseWorker();
  private opening: Promise<void> | null = null;
  private closing: Promise<void> = Promise.resolve();
  private release: (() => void) | null = null;
  private uses = 0;
  private wanted = false;
  private inTransaction = false;
  private changed = false;
  private timer: ReturnType<typeof setTimeout> | undefined;

  /** `prepare` runs every time the files are opened, before anything else. */
  constructor(private prepare: (db: ArchiveDatabase) => Promise<void>) {
    onArchiveWanted(() => { this.wanted = true; this.settle(); });
    document.addEventListener("visibilitychange", () => { if (document.hidden) this.settle(true); });
  }

  execAsync(source: string) { return this.use(async () => { await this.worker.exec(source); this.changed = true; }); }
  runAsync(source: string, ...params: SQLiteBindValue[]) {
    return this.use(async () => {
      const { changes } = await this.worker.statement(source, params, "none");
      if (changes) this.changed = true;
      return { changes };
    });
  }
  getFirstAsync<T>(source: string, ...params: SQLiteBindValue[]) { return this.use(async () => ((await this.worker.statement(source, params, "first")).rows[0] ?? null) as T | null); }
  getAllAsync<T>(source: string, ...params: SQLiteBindValue[]) { return this.use(async () => (await this.worker.statement(source, params, "all")).rows as T[]); }
  /** Keeps the archive in this tab until the whole transaction is over. */
  withTransactionAsync(task: () => Promise<void>) {
    return this.use(async () => {
      await this.worker.exec("BEGIN");
      this.inTransaction = true;
      try { await task(); await this.worker.exec("COMMIT"); }
      catch (error) { this.changed = false; await this.worker.exec("ROLLBACK").catch(() => undefined); throw error; }
      finally { this.inTransaction = false; }
    });
  }

  private async use<T>(work: () => Promise<T>): Promise<T> {
    this.uses++;
    try {
      this.opening ??= this.open();
      await this.opening;
      return await work();
    } finally {
      this.uses--;
      // Told only once the words are really saved, so the other tabs never read half of a change.
      if (this.changed && !this.inTransaction) { this.changed = false; announceChange(); }
      this.settle();
    }
  }

  private async open(): Promise<void> {
    try {
      await this.closing;
      clearTimeout(this.timer);
      await this.takeTurn();
      for (let attempt = 1; ; attempt++) {
        try { await this.worker.open(); break; }
        catch (error) { if (attempt >= openAttempts) throw error; await pause(300); }
      }
      await this.prepare(this.opened);
    } catch (error) { this.close(); throw error; }
  }
  /** What `prepare` uses. It is part of opening, so it cannot wait for the archive to be open. */
  private opened: ArchiveDatabase = {
    execAsync: source => this.worker.exec(source),
    runAsync: (source, ...params) => this.worker.statement(source, params, "none"),
    getFirstAsync: async <T>(source: string, ...params: SQLiteBindValue[]) => ((await this.worker.statement(source, params, "first")).rows[0] ?? null) as T | null,
    getAllAsync: async <T>(source: string, ...params: SQLiteBindValue[]) => (await this.worker.statement(source, params, "all")).rows as T[],
    withTransactionAsync: async task => {
      await this.worker.exec("BEGIN");
      try { await task(); await this.worker.exec("COMMIT"); }
      catch (error) { await this.worker.exec("ROLLBACK").catch(() => undefined); throw error; }
    },
  };

  private takeTurn(): Promise<void> {
    this.wanted = false;
    if (!("locks" in navigator)) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), patience);
      navigator.locks.request(lock, { signal: controller.signal }, () => {
        clearTimeout(timer);
        // Another tab may already be in line behind this one.
        void navigator.locks.query().then(({ pending }) => { if (pending?.some(item => item.name === lock)) { this.wanted = true; this.settle(); } });
        return new Promise<void>(done => { this.release = done; resolve(); });
      }).catch(reject);
      wantArchive();
    });
  }
  /** Passes the archive on when nothing here needs it and someone else does, or when this tab is out of sight. */
  private settle(now = false) {
    if (this.uses || !this.opening || !("locks" in navigator)) return;
    clearTimeout(this.timer);
    if (this.wanted || now) this.close();
    else if (document.hidden) this.timer = setTimeout(() => { if (!this.uses && this.opening) this.close(); }, backgroundPause);
  }
  private close() {
    this.opening = null;
    const release = this.release;
    this.release = null;
    this.closing = this.worker.close().finally(() => release?.());
  }
}

let shared: ArchiveDatabase | null = null;
export function browserDatabase(prepare: (db: ArchiveDatabase) => Promise<void>): ArchiveDatabase {
  return shared ??= new BrowserDatabase(prepare);
}
