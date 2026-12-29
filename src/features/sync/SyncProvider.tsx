import { createContext, useCallback, useContext, useEffect, useRef, useState, type PropsWithChildren } from "react";
import { AppState, Platform } from "react-native";
import { useDatabase } from "@/features/archive/DatabaseProvider";
import type { Session } from "@supabase/supabase-js";
import type { PasswordLink } from "@/features/account/passwordLink";
import { oneTabAtATime, onOtherTabChange } from "@/lib/tabs";
import { countMissingAudio } from "@/services/database";
import { AccountOutdatedError, DifferentAccountError, countUnsynced, getAccountLink, linkAccount, onArchiveChange, syncArchive, unlinkAccount, type SyncCounts } from "@/services/sync";
import { AccountGoneError, SignInNeededError, accountMark, accountProblem, accountTransport, accountsAvailable, currentSession, changePassword, deleteAccount, emailLink, sendPasswordLink, supabase } from "@/services/supabase";

export type SyncState = "Local only" | "Pending" | "Syncing" | "Synced" | "Needs attention";
type Answer = { ok: boolean; message: string };
type Sync = {
  /** False when this build has no account service. */
  available: boolean;
  /** False until the stored session has been read. */
  ready: boolean;
  /** Who is signed in, if anyone. */
  email: string | null;
  /** Whether the person signed in has seen the introduction, on any device. */
  welcomed: boolean;
  markWelcomed: () => void;
  /** What was given when the account was made. */
  profile: Profile;
  /** Keeps a changed name or birth date with the account, for the next device that signs in. */
  saveProfile: (next: Partial<Profile>) => void;
  /** Whose archive this is, which stays after signing out. */
  owner: string;
  state: SyncState;
  counts: SyncCounts;
  lastSyncedAt: string;
  problem: string;
  /** Goes up when records arrive from the account or from another tab, so screens can reload. */
  revision: number;
  syncNow: () => void;
  signIn: (email: string, password: string) => Promise<Answer>;
  signUp: (email: string, password: string, about: Profile) => Promise<Answer>;
  /** Finishes a link from an email. */
  openEmailLink: (code: string) => Promise<Answer>;
  sendReset: (email: string) => Promise<Answer>;
  /** Finishes a password email. It signs nobody in. */
  setPassword: (link: PasswordLink, password: string) => Promise<Answer>;
  signOut: () => Promise<void>;
  removeAccount: () => Promise<Answer>;
  /** Lets this archive join a different account. */
  forgetOwner: () => Promise<Answer>;
  /** Something that happened to the account while the person was elsewhere. */
  notice: string;
};
const Context = createContext<Sync | null>(null);
export function useSync(): Sync {
  const value = useContext(Context);
  if (!value) throw new Error("useSync must be used inside SyncProvider");
  return value;
}

/** Wait this long after each failure in a row, in seconds. */
const retryAfter = [5, 15, 60, 300];
/** While Persona is in view, it looks this often for changes from other devices, in seconds. */
const lookEvery = 15;
export type Profile = { name: string; birthDate: string };
const noProfile: Profile = { name: "", birthDate: "" };
type User = { id: string; email: string; welcomed: boolean; profile: Profile };
/** What the account says about the person. Out of reach of the service, only that they have been here before. */
function known(session: Session | "offline"): Pick<User, "welcomed" | "profile"> {
  if (session === "offline") return { welcomed: true, profile: noProfile };
  const { welcomed, display_name: name, birth_date: birthDate } = session.user.user_metadata as Record<string, unknown>;
  return { welcomed: welcomed === true, profile: { name: typeof name === "string" ? name : "", birthDate: typeof birthDate === "string" ? birthDate : "" } };
}
const accountData = ({ name, birthDate }: Partial<Profile>) => ({ ...(name !== undefined && { display_name: name }), ...(birthDate !== undefined && { birth_date: birthDate }) });
const done: Answer = { ok: true, message: "" };

