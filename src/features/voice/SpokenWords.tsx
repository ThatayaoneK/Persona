import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ActivityIndicator, Text, TextInput, View } from "react-native";
import { Button, Confirm, IconButton, ToggleRow } from "@/components/ui";
import type { Draft } from "@/features/archive/draft";
import { useDatabase } from "@/features/archive/DatabaseProvider";
import { skillsUsed } from "@/features/growth/growth";
import { extract, type KnownNames } from "@/features/voice/extract";
import { applyField, fillIn, maxKeptTranscript, maxSkills, nothingSuggested, stillFilled, takeBack, type Filled, type SuggestedField, type Suggestions } from "@/features/voice/suggestions";
import { useCloud } from "@/hooks/useCloud";
import { fullDate, todayKey } from "@/lib/dates";
import { base, palette, text } from "@/lib/theme";
import { CloudError, suggestWithAi, transcribeOnline } from "@/services/ai";
import { getVoiceAudio } from "@/services/database";
import { fileSize } from "@/services/files";
import { chooseEngine, NoRoomError, NoSpeechError, StoppedError, tidyTranscript, transcribe, type Choice, type SpeechEngine } from "@/services/speech/engine";
import { canTranscribe, speechEngines } from "@/services/speech/engines";
import { isMoment, kindNames, statusNames, type ArchiveEntry, type EntryKind, type EntryStatus, type VoiceNote, type VoiceRecording } from "@/types/entry";

export function namesIn(entries: ArchiveEntry[]): KnownNames {
  const projects = new Map<string, KnownNames["projects"][number]>();
  for (const { project, area, client } of entries.filter(isMoment)) if (project && !projects.has(project)) projects.set(project, { name: project, area, client });
  return { projects: [...projects.values()], clients: [...new Set(entries.map(entry => entry.client).filter(Boolean))], skills: skillsUsed(entries) };
}
const reasonOf = (problem: unknown) => (problem instanceof Error ? problem.message : String(problem)).split("\n")[0].slice(0, 160);
const fieldNames: Record<SuggestedField, string> = { title: "Title", note: "Words", kind: "This is…", area: "Workspace", date: "Day", status: "Status", project: "Project", client: "Client", startDate: "Started", targetDate: "Target date" };
const shown = (field: SuggestedField, value: string) => field === "kind" ? kindNames[value as EntryKind] : field === "status" ? statusNames[value as EntryStatus] : field === "date" || field === "startDate" || field === "targetDate" ? fullDate(value) : value;
const price = (dollars: number) => dollars < 0.01 ? "less than 1 US cent" : `up to about US$${dollars.toFixed(2)}`;

/** Recognisers share the microphone and a lot of memory, so one recording is written down at a time. */
let turn: Promise<unknown> = Promise.resolve();
const inTurn = <T,>(work: () => Promise<T>): Promise<T> => { const mine = turn.then(work, work); turn = mine.catch(() => undefined); return mine; };

