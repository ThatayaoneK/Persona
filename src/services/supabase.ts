import { AppState, Platform } from "react-native";
import Constants from "expo-constants";
import { createClient, isAuthError, isAuthRetryableFetchError, type Session, type SupabaseClient } from "@supabase/supabase-js";
import { newId } from "@/lib/ids";
import type { PasswordLink } from "@/features/account/passwordLink";
import { sessionStore } from "@/services/sessionStore";
import type { PushResult, RemoteChange, Transport, VoiceTransport } from "@/types/sync";

/** The publishable key only identifies the project. Row level security decides what a signed-in person can reach. Never put a secret key here. */
const project = Constants.expoConfig?.extra?.supabase as { url?: string; publishableKey?: string } | undefined;
const url = process.env.EXPO_PUBLIC_SUPABASE_URL || project?.url || "";
const publishableKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY || project?.publishableKey || "";
export const accountsAvailable = !!url && !!publishableKey;

let client: SupabaseClient | null = null;
/** Made on first use, because the website is also drawn once on a server, where there is no session to read. */
export function supabase(): SupabaseClient {
  if (client) return client;
  const made = createClient(url, publishableKey, { auth: { storage: sessionStore, flowType: "pkce", detectSessionInUrl: false, persistSession: true, autoRefreshToken: true } });
  if (Platform.OS !== "web") AppState.addEventListener("change", state => { void (state === "active" ? made.auth.startAutoRefresh() : made.auth.stopAutoRefresh()); });
  client = made;
  return made;
}

/** Where links in Persona's emails lead. Always the website, also from the app, because an email can be opened on any device. Each one must be on the project's list of allowed redirects. */
export const emailLink = (route: "account" | "reset-password") => `${Platform.OS === "web" ? window.location.origin : Constants.expoConfig?.extra?.website as string}/${route}`;

/**
 * Asks for and opens links that change a password. Unlike the main client, its links also work on a device that did not ask for them.
 * It keeps nothing, so opening such a link never signs anyone in.
 */
const passwordClient = () => createClient(url, publishableKey, { auth: { flowType: "implicit", detectSessionInUrl: false, persistSession: false, autoRefreshToken: false, storageKey: "persona-password" } });
export async function sendPasswordLink(email: string): Promise<void> {
  const { error } = await passwordClient().auth.resetPasswordForEmail(email, { redirectTo: emailLink("reset-password") });
  if (error) throw error;
}
export async function changePassword(link: PasswordLink, password: string): Promise<void> {
  const { auth } = passwordClient();
  const opened = await auth.setSession({ access_token: link.access, refresh_token: link.refresh });
  if (opened.error) throw opened.error;
  const { error } = await auth.updateUser({ password });
  if (error) throw error;
  await auth.signOut({ scope: "local" }).catch(() => undefined);
}

/** The stored session, or "offline" when it exists but could not be renewed right now. */
export async function currentSession(): Promise<Session | "offline" | null> {
  const { data, error } = await supabase().auth.getSession();
  return data.session ?? (error && isAuthRetryableFetchError(error) ? "offline" : null);
}

export class SignInNeededError extends Error {}
export class OfflineError extends Error {}
/** The account was deleted from another device. This device's sign-in can outlive it by up to an hour. */
export class AccountGoneError extends Error {}

async function requireSession(userId: string): Promise<Session> {
  const session = await currentSession();
  if (session === "offline") throw new OfflineError();
  if (session?.user.id !== userId) throw new SignInNeededError();
  return session;
}
/** Runs a request that is given up after a while. */
async function within<T>(ms: number, work: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try { return await work(controller.signal); } finally { clearTimeout(timer); }
}
async function call<T>(userId: string, name: string, args?: Record<string, unknown>): Promise<T> {
  await requireSession(userId);
  return within(30_000, async signal => {
    const { data, error, status } = await supabase().rpc(name, args).abortSignal(signal);
    if (!error) return data as T;
    if (status === 0) throw new OfflineError();
    if (status === 401 || status === 403) throw new SignInNeededError();
    throw new Error(error.message);
  });
}

