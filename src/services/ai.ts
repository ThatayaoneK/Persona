import Constants from "expo-constants";
import { checkSuggestions, type Suggestions } from "@/features/voice/suggestions";
import type { KnownNames } from "@/features/voice/extract";
import { newId } from "@/lib/ids";
import { accountsAvailable, currentSession, supabase } from "@/services/supabase";

/**
 * The optional online helpers. They run in Persona's own backend, which holds the keys, the limits and the spending. This
 * app never holds a key. They stay off until the backend has a provider, `extra.cloudVoice` is true in app.json, someone
 * is signed in, and that person switched them on for this device. Every single use is asked for with a button.
 */
export const cloudBuilt = accountsAvailable && Constants.expoConfig?.extra?.cloudVoice === true;
export type CloudService = { /** Who receives it, such as "Anthropic". */ provider: string; /** The most it can cost, in US dollars: for one set of suggestions, or for each minute written down. */ price: number; /** Characters or milliseconds. */ most: number };
export type Cloud = { suggestions: CloudService | null; transcription: CloudService | null; /** US dollars this month, and where it stops. */ spent: number; limit: number };
/** What the person agreed to on this device. */
export type CloudConsent = { suggestions: boolean; transcription: boolean };
export const noConsent: CloudConsent = { suggestions: false, transcription: false };

/** Says in words that can be shown why nothing came back. */
export class CloudError extends Error {}
const problems: Record<string, string> = {
  limit: "This month’s limit for online help is reached. Nothing was sent to a provider, and nothing was charged.",
  busy: "Online help was used very recently. Wait a minute, then try again.",
  size: "This is too long for online help.",
  off: "Online help is not set up.",
  provider: "The provider could not answer. Persona did not ask again by itself, because that could cost twice.",
};
async function ask<T>(action: "status" | "suggest" | "transcribe", body: string | ArrayBuffer, headers: Record<string, string> = {}): Promise<T> {
  if (!cloudBuilt) throw new CloudError(problems.off);
  const session = await currentSession();
  if (!session) throw new CloudError("Sign in to use online help.");
  if (session === "offline") throw new CloudError("You are offline.");
  // The request id lets the backend refuse to pay twice for the same request.
  const { data, error } = await supabase().functions.invoke("voice", { body, headers: { "x-persona-action": action, "x-persona-request": newId(), "content-type": typeof body === "string" ? "application/json" : "application/octet-stream", ...headers } });
  if (error) {
    const answer = await (error.context instanceof Response ? error.context.json().catch(() => null) : null) as { error?: string } | null;
    throw new CloudError(problems[answer?.error ?? ""] ?? "Online help could not be reached. Nothing was changed.");
  }
  return data as T;
}
export const cloudState = () => ask<Cloud>("status", "{}");
/** Sends the words, and never the sound. What comes back is checked field by field, and is only ever a suggestion. */
export async function suggestWithAi(transcript: string, today: string, known: KnownNames): Promise<Suggestions> {
  const answer = await ask<{ suggestions: unknown }>("suggest", JSON.stringify({ transcript, today, projects: known.projects.map(item => item.name).slice(0, 50), clients: known.clients.slice(0, 50), skills: known.skills.slice(0, 100) }));
  try { return checkSuggestions(answer.suggestions, transcript); }
  catch { throw new CloudError("The answer could not be used, so nothing was filled in."); }
}
/** Sends one recording, after the person asked for that. */
export const transcribeOnline = async (audio: Uint8Array, mimeType: string, durationMs: number): Promise<string> =>
  (await ask<{ text: string }>("transcribe", audio.slice().buffer, { "x-persona-type": mimeType, "x-persona-ms": String(durationMs) })).text;
