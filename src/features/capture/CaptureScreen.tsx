import { useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { EntryEditor } from "@/components/EntryEditor";
import { Button, Confirm, Page } from "@/components/ui";
import type { EntryFields as SavedFields } from "@/features/archive/changes";
import { handedSkill } from "@/features/growth/growth";
import { useDatabase } from "@/features/archive/DatabaseProvider";
import { startingStatus, toFields, withDay, type Draft } from "@/features/archive/draft";
import { linkLabel } from "@/features/archive/links";
import { validateEntryDraft } from "@/features/archive/validation";
import { maxTitle, nameFromKept, nameFromWords } from "@/features/capture/naming";
import { SpokenWords } from "@/features/voice/SpokenWords";
import { withTranscript } from "@/features/voice/transcripts";
import { useSync } from "@/features/sync/SyncProvider";
import { useArchive } from "@/hooks/useArchive";
import { useBack } from "@/hooks/useBack";
import { useKeptFiles } from "@/hooks/useKeptFiles";
import { useKeptDraft } from "@/hooks/useKeptDraft";
import { shortDate, todayKey } from "@/lib/dates";
import { newId } from "@/lib/ids";
import { keepStorage } from "@/lib/storage";
import { base, text } from "@/lib/theme";
import { useUnsaved } from "@/lib/unsaved";
import { savedElsewhere } from "@/services/captures";
import { saveEntry } from "@/services/database";
import { entryKinds, kindNames, noDetails, statusNames, type EntryKind, type VoiceRecording } from "@/types/entry";

const questions: Partial<Record<EntryKind, string>> = {
  Achievement: "What did you reach?", Reflection: "What did you notice?", Intention: "What would you like to do?", Commitment: "What are you committing to?",
};
const usualStatus = ({ kind, date, extra }: Pick<Draft, "kind" | "date" | "extra">) => {
  const { status, progress } = startingStatus(kind, date, extra.unsorted);
  return { status, progress: String(progress) };
};
function blankDraft(area: string | undefined, kind: EntryKind, about?: string, thread?: string, skill?: string): Draft {
  const date = todayKey();
  return { ...noDetails, extra: { ...(thread ? { threads: [thread] } : {}), ...(skill ? { skills: [skill] } : {}) }, related: about ? [about] : [], link: "", title: "", note: "", area: area === "Work" ? "Work" : "Personal", kind, ...usualStatus({ kind, date, extra: {} }), date, startDate: "", targetDate: "", completedDate: "" };
}

type Props = { area?: string; kind?: string; month?: string; about?: string; /** The life thread it is written for. */ thread?: string; /** The skill it is an example of, as handed over by the growth map. */ skill?: string; onAnother: () => void };
/** Writing comes first. Everything else about the entry can wait, here or after it is saved. */
export function CaptureScreen({ area, kind: asked, month, about, thread, skill, onAnother }: Props) {
  const db = useDatabase();
  const goBack = useBack();
  const router = useRouter();
  const { email } = useSync();
  const { entries, threads } = useArchive();
  const kind = entryKinds.find(value => value === asked) ?? "Activity";
  const [initial] = useState(() => blankDraft(area, kind, about, thread, handedSkill(skill)));
  const [draft, setDraft] = useState(initial);
  const key = `draft:${asked ?? ""}:${about ?? ""}:${month ?? ""}${thread ? `:${thread}` : ""}${skill ? `:skill ${handedSkill(skill) ?? ""}` : ""}`;
  const { files: added, ...keptFiles } = useKeptFiles(key);
  /** Recorded just now, so it is written down without asking. */
  const [fresh, setFresh] = useState<string[]>([]);
  const letGo = useRef(false);
  /** One entry for this form, also when saving has to be tried more than once. */
  const [ids] = useState(() => ({ entry: newId(), history: newId() }));
  const [recording, setRecording] = useState(false);
  const [details, setDetails] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [asking, setAsking] = useState(false);
  const [saved, setSaved] = useState<{ id: string; title: string; date: string } | null>(null);
  const change = (next: Partial<Draft>) => { setError(""); setDraft(now => ({ ...now, ...next })); };
  const dirty = !saved && (JSON.stringify(draft) !== JSON.stringify(initial) || added.length > 0 || recording);
  useUnsaved(dirty);
  // The device's own Back button, a reload or a closed app never asks first, so words are kept until they are saved or let go.
  const keptDraft = useKeptDraft(key, initial, draft, found => {
    setDraft(now => now === initial ? { ...now, ...found } : now);
    if (found.title) setDetails(true);
  });

  const add = (items: VoiceRecording[]) => { setError(""); setFresh(now => [...now, ...items.map(item => item.id)]); keptFiles.add(items); };
  const letAllGo = () => { letGo.current = true; keptDraft.forget(); void keptFiles.forget(); };
  /** Follows the type and the day, until a status is chosen. */
  function place(next: Partial<Pick<Draft, "kind" | "date" | "extra">>) {
    const usual = usualStatus(draft);
    const chosen = draft.status !== usual.status || draft.progress !== usual.progress;
    const moved = next.date ? { ...next, ...withDay(draft, next.date) } : next;
    change(chosen ? moved : { ...moved, ...usualStatus({ ...draft, ...next }) });
  }
  function named(fields: SavedFields): SavedFields {
    if (fields.title) return fields;
    const said = added.find(item => item.transcript.trim())?.transcript;
    if (!fields.note && said) return { ...fields, title: nameFromWords(said).title };
    return fields.note ? { ...fields, ...nameFromWords(fields.note) } : { ...fields, title: nameFromKept(added, fields.links[0] ? linkLabel(fields.links[0]) : "") };
  }
  async function save() {
    const typed = toFields(draft, draft.date);
    if (typeof typed === "string") { setError(typed); return; }
    const plain = named(typed);
    const fields = { ...plain, extra: withTranscript(plain, added.map(item => item.transcript)) };
    const problem = validateEntryDraft(fields);
    if (problem) { setDetails(true); setError(problem); return; }
    setSaving(true); setError("");
    const id = ids.entry;
    try {
      const taken = await savedElsewhere(db, added.map(item => item.id), id);
      const files = added.filter(item => item.keep || !item.transcript.trim()).map(({ transcript: _transcript, keep: _keep, ...item }) => taken.includes(item.id) ? { ...item, id: newId() } : item);
      await saveEntry(db, { ...fields, id, updatedAt: new Date().toISOString(), history: [], plannedMonths: month && /^\d{4}-\d{2}$/.test(month) ? [month] : [] }, [{ id: ids.history, date: todayKey(), text: fields.extra.unsorted ? "Added, not sorted yet" : `Added as “${kindNames[fields.kind]}” · ${statusNames[fields.status]}` }], { added: files, removedIds: [], draft: { words: key, files: key } });
      letAllGo();
      keepStorage();
      setSaved({ id, title: fields.title, date: fields.date });
    } catch {
      setError("This entry could not be saved. Your words are still on this screen.");
      setSaving(false);
    }
  }

  if (saved) return <Page writing key="kept" card backLabel="Back" onBack={goBack} bar={<View style={{ minHeight: 46 }} />} eyebrow="Kept" title={saved.title} tabTitle="Kept">
    <Text style={text.body}>{email ? "Saved privately" : "Saved privately on this device"}, {saved.date === todayKey() ? "today" : `for ${shortDate(saved.date)}`}.</Text>
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 6 }}>
      <Button title="Done" onPress={goBack} />
      <Button tone="plain" icon="add" title="Add another" onPress={onAnother} />
      <Button tone="plain" title="Open it to add details" onPress={() => router.replace({ pathname: "/entry/[id]", params: { id: saved.id } })} />
    </View>
  </Page>;

  const question = questions[kind] ?? "What would you like to remember?";
  const something = !!(draft.note.trim() || draft.title.trim() || draft.link.trim() || draft.links.length || added.length);
  const subject = entries.find(entry => entry.id === about);
  const inThread = threads.find(item => item.id === thread);
  const leave = () => { if (dirty && !asking) setAsking(true); else goBack(); };
  return <Page writing article key="write" ownFocus backLabel="Cancel" onBack={leave} title={question} tabTitle="Capture a moment" bar={<>
    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Cancel" onPress={leave} style={{ minHeight: 44, justifyContent: "center", paddingRight: 16 }}><Text style={text.link}>Cancel</Text></Pressable>
      <Button title={saving ? "Saving…" : "Save"} disabled={!something || saving || recording} onPress={() => void save()} />
    </View>
    {!!error && <Text accessibilityRole="alert" style={text.error}>{error}</Text>}
    {asking && <Confirm question="Leave without saving?" detail="Anything you wrote, recorded or added here will be lost." action="Discard" cancel="Keep writing" onConfirm={() => { letAllGo(); goBack(); }} onCancel={() => setAsking(false)} />}
  </>}>
    {!!subject && <Text style={text.body}>About “{subject.title}”</Text>}
    {!!handedSkill(skill) && <Text style={text.body}>A time you used {handedSkill(skill)}</Text>}
    {!!inThread && <Text style={text.body}>For “{inThread.title}”</Text>}
    {(keptDraft.restored || keptFiles.restored) && <View style={[base.card, { padding: 14, gap: 10, alignItems: "flex-start" }]}><Text accessibilityRole="alert" style={text.body}>{keptFiles.restored ? "This is what you recorded or added earlier and did not save." : "These are words you started earlier and did not save."}</Text><Button tone="plain" title="Start fresh" onPress={() => { keptDraft.forget(); void keptFiles.forget(); setDraft(initial); }} /></View>}
    <EntryEditor id="new" draft={draft} entries={entries} threads={threads} onChange={change} onPlace={place} kept={added} onAdd={add} onRemove={keptFiles.remove} recording={recording} onRecording={setRecording} keptAs={key} letGo={letGo}
      spoken={<>
        {added.filter(item => !item.name).map(item => <SpokenWords key={item.id} note={item} transcript={item.transcript} onTranscript={transcript => keptFiles.change(item.id, { transcript })} auto={fresh.includes(item.id)} entries={entries} draft={draft} untouched={initial}
          onDraft={next => { change(next); if (next.title || next.project || next.client || next.extra.skills?.length) setDetails(true); }} keep={item.keep} onKeep={keep => keptFiles.change(item.id, { keep })} />)}
        {!!keptFiles.problem && <Text accessibilityRole="alert" style={text.error}>{keptFiles.problem}</Text>}
      </>}
      question={question} autoFocus suggestedTitle={nameFromWords(draft.note).title} maxTitle={maxTitle} details={details} onDetails={setDetails} />
  </Page>;
}