/** Keeps the archive and the account in step while someone is signed in. Without an account it does nothing. */
export function SyncProvider({ children }: PropsWithChildren) {
  const db = useDatabase();
  const [ready, setReady] = useState(!accountsAvailable);
  const [user, setUser] = useState<User | null>(null);
  const [link, setLink] = useState({ email: "", lastSyncedAt: "" });
  const [counts, setCounts] = useState<SyncCounts>({ waiting: 0, conflicts: 0 });
  const [syncing, setSyncing] = useState(false);
  const [problem, setProblem] = useState("");
  const [notice, setNotice] = useState("");
  const [revision, setRevision] = useState(0);
  const active = useRef<string | null>(null);
  const running = useRef(false);
  const again = useRef(false);
  const failures = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const become = useCallback((next: User | null) => {
    active.current = next?.id ?? null;
    failures.current = 0;
    clearTimeout(timer.current);
    setUser(next); setProblem("");
  }, []);
  const refresh = useCallback(async () => {
    try {
      const [found, now] = await Promise.all([getAccountLink(db), countUnsynced(db)]);
      setLink({ email: found.email, lastSyncedAt: found.lastSyncedAt }); setCounts(now);
    } catch { /* The archive screens report a database that cannot be read. */ }
  }, [db]);

  const run = useCallback(async () => {
    const userId = active.current;
    if (!userId) return;
    if (running.current) { again.current = true; return; }
    clearTimeout(timer.current);
    running.current = true; again.current = false;
    setSyncing(true);
    let wait: number | null = null;
    try {
      const { changed, rejected } = await oneTabAtATime(() => syncArchive(db, userId, accountTransport(userId)));
      failures.current = 0;
      if (active.current === userId) setProblem(rejected ? `${rejected} ${rejected === 1 ? "record was" : "records were"} not accepted by your account. ${rejected === 1 ? "It is" : "They are"} still on this device.` : "");
      if (changed) setRevision(now => now + 1);
    } catch (error) {
      // Some pages may have arrived before the failure.
      setRevision(now => now + 1);
      // The archive was erased or the person signed out while this was running.
      if (active.current === userId && error instanceof AccountGoneError) {
        become(null);
        await supabase().auth.signOut({ scope: "local" }).catch(() => undefined);
        await unlinkAccount(db);
        setNotice("Your account was deleted from another device. Your archive is still on this one.");
      } else if (active.current === userId && !(error instanceof DifferentAccountError)) {
        setProblem(error instanceof SignInNeededError ? accountProblem(error) : error instanceof AccountOutdatedError ? "Your account is waiting for an update. Your changes are safe here and will be sent after it." : "Persona could not reach your account. Your changes are safe here and will be sent later.");
        if (!(error instanceof SignInNeededError)) wait = retryAfter[Math.min(failures.current++, retryAfter.length - 1)];
      }
    }
    await refresh();
    running.current = false;
    setSyncing(false);
    if (again.current) wait = 0;
    if (wait !== null && active.current) timer.current = setTimeout(() => void run(), wait * 1000);
  }, [db, refresh]);

  /** Starts using a session, unless this archive belongs to someone else. */
  const start = useCallback(async (session: Session): Promise<Answer> => {
    const email = session.user.email ?? "";
    try { await linkAccount(db, session.user.id, email); }
    catch (error) {
      await supabase().auth.signOut({ scope: "local" });
      return { ok: false, message: error instanceof DifferentAccountError ? `This archive belongs to ${error.message}. To use another account here, make a backup, then erase this device in Settings.` : "This device could not be prepared for your account. Please try again." };
    }
    become({ id: session.user.id, email, ...known(session) }); setNotice("");
    await refresh();
    void run();
    return done;
  }, [become, db, refresh, run]);

  useEffect(() => {
    void refresh();
    if (!accountsAvailable) return;
    let mounted = true;
    void (async () => {
      try {
        const [session, found] = await Promise.all([currentSession(), getAccountLink(db)]);
        if (!mounted) return;
        if (session && found.userId && (session === "offline" || session.user.id === found.userId)) { become({ id: found.userId, email: found.email, ...known(session) }); void run(); }
        // A session left over from an erased archive must not fill it again.
        else if (session && session !== "offline") await supabase().auth.signOut({ scope: "local" });
      } catch { /* Persona works without the account. */ } finally { if (mounted) setReady(true); }
    })();
    const { data } = supabase().auth.onAuthStateChange(event => { if (event === "SIGNED_OUT") become(null); });
    const stopListening = onArchiveChange(() => {
      void refresh();
      if (!active.current) return;
      if (running.current) { again.current = true; return; }
      clearTimeout(timer.current);
      timer.current = setTimeout(() => void run(), 1500);
    });
    // Another tab may also have signed in, signed out or erased the archive.
    const stopWatchingTabs = onOtherTabChange(() => {
      setRevision(now => now + 1);
      void refresh();
      void (async () => {
        try {
          const found = await getAccountLink(db);
          if (found.userId === (active.current ?? "")) return;
          if (active.current && active.current !== found.userId) become(null);
          if (!found.userId) return;
          const session = await currentSession();
          if (mounted && session && (session === "offline" || session.user.id === found.userId)) { become({ id: found.userId, email: found.email, ...known(session) }); void run(); }
        } catch { /* Tried again after the next change. */ }
      })();
    });
    const appState = AppState.addEventListener("change", state => { if (state === "active") void run(); });
    let mark = "";
    let looking = false;
    const look = setInterval(() => {
      const userId = active.current;
      if (!userId || looking || running.current || AppState.currentState !== "active") return;
      looking = true;
      // A failed look says nothing. Real syncs report problems and try again.
      accountMark(userId).then(found => { if (found !== mark && active.current === userId) { mark = found; void run(); } }, () => undefined).finally(() => { looking = false; });
    }, lookEvery * 1000);
    const online = () => void run();
    if (Platform.OS === "web") window.addEventListener("online", online);
    return () => {
      mounted = false; active.current = null; clearTimeout(timer.current); clearInterval(look);
      data.subscription.unsubscribe(); stopListening(); stopWatchingTabs(); appState.remove();
      if (Platform.OS === "web") window.removeEventListener("online", online);
    };
  }, [become, db, refresh, run]);

  const markWelcomed = useCallback(() => {
    setUser(now => now && { ...now, welcomed: true });
    // If this does not arrive, the introduction may be shown once more on another device.
    void supabase().auth.updateUser({ data: { welcomed: true } }).catch(() => undefined);
  }, []);
  const saveProfile = useCallback((next: Partial<Profile>) => {
    if (!active.current) return;
    setUser(now => now && { ...now, profile: { ...now.profile, ...next } });
    // This device has already kept it. The account's copy only fills in a new device.
    void supabase().auth.updateUser({ data: accountData(next) }).catch(() => undefined);
  }, []);
  /** Turns a failed account request into an answer the screen can show. */
  const attempt = async (work: () => Promise<Answer>): Promise<Answer> => {
    try { return await work(); } catch (error) { return { ok: false, message: accountProblem(error) }; }
  };
  const signOut = async () => {
    become(null);
    try { await supabase().auth.signOut({ scope: "local" }); } catch { /* The session is also dropped when Persona next opens without its archive. */ }
  };
  const state: SyncState = !user ? "Local only" : counts.conflicts ? "Needs attention" : syncing ? "Syncing" : problem || counts.waiting ? "Pending" : "Synced";
  return <Context.Provider value={{
    available: accountsAvailable, ready, email: user?.email ?? null, welcomed: !!user?.welcomed, markWelcomed, profile: user?.profile ?? noProfile, saveProfile, owner: link.email, state, counts, lastSyncedAt: link.lastSyncedAt, problem, notice, revision,
    syncNow: () => { failures.current = 0; void refresh(); void run(); },
    signIn: (email, password) => attempt(async () => {
      const { data, error } = await supabase().auth.signInWithPassword({ email, password });
      if (error) throw error;
      return start(data.session);
    }),
    signUp: (email, password, about) => attempt(async () => {
      const { data, error } = await supabase().auth.signUp({ email, password, options: { emailRedirectTo: emailLink("account"), data: accountData(about) } });
      if (error) throw error;
      return data.session ? start(data.session) : { ok: true, message: "Check your email and open the link to confirm your address. Then come back here and Persona signs you in. If you already had an account with this email, sign in with its password." };
    }),
    openEmailLink: code => attempt(async () => {
      const { data, error } = await supabase().auth.exchangeCodeForSession(code);
      if (error) throw error;
      return start(data.session);
    }),
    sendReset: email => attempt(async () => {
      await sendPasswordLink(email);
      return { ok: true, message: "If there is an account with this email, a link to choose a new password is on its way. You can open it on any device." };
    }),
    setPassword: (link, password) => attempt(async () => {
      await changePassword(link, password);
      return { ok: true, message: "Your password was changed." };
    }),
    signOut,
    removeAccount: () => attempt(async () => {
      if (!user) throw new SignInNeededError();
      if (await countMissingAudio(db)) return { ok: false, message: "Some voice notes or files have not arrived on this device yet. Sync first, so they are not lost with the account." };
      await deleteAccount(user.id);
      await signOut();
      await unlinkAccount(db);
      await refresh();
      return { ok: true, message: "Your account and everything in it was deleted. Your archive is still on this device." };
    }),
    forgetOwner: () => attempt(async () => { await unlinkAccount(db); await refresh(); return done; }),
  }}>{children}</Context.Provider>;
}
