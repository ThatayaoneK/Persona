// Runs on Supabase, not in the app. It is not deployed. See README.md beside this file for what has to be set first.
import Anthropic from "npm:@anthropic-ai/sdk@1";
import { createClient } from "npm:@supabase/supabase-js@2";
import { anthropicSuggester, googleTranscriber, openaiSuggester, openaiTranscriber } from "./providers.ts";
import { handle, type Parts } from "./service.ts";

declare const Deno: { env: { get: (name: string) => string | undefined }; serve: (work: (request: Request) => Promise<Response>) => void };
const set = (name: string) => Deno.env.get(name)?.trim() ?? "";
const number = (name: string, usual: number) => { const value = Number(set(name) || usual); return Number.isFinite(value) && value >= 0 ? value : 0; };

const admin = createClient(set("SUPABASE_URL"), set("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false, autoRefreshToken: false } });
const [anthropic, openai, google] = [set("ANTHROPIC_API_KEY"), set("OPENAI_API_KEY"), set("GOOGLE_SPEECH_API_KEY")];
const parts: Parts = {
  settings: { allowed: set("VOICE_ALLOWED_USERS").split(",").map(item => item.trim()).filter(Boolean), monthlyLimit: number("VOICE_MONTHLY_LIMIT_USD", 0), perMinute: number("VOICE_PER_MINUTE", 3), perDay: number("VOICE_PER_DAY", 40) },
  userOf: async token => token ? (await admin.auth.getUser(token)).data.user?.id ?? null : null,
  ledger: {
    reserve: async ({ user, request, action, provider, cost }, { month, perMinute, perDay }) => {
      const { data, error } = await admin.rpc("reserve_voice_use", { p_user: user, p_request: request, p_action: action, p_provider: provider, p_cost: cost, p_month: month, p_per_minute: perMinute, p_per_day: perDay });
      if (error) throw error;
      return data;
    },
    settle: async (request, cost) => { const { error } = await admin.rpc("settle_voice_use", { p_request: request, p_cost: cost }); if (error) throw error; },
    spent: async () => { const { data, error } = await admin.rpc("voice_spent"); if (error) throw error; return Number(data); },
  },
  suggester: set("VOICE_SUGGESTER") === "anthropic" && anthropic ? anthropicSuggester(new Anthropic({ apiKey: anthropic })) : set("VOICE_SUGGESTER") === "openai" && openai ? openaiSuggester(openai) : undefined,
  transcriber: set("VOICE_TRANSCRIBER") === "openai" && openai ? openaiTranscriber(openai) : set("VOICE_TRANSCRIBER") === "google" && google ? googleTranscriber(google) : undefined,
};
Deno.serve(request => handle(request, parts).catch(() => Response.json({ error: "off" }, { status: 500, headers: { "access-control-allow-origin": "*" } })));