type Phase = { at: "rest" | "checking" } | { at: "offer"; choice: Choice } | { at: "fetching"; part: number } | { at: "working"; part: number; soFar: string } | { at: "problem"; message: string; choice?: Choice };
type Props = {
  note: VoiceNote | VoiceRecording; transcript: string; onTranscript: (transcript: string) => void;
  /** Starts by itself, right after recording. */
  auto: boolean;
  entries: ArchiveEntry[]; draft: Draft; onDraft: (draft: Draft) => void;
  /** The form as it opened. Without it the entry is already saved, and only the words are offered. */
  untouched?: Draft;
  keep?: boolean; onKeep?: (keep: boolean) => void;
};
/** What was said in one recording: writing it down, correcting it, and putting it in the entry. Nothing is saved from here. */
export function SpokenWords({ note, transcript, onTranscript, auto, entries, draft, onDraft, untouched, keep = true, onKeep }: Props) {
  const db = useDatabase();
  const cloud = useCloud();
  const [phase, setPhase] = useState<Phase>({ at: "rest" });
  const [open, setOpen] = useState(!!transcript);
  const [found, setFound] = useState<{ suggestions: Suggestions; filled: Filled } | null>(null);
  const [added, setAdded] = useState(false);
  const [asking, setAsking] = useState<"suggest" | "transcribe" | null>(null);
  const [thinking, setThinking] = useState(false);
  const [problem, setProblem] = useState("");
  const mounted = useRef(true);
  const stop = useRef<AbortController | null>(null);
  const latest = useRef(draft);
  latest.current = draft;
  const known = useMemo(() => namesIn(entries), [entries]);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; stop.current?.abort(); }; }, []);
  const show = (next: Phase) => { if (mounted.current) setPhase(next); };
  const heard = (words: string) => { if (mounted.current) { onTranscript(words); setOpen(true); setFound(null); setAdded(false); setPhase({ at: "rest" }); } };

  async function sound() {
    const audio = "audio" in note ? note.audio : await getVoiceAudio(db, note.id);
    if (!audio?.length) throw new Error("The recording has not arrived on this device yet");
    return audio;
  }
  async function begin() {
    if (stop.current) return;
    show({ at: "checking" });
    const choice = await chooseEngine(speechEngines);
    if (!mounted.current) return;
    if (choice.ready.length) await write(choice);
    else show({ at: "offer", choice });
  }
  async function write(choice: Choice) {
    const abort = stop.current = new AbortController();
    show({ at: "working", part: 0, soFar: "" });
    const update = (next: { part?: number; soFar?: string }) => { if (mounted.current && !abort.signal.aborted) setPhase(now => now.at === "working" ? { ...now, ...next } : now); };
    try {
      const audio = await sound();
      const result = await inTurn(async () => { if (abort.signal.aborted) throw new StoppedError(); return transcribe(choice.ready, { audio, mimeType: note.mimeType, durationMs: note.durationMs, names: [...known.projects.map(item => item.name), ...known.clients, ...known.skills] }, { text: soFar => update({ soFar }), progress: part => update({ part }) }, abort.signal); });
      heard(result.text);
    } catch (failure) {
      if (failure instanceof StoppedError) show({ at: "rest" });
      else if (failure instanceof NoSpeechError) show({ at: "problem", message: "No words were heard in this recording. It is still here, and you can listen to it or try again." });
      else show({ at: "problem", message: `This recording could not be written down. It is still here, and you can try again. (${reasonOf(failure)})`, choice });
    } finally { if (stop.current === abort) stop.current = null; }
  }
  async function fetchEngine(engine: SpeechEngine) {
    if (stop.current) return;
    const abort = stop.current = new AbortController();
    show({ at: "fetching", part: 0 });
    try {
      const done = await engine.prepare!(part => { if (!abort.signal.aborted) show({ at: "fetching", part }); }, abort.signal);
      stop.current = null;
      if (done) await begin();
      else show({ at: "problem", message: "Your phone is fetching this by itself now, which can take a few minutes. Your recording is kept. Try again later, also after you saved the entry." });
    } catch (failure) {
      stop.current = null;
      if (failure instanceof StoppedError) show({ at: "rest" });
      else show({ at: "problem", message: failure instanceof NoRoomError ? "There is not enough free storage on this device. Your recording is kept." : `The download did not finish. Your recording is kept. Check your connection, then try again. (${reasonOf(failure)})` });
    }
  }
  const began = useRef(false);
  useEffect(() => { if (auto && !began.current && !transcript && canTranscribe(note.mimeType)) { began.current = true; void begin(); } });

  function use(suggestions: Suggestions) {
    // Filling in again starts from what was there before, except for what the person changed meanwhile.
    const start = found ? takeBack(latest.current, found.filled) : latest.current;
    const filled = fillIn(start, untouched ?? start, suggestions);
    setFound({ suggestions, filled }); setOpen(false); setAdded(true); setProblem("");
    onDraft(filled.next);
  }
  function choose(at: number, value: string) {
    if (!found) return;
    const { field } = found.suggestions.choices[at];
    onDraft({ ...draft, ...applyField(draft, field, value) });
    setFound({ ...found, suggestions: { ...found.suggestions, choices: found.suggestions.choices.filter((_, i) => i !== at) } });
  }
  function addSkill(name: string) {
    if (!found) return;
    onDraft({ ...draft, extra: { ...draft.extra, skills: [...draft.extra.skills ?? [], name].slice(0, maxSkills) } });
    setFound({ ...found, suggestions: { ...found.suggestions, maybeSkills: found.suggestions.maybeSkills.filter(item => item !== name) } });
  }
  async function online(what: "suggest" | "transcribe") {
    setAsking(null); setThinking(true); setProblem("");
    try {
      if (what === "suggest") { const suggestions = await suggestWithAi(transcript, todayKey(), known); if (mounted.current) use(suggestions); }
      else { const words = tidyTranscript(await transcribeOnline(await sound(), note.mimeType, note.durationMs)); if (words) heard(words); else throw new CloudError("No words were heard in this recording."); }
    } catch (failure) { if (mounted.current) setProblem(failure instanceof CloudError ? failure.message : "Online help did not answer. Your recording and its words are still here."); }
    finally { if (mounted.current) setThinking(false); }
  }

  if (!canTranscribe(note.mimeType)) return null;
  const row = (children: ReactNode) => <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{children}</View>;
  const box = (children: ReactNode) => <View accessibilityLabel="What you said" style={[base.card, { padding: 14, gap: 12 }]}>{children}</View>;
  const sendSound = cloud?.transcription && note.durationMs <= cloud.transcription.most && (asking === "transcribe"
    ? <Confirm question={`Send this recording to ${cloud.transcription.provider}?`} detail={`The sound leaves this device to be written down. This costs ${price(cloud.transcription.price * Math.ceil(note.durationMs / 60_000))}. This month: US$${cloud.spent.toFixed(2)} of US$${cloud.limit.toFixed(2)}.`} action="Send recording" cancel="Not now" onConfirm={() => void online("transcribe")} onCancel={() => setAsking(null)} />
    : <Button tone="plain" icon="cloud-upload-outline" title="Write it down online" disabled={thinking} onPress={() => setAsking("transcribe")} />);
  const online_ = <>{thinking && <View accessibilityLiveRegion="polite" style={{ flexDirection: "row", gap: 10 }}><ActivityIndicator color={palette.green} /><Text style={text.body}>Waiting for the answer…</Text></View>}{!!problem && <Text accessibilityRole="alert" style={text.error}>{problem}</Text>}</>;
  const offers = (choice: Choice) => choice.offers.map(({ engine, bytes }) => <View key={engine.id} style={{ gap: 8, alignItems: "flex-start" }}>
    <Text style={text.body}>{bytes ? `Persona can fetch a speech recogniser once (about ${fileSize(bytes)}, English). It stays on this device, and your recordings are not sent anywhere. You can remove it in Settings.` : "Your device has a speech recogniser of its own that works without sending your recording anywhere. It has to fetch its English part once. The size is decided by the maker of your device or browser."}</Text>
    <Button tone="plain" icon="download-outline" title={bytes ? `Download (${fileSize(bytes)})` : "Let my device fetch it"} onPress={() => void fetchEngine(engine)} />
  </View>);

  if (phase.at === "checking") return null;
  if (phase.at === "fetching") return box(<><Text accessibilityLiveRegion="polite" style={text.body}>{phase.part ? `Fetching the speech recogniser: ${Math.floor(phase.part * 100)}%` : "Fetching the speech recogniser…"}</Text>{row(<Button tone="plain" title="Stop" onPress={() => stop.current?.abort()} />)}</>);
  if (phase.at === "working") return box(<>
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}><ActivityIndicator color={palette.green} /><Text accessibilityLiveRegion="polite" style={text.label}>{`Writing down what you said${phase.part >= 0.01 ? ` · ${Math.floor(phase.part * 100)}%` : "…"}`}</Text></View>
    {!!phase.soFar && <Text style={text.body}>{phase.soFar}</Text>}
    {row(<Button tone="plain" title="Stop" onPress={() => stop.current?.abort()} />)}
  </>);
  if (phase.at === "offer") return box(<>
    <Text style={text.label}>Turn this recording into words?</Text>
    {offers(phase.choice)}
    {!phase.choice.offers.length && <Text style={text.body}>{`Nothing on this device can write it down. Your recording is kept, and you can type what matters. ${phase.choice.reasons.join(" ")}`}</Text>}
    {sendSound}{online_}
    {row(<Button tone="plain" title="Not now" onPress={() => setPhase({ at: "rest" })} />)}
  </>);
  if (phase.at === "problem") return box(<>
    <Text accessibilityRole="alert" style={text.body}>{phase.message}</Text>
    {phase.choice && offers(phase.choice)}{sendSound}{online_}
    {row(<><Button tone="plain" icon="refresh" title="Try again" onPress={() => void begin()} />{!!transcript && <Button tone="plain" title="Keep the words I had" onPress={() => setPhase({ at: "rest" })} />}</>)}
  </>);
  if (!transcript && !open) return <View style={{ gap: 8 }}>{row(<><Button tone="plain" icon="text-outline" title="Write down what I said" onPress={() => void begin()} /></>)}{online_}</View>;

  const rows = found ? found.filled.fields.filter(field => field !== "note" && stillFilled(draft, found.filled, field)) : [];
  const skills = found ? found.filled.skills.filter(name => draft.extra.skills?.includes(name)) : [];
  const takeOut = (label: string, value: string, out: () => void) => <View key={`${label} ${value}`} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
    <View style={{ flex: 1, minWidth: 0 }}><Text style={text.small}>{label}</Text><Text style={text.label}>{value}</Text></View>
    <IconButton icon="close" label={`Take out ${label}: ${value}`} onPress={out} />
  </View>;
  const words = transcript.trim();
  return box(<>
    {open ? <>
      <Text style={text.label}>What Persona heard</Text>
      <Text style={text.small}>Correct anything that was heard wrong before you use it.</Text>
      <TextInput accessibilityLabel="What Persona heard" value={transcript} onChangeText={onTranscript} multiline textAlignVertical="top" style={[base.field, { minHeight: 96, paddingVertical: 12, lineHeight: 22 }]} />
      {words.length > maxKeptTranscript && <Text style={text.small}>This is long. Beside the entry, only the first part is kept, so use the words to keep all of them.</Text>}
      {row(<>
        {untouched && <Button title="Fill in the entry" disabled={!words} onPress={() => use(extract(words, todayKey(), known))} />}
        <Button tone="plain" title={untouched ? "Use only the words" : "Add to the notes"} disabled={!words} onPress={() => use({ ...nothingSuggested, fields: { note: words } })} />
        <Button tone="plain" icon="refresh" title="Write it down again" onPress={() => void begin()} />
        {untouched && cloud?.suggestions && words.length <= cloud.suggestions.most && asking !== "suggest" && <Button tone="plain" icon="sparkles-outline" title="Suggest with AI" disabled={!words || thinking} onPress={() => setAsking("suggest")} />}
      </>)}
      {asking === "suggest" && cloud?.suggestions && <Confirm question={`Send these words to ${cloud.suggestions.provider}?`} detail={`Only the words above and the names of your projects, clients and skills are sent, not the recording. This costs ${price(cloud.suggestions.price)}. This month: US$${cloud.spent.toFixed(2)} of US$${cloud.limit.toFixed(2)}. You check every suggestion before you save.`} action="Send words" cancel="Not now" onConfirm={() => void online("suggest")} onCancel={() => setAsking(null)} />}
    </> : <>
      <Text accessibilityLiveRegion="polite" style={text.label}>{rows.length || skills.length ? "Filled in from what you said" : added ? "Your words are in the entry" : "Written down"}</Text>
      {(rows.length > 0 || skills.length > 0) && <Text style={text.small}>Check it, change it above or under More details, or take it out. Nothing is kept until you save.</Text>}
      {rows.map(field => takeOut(fieldNames[field], shown(field, String(draft[field])), () => found && onDraft(takeBack(draft, found.filled, [field], []))))}
      {skills.map(name => takeOut("Skill", name, () => found && onDraft(takeBack(draft, found.filled, [], [name]))))}
      {found?.suggestions.choices.map((choice, at) => <View key={choice.field} style={{ gap: 8 }}>
        <Text style={text.body}>{`${fieldNames[choice.field]}: not sure${choice.heard ? `, you said “${choice.heard}”` : ""}. ${choice.options.length === 1 ? "Is it this?" : "Is it one of these?"}`}</Text>
        {row(<>{choice.options.map(value => <Button key={value} tone="plain" title={shown(choice.field, value)} onPress={() => choose(at, value)} />)}<Button tone="plain" title={choice.options.length === 1 ? "No" : "Neither"} onPress={() => setFound({ ...found, suggestions: { ...found.suggestions, choices: found.suggestions.choices.filter((_, i) => i !== at) } })} /></>)}
      </View>)}
      {!!found?.suggestions.maybeSkills.length && <View style={{ gap: 8 }}><Text style={text.body}>Mentioned, and only added if you tap it:</Text>{row(found.suggestions.maybeSkills.map(name => <Button key={name} tone="plain" icon="add" title={name} label={`Add the skill ${name}`} onPress={() => addSkill(name)} />))}</View>}
      {!!found?.suggestions.vagueDate && <Text style={text.body}>{`You said “${found.suggestions.vagueDate}”. Persona does not guess which day that was, so choose one if it matters.`}</Text>}
      {row(<Button tone="plain" title="Change what was heard" onPress={() => setOpen(true)} />)}
    </>}
    {online_}
    {onKeep && !!words && <ToggleRow title="Keep the recording too" detail={keep ? "The sound is saved with the entry." : "Only the words are saved. The sound is removed when you save."} value={keep} onChange={onKeep} />}
  </>);
}