const bucket = "voice-notes";
const audioTimeout = 5 * 60_000;
type VoiceRow = { id: string; name: string; entry_id: string; recorded_at: string; duration_ms: number; mime_type: string; deleted: boolean };
const voiceTransport = (userId: string): VoiceTransport => ({
  async list() {
    await requireSession(userId);
    const found: VoiceRow[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await supabase().from("voice_notes").select("id, name, entry_id, recorded_at, duration_ms, mime_type, deleted").order("id").range(from, from + 999);
      if (error) throw new Error(error.message);
      found.push(...data);
      if (data.length < 1000) break;
    }
    return found.map(row => ({ id: row.id, name: row.name, entryId: row.entry_id, recordedAt: new Date(row.recorded_at).toISOString(), durationMs: row.duration_ms, mimeType: row.mime_type, deleted: row.deleted }));
  },
  // Recordings and files are private, so no copy may stay in a cache after they are removed.
  async upload(note) {
    const { access_token } = await requireSession(userId);
    const response = await within(audioTimeout, signal => fetch(`${url}/storage/v1/object/${bucket}/${userId}/${note.id}`, {
      method: "POST", signal, headers: { authorization: `Bearer ${access_token}`, apikey: publishableKey, "content-type": note.mimeType, "cache-control": "no-store" }, body: note.audio.slice().buffer,
    }));
    if (!response.ok) {
      const problem = await response.json().catch(() => null) as { statusCode?: string; error?: string } | null;
      const code = Number(problem?.statusCode) || response.status;
      // An earlier try may have stored the file before its confirmation was lost.
      if (code !== 409) { if (code === 400 || code === 413 || code === 415) return false; throw new Error("The file could not be sent."); }
    }
    const { error } = await supabase().from("voice_notes").upsert({ id: note.id, name: note.name, entry_id: note.entryId, recorded_at: note.recordedAt, duration_ms: Math.round(note.durationMs), mime_type: note.mimeType }, { onConflict: "owner_id,id", ignoreDuplicates: true });
    if (error) throw new Error(error.message);
    return true;
  },
  async download(id) {
    const { access_token } = await requireSession(userId);
    // Supabase's network keeps a copy of what it serves for a while, even after the file is removed. A new address each time means that copy is never served again.
    return within(audioTimeout, async signal => {
      const response = await fetch(`${url}/storage/v1/object/authenticated/${bucket}/${userId}/${id}?once=${newId()}`, { signal, cache: "no-store", headers: { authorization: `Bearer ${access_token}`, apikey: publishableKey } });
      if (response.ok) return new Uint8Array(await response.arrayBuffer());
      if (response.status === 404 || response.status === 400) return null;
      throw new Error("The file could not be fetched.");
    });
  },
  async remove(ids) {
    await requireSession(userId);
    for (let i = 0; i < ids.length; i += 100) {
      const some = ids.slice(i, i + 100);
      const { error } = await supabase().from("voice_notes").update({ deleted: true }).in("id", some);
      if (error) throw new Error(error.message);
      const files = await supabase().storage.from(bucket).remove(some.map(id => `${userId}/${id}`));
      if (files.error) throw files.error;
    }
  },
});
export const accountTransport = (userId: string): Transport => ({
  pull: async since => {
    const page = await call<{ format?: number; more: boolean; changes: RemoteChange[] }>(userId, "pull_changes", { since });
    // An account that has sent records before always has a counter.
    if (since > 0 && !page.changes.length) {
      const { data, error } = await supabase().from("sync_heads").select("revision");
      if (error) throw new OfflineError();
      if (!data.length) throw new AccountGoneError();
    }
    return page;
  },
  push: changes => call<PushResult[]>(userId, "push_changes", { changes }),
  voice: voiceTransport(userId),
});
/** A short mark that differs whenever the account holds something new. Much lighter than a sync, so it can be asked for often. */
export async function accountMark(userId: string): Promise<string> {
  await requireSession(userId);
  return within(10_000, async signal => {
    const files = (deleted: boolean) => supabase().from("voice_notes").select("id", { count: "exact", head: true }).eq("deleted", deleted).abortSignal(signal);
    const [head, kept, removed] = await Promise.all([supabase().from("sync_heads").select("revision").abortSignal(signal), files(false), files(true)]);
    if (head.error || kept.error || removed.error) throw new OfflineError();
    return JSON.stringify([head.data, kept.count, removed.count]);
  });
}
/** Deletes the recordings and files first, because deleting the account only reaches the database. */
export async function deleteAccount(userId: string): Promise<void> {
  await requireSession(userId);
  const files = supabase().storage.from(bucket);
  for (;;) {
    const { data, error } = await files.list(userId, { limit: 100 });
    if (error) throw error;
    if (!data.length) break;
    const removed = await files.remove(data.map(file => `${userId}/${file.name}`));
    if (removed.error) throw removed.error;
    if (!removed.data.length) throw new Error("Some files could not be removed.");
  }
  await call<void>(userId, "delete_account");
}

/** Says what went wrong with an account request in plain words. */
export function accountProblem(error: unknown): string {
  if (error instanceof OfflineError || (isAuthError(error) && isAuthRetryableFetchError(error))) return "Persona could not reach your account. Check your connection and try again.";
  if (error instanceof SignInNeededError) return "Please sign in again.";
  switch (isAuthError(error) ? error.code : "") {
    case "invalid_credentials": return "That email and password do not match an account.";
    case "email_not_confirmed": return "Confirm your email first. Open the link Persona sent you, then sign in.";
    case "user_already_exists": case "email_exists": return "There is already an account with this email. Sign in instead.";
    case "weak_password": return "Choose a longer or less common password.";
    case "same_password": return "That is already your password. Sign in with it, or choose a different one.";
    case "email_address_invalid": case "validation_failed": return "Check that the email address is complete.";
    case "email_address_not_authorized": return "Persona cannot send email to this address yet.";
    case "over_email_send_rate_limit": return "Too many emails were sent. Wait an hour, then try again.";
    case "over_request_rate_limit": return "Too many attempts. Wait a few minutes, then try again.";
    case "signup_disabled": return "New accounts are not open right now.";
    default: return "That did not work. Please try again.";
  }
}
