import { AppState, Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import * as Linking from "expo-linking";
import { createClient, isAuthError, isAuthRetryableFetchError, type Session, type SupabaseClient } from "@supabase/supabase-js";
import type { PushResult, RemoteChange, Transport } from "@/types/sync";

/** The publishable key only identifies the project. Row level security decides what a signed-in person can reach. Never put a secret key here. */
const project = Constants.expoConfig?.extra?.supabase as { url?: string; publishableKey?: string } | undefined;
const url = process.env.EXPO_PUBLIC_SUPABASE_URL || project?.url || "";
const publishableKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY || project?.publishableKey || "";
export const accountsAvailable = !!url && !!publishableKey;

let client: SupabaseClient | null = null;
/** Made on first use, because the website is also drawn once on a server, where there is no session to read. */
export function supabase(): SupabaseClient {
  if (client) return client;
  const made = createClient(url, publishableKey, { auth: { storage: AsyncStorage, flowType: "pkce", detectSessionInUrl: false, persistSession: true, autoRefreshToken: true } });
  if (Platform.OS !== "web") AppState.addEventListener("change", state => { void (state === "active" ? made.auth.startAutoRefresh() : made.auth.stopAutoRefresh()); });
  client = made;
  return made;
}

/** Where links in Persona's emails lead. Each one must be on the project's list of allowed redirects. */
export const emailLink = (route: "account" | "reset-password") => Platform.OS === "web" ? `${window.location.origin}/${route}` : Linking.createURL(route);

/** The stored session, or "offline" when it exists but could not be renewed right now. */
export async function currentSession(): Promise<Session | "offline" | null> {
  const { data, error } = await supabase().auth.getSession();
  return data.session ?? (error && isAuthRetryableFetchError(error) ? "offline" : null);
}

export class SignInNeededError extends Error {}
export class OfflineError extends Error {}
/** The account was deleted from another device. This device's sign-in can outlive it by up to an hour. */
export class AccountGoneError extends Error {}

async function call<T>(userId: string, name: string, args?: Record<string, unknown>): Promise<T> {
  const session = await currentSession();
  if (session === "offline") throw new OfflineError();
  if (session?.user.id !== userId) throw new SignInNeededError();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30_000);
  try {
    const { data, error, status } = await supabase().rpc(name, args).abortSignal(controller.signal);
    if (!error) return data as T;
    if (status === 0) throw new OfflineError();
    if (status === 401 || status === 403) throw new SignInNeededError();
    throw new Error(error.message);
  } finally { clearTimeout(timer); }
}
export const accountTransport = (userId: string): Transport => ({
  pull: async since => {
    const page = await call<{ more: boolean; changes: RemoteChange[] }>(userId, "pull_changes", { since });
    // An account that has sent records before always has a counter.
    if (since > 0 && !page.changes.length) {
      const { data, error } = await supabase().from("sync_heads").select("revision");
      if (error) throw new OfflineError();
      if (!data.length) throw new AccountGoneError();
    }
    return page;
  },
  push: changes => call<PushResult[]>(userId, "push_changes", { changes }),
});
export const deleteAccount = (userId: string) => call<void>(userId, "delete_account");

/** Says what went wrong with an account request in plain words. */
export function accountProblem(error: unknown): string {
  if (error instanceof OfflineError || (isAuthError(error) && isAuthRetryableFetchError(error))) return "Persona could not reach your account. Check your connection and try again.";
  if (error instanceof SignInNeededError) return "Please sign in again.";
  switch (isAuthError(error) ? error.code : "") {
    case "invalid_credentials": return "That email and password do not match an account.";
    case "email_not_confirmed": return "Confirm your email first. Open the link Persona sent you, then sign in.";
    case "user_already_exists": case "email_exists": return "There is already an account with this email. Sign in instead.";
    case "weak_password": return "Choose a longer or less common password.";
    case "same_password": return "Choose a password you have not used here before.";
    case "email_address_invalid": case "validation_failed": return "Check that the email address is complete.";
    case "email_address_not_authorized": return "Persona cannot send email to this address yet.";
    case "over_email_send_rate_limit": return "Too many emails were sent. Wait an hour, then try again.";
    case "over_request_rate_limit": return "Too many attempts. Wait a few minutes, then try again.";
    case "signup_disabled": return "New accounts are not open right now.";
    default: return "That did not work. Please try again.";
  }
}
