/**
 * Persona's optional online help: writing down one recording, or suggesting how to fill in an entry from its words.
 * This part decides who may use it, how much, and what it may cost. It knows no provider and no database, so it can be
 * tested without either. Everything is off until a provider, a monthly limit above zero and the people allowed are set.
 */
export type Suggester = { provider: string; /** The most one request can cost, in US dollars. */ most: (characters: number) => number; suggest: (ask: Ask) => Promise<{ suggestions: unknown; cost: number }> };
export type Transcriber = { provider: string; /** US dollars for each started minute. */ perMinute: number; mostMs: number; takes: (mimeType: string) => boolean; transcribe: (audio: Uint8Array<ArrayBuffer>, mimeType: string) => Promise<{ text: string }> };
export type Ask = { transcript: string; today: string; projects: string[]; clients: string[]; skills: string[] };
export type Entry = { user: string; request: string; action: "suggest" | "transcribe"; provider: string; cost: number };
export type Ledger = {
  /** Counts the most it can cost before anything is sent, all in one step, so two requests at once cannot pass the limit together. */
  reserve: (entry: Entry, limits: { month: number; perMinute: number; perDay: number }) => Promise<"ok" | "limit" | "busy" | "repeat">;
  /** Replaces the reserved amount by what it did cost. */
  settle: (request: string, cost: number) => Promise<void>;
  /** This calendar month, for everyone together. */
  spent: () => Promise<number>;
};
export type Settings = { /** User ids, or "everyone". */ allowed: string[]; monthlyLimit: number; perMinute: number; perDay: number };
export type Parts = { settings: Settings; userOf: (token: string) => Promise<string | null>; ledger: Ledger; suggester?: Suggester; transcriber?: Transcriber };

export const mostCharacters = 12_000;
const mostNames = 200, mostNameLength = 100;
const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, apikey, content-type, x-client-info, x-persona-action, x-persona-request, x-persona-type, x-persona-ms", "access-control-allow-methods": "POST", "cache-control": "no-store" };
const answer = (body: unknown, status = 200) => Response.json(body, { status, headers });
const refuse = (error: "limit" | "busy" | "size" | "off" | "provider" | "form" | "signin", status: number) => answer({ error }, status);
const isUuid = (value: string) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
const names = (value: unknown) => Array.isArray(value) ? value.filter((item): item is string => typeof item === "string" && !!item.trim() && item.length <= mostNameLength).slice(0, mostNames) : [];

/** Reads a body without ever holding more than is allowed, whatever its headers say. */
async function read(request: Request, most: number): Promise<Uint8Array<ArrayBuffer> | null> {
  if (Number(request.headers.get("content-length") ?? 0) > most) return null;
  const pieces: Uint8Array[] = [];
  let size = 0;
  for await (const piece of (request.body ?? new Blob([]).stream()) as unknown as AsyncIterable<Uint8Array>) { size += piece.length; if (size > most) return null; pieces.push(piece); }
  const all = new Uint8Array(size);
  let at = 0;
  for (const piece of pieces) { all.set(piece, at); at += piece.length; }
  return all;
}
export async function handle(request: Request, { settings, userOf, ledger, suggester, transcriber }: Parts): Promise<Response> {
  if (request.method === "OPTIONS") return new Response(null, { headers });
  if (request.method !== "POST") return refuse("form", 405);
  const user = await userOf(request.headers.get("authorization")?.replace(/^Bearer /i, "") ?? "");
  if (!user) return refuse("signin", 401);
  const on = settings.monthlyLimit > 0 && (settings.allowed.includes("everyone") || settings.allowed.includes(user));
  const action = request.headers.get("x-persona-action");
  if (action === "status") {
    if (!on) return answer({ suggestions: null, transcription: null, spent: 0, limit: 0 });
    return answer({
      suggestions: suggester ? { provider: suggester.provider, price: suggester.most(mostCharacters), most: mostCharacters } : null,
      transcription: transcriber ? { provider: transcriber.provider, price: transcriber.perMinute, most: transcriber.mostMs } : null,
      spent: await ledger.spent(), limit: settings.monthlyLimit,
    });
  }
  const id = request.headers.get("x-persona-request") ?? "";
  if (!isUuid(id)) return refuse("form", 400);
  const limits = { month: settings.monthlyLimit, perMinute: settings.perMinute, perDay: settings.perDay };
  /** Reserves, asks the provider once, and settles. When the provider fails the reserved amount stays counted, because it may still charge. */
  async function once<T>(entry: Omit<Entry, "user" | "request">, work: () => Promise<{ value: T; cost: number }>): Promise<T | Response> {
    const reserved = await ledger.reserve({ ...entry, user: user!, request: id }, limits);
    if (reserved !== "ok") return refuse(reserved === "limit" ? "limit" : "busy", reserved === "limit" ? 402 : 429);
    let done: { value: T; cost: number };
    // Only the kind of failure is written down, never the words or the sound.
    try { done = await work(); } catch (problem) { console.error(`${entry.provider} ${entry.action} failed: ${problem instanceof Error ? problem.name : "unknown"}`); return refuse("provider", 502); }
    await ledger.settle(id, Math.min(Math.max(0, done.cost), entry.cost)).catch(() => undefined);
    return done.value;
  }
  if (action === "suggest") {
    if (!on || !suggester) return refuse("off", 404);
    const body = await read(request, 200_000);
    if (!body) return refuse("size", 413);
    let given: Record<string, unknown>;
    try { given = JSON.parse(new TextDecoder().decode(body)); } catch { return refuse("form", 400); }
    if (!given || typeof given.transcript !== "string" || !given.transcript.trim() || typeof given.today !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(given.today)) return refuse("form", 400);
    if (given.transcript.length > mostCharacters) return refuse("size", 413);
    const ask: Ask = { transcript: given.transcript, today: given.today, projects: names(given.projects), clients: names(given.clients), skills: names(given.skills) };
    const suggestions = await once({ action, provider: suggester.provider, cost: suggester.most(ask.transcript.length + [...ask.projects, ...ask.clients, ...ask.skills].join().length) }, async () => { const { suggestions: value, cost } = await suggester.suggest(ask); return { value, cost }; });
    return suggestions instanceof Response ? suggestions : answer({ suggestions });
  }
  if (action === "transcribe") {
    if (!on || !transcriber) return refuse("off", 404);
    const mimeType = request.headers.get("x-persona-type") ?? "";
    const said = Number(request.headers.get("x-persona-ms"));
    if (!transcriber.takes(mimeType) || !Number.isFinite(said) || said <= 0) return refuse("form", 400);
    if (said > transcriber.mostMs) return refuse("size", 413);
    const audio = await read(request, 20 * 1024 * 1024);
    if (!audio) return refuse("size", 413);
    if (!audio.length) return refuse("form", 400);
    // The length is only claimed by the app. Persona records at most 16 kB a second, so a large file cannot pass for a short one.
    const ms = Math.max(said, audio.length / 16.5);
    if (ms > transcriber.mostMs * 1.1) return refuse("size", 413);
    const cost = Math.ceil(ms / 60_000) * transcriber.perMinute;
    const text = await once({ action, provider: transcriber.provider, cost }, async () => ({ value: (await transcriber.transcribe(audio, mimeType)).text, cost }));
    return text instanceof Response ? text : answer({ text });
  }
  return refuse("form", 400);
}
