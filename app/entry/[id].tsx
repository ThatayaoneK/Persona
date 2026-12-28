import { useEffect, useState } from "react";
import { ActivityIndicator, Text, TextInput, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { VoiceNotes } from "@/components/VoiceNotes";
import { Button, Choices, Confirm, DateField, Page, Section } from "@/components/ui";
import { describeChanges, type EntryFields } from "@/features/archive/changes";
import { validateEntryDraft } from "@/features/archive/validation";
import { useSync } from "@/features/sync/SyncProvider";
import { useBack } from "@/hooks/useBack";
import { shortDate, todayKey } from "@/lib/dates";
import { useUnsaved } from "@/lib/unsaved";
import { newId } from "@/lib/ids";
import { base, palette, text } from "@/lib/theme";
import { deleteEntry, getEntry, listVoiceNotes, saveEntry } from "@/services/database";
import { getEntrySync, type EntrySync } from "@/services/sync";
import { entryKinds, entryStatuses, type ArchiveEntry, type EntryKind, type EntryStatus, type VoiceNote, type VoiceRecording } from "@/types/entry";

const kindHints: Record<EntryKind, string> = {
  Interest: "Something you are curious about. An interest is not an unfinished task.",
  Intention: "A direction you would like to move in.",
  Commitment: "Something you have decided to follow through on.",
  Activity: "Something you did or are doing.",
  Achievement: "A milestone you reached, planned or not.",
  Reflection: "Something you noticed about yourself or your life.",
  Learning: "A skill, idea or lesson you are exploring.",
};
/** Moments that have already happened start as completed. */
const startsCompleted = (kind: EntryKind) => kind === "Achievement" || kind === "Reflection";
type Draft = Omit<EntryFields, "progress"> & { progress: string };
const toDraft = ({ id: _id, history: _history, updatedAt: _updatedAt, plannedMonths: _months, ...entry }: ArchiveEntry): Draft => ({ ...entry, progress: String(entry.progress) });
function blankDraft(area?: string, kindParam?: string): Draft {
  const kind = entryKinds.find(value => value === kindParam) ?? "Activity";
  return { title: "", note: "", area: area === "Work" ? "Work" : "Personal", kind, status: startsCompleted(kind) ? "Completed" : "Planned", progress: startsCompleted(kind) ? "100" : "0", date: todayKey(), startDate: "", targetDate: "", completedDate: "" };
}
/** Things that happen over time can have a start and a target. Moments cannot. */
const hasSchedule = (kind: EntryKind) => kind === "Intention" || kind === "Commitment" || kind === "Activity" || kind === "Learning";

export default function EntryRoute() {
  const params = useLocalSearchParams<{ id: string; area?: string; kind?: string; month?: string }>();
  // A different entry gets a fresh form, so nothing typed for one can be saved to another.
  return <EntryForm key={params.id} {...params} />;
}

function EntryForm({ id, area, kind, month }: { id: string; area?: string; kind?: string; month?: string }) {
  const db = useSQLiteContext();
  const goBack = useBack();
  const router = useRouter();
  const { email } = useSync();
  const isNew = id === "new";
  const [entry, setEntry] = useState<ArchiveEntry | null>(null);
  const [synced, setSynced] = useState<EntrySync | null>(null);
  const [initial, setInitial] = useState<Draft>(() => blankDraft(area, kind));
  const [draft, setDraft] = useState(initial);
  const [savedNotes, setSavedNotes] = useState<VoiceNote[]>([]);
  const [newNotes, setNewNotes] = useState<VoiceRecording[]>([]);
  const [removedIds, setRemovedIds] = useState<string[]>([]);
  const [recording, setRecording] = useState(false);
  const [load, setLoad] = useState<"loading" | "ready" | "missing" | "failed">(isNew ? "ready" : "loading");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [asking, setAsking] = useState<"delete" | "discard" | null>(null);
  const change = (next: Partial<Draft>) => { setError(""); setDraft(now => ({ ...now, ...next })); };
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial) || newNotes.length > 0 || removedIds.length > 0 || recording;
  useUnsaved(dirty);

  useEffect(() => {
    if (isNew || load !== "loading") return;
    let active = true;
    Promise.all([getEntry(db, id), listVoiceNotes(db, id), getEntrySync(db, id)]).then(([found, notes, state]) => {
      if (!active) return;
      if (!found) { setLoad("missing"); return; }
      const loaded = toDraft(found);
      setEntry(found); setSynced(state); setSavedNotes(notes); setInitial(loaded); setDraft(loaded); setLoad("ready");
    }).catch(() => { if (active) setLoad("failed"); });
    return () => { active = false; };
  }, [db, id, isNew, load]);

  function setStatus(status: EntryStatus) {
    change({ status, progress: status === "Completed" ? "100" : draft.progress === "100" ? "0" : draft.progress });
  }
  function setKind(next: EntryKind) {
    // Only follow the type while the status is still the one it started with.
    const untouched = isNew && draft.status === (startsCompleted(draft.kind) ? "Completed" : "Planned");
    change(untouched ? { kind: next, status: startsCompleted(next) ? "Completed" : "Planned", progress: startsCompleted(next) ? "100" : "0" } : { kind: next });
  }
  function setProgress(value: string) {
    const digits = value.replace(/\D/g, "").slice(0, 3);
    const percent = Number(digits);
    const status = percent === 100 ? "Completed" : draft.status === "Completed" || (draft.status === "Planned" && percent > 0) ? "In progress" : draft.status;
    change({ progress: digits, status });
  }
  function addRecording(note: VoiceRecording) {
    setError("");
    setNewNotes(now => [...now, note]);
    // A recording is enough to keep a moment. The name can be changed.
    setDraft(now => now.title.trim() ? now : { ...now, title: `Voice note, ${new Date(note.recordedAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}` });
  }
  async function save() {
    const fields: EntryFields = { ...draft, title: draft.title.trim(), note: draft.note.trim(), progress: draft.progress ? Number(draft.progress) : 0, completedDate: draft.status === "Completed" ? draft.completedDate || (isNew ? draft.date : todayKey()) : "" };
    const problem = validateEntryDraft(fields);
    if (problem) { setError(problem); return; }
    const voiceChange = [newNotes.length && `Added ${newNotes.length} voice ${newNotes.length === 1 ? "note" : "notes"}`, removedIds.length && `Removed ${removedIds.length} voice ${removedIds.length === 1 ? "note" : "notes"}`].filter(Boolean).join(" · ");
    const change = entry ? [describeChanges(entry, fields), voiceChange].filter(Boolean).join(" · ") : `Added as ${fields.kind.toLowerCase()} · ${fields.status}`;
    const updates = change ? [{ id: newId(), date: todayKey(), text: change }] : [];
    if (entry && !change) { goBack(); return; }
    setSaving(true); setError("");
    try {
      await saveEntry(db, { ...fields, id: entry?.id ?? newId(), updatedAt: new Date().toISOString(), history: [], plannedMonths: isNew && month && /^\d{4}-\d{2}$/.test(month) ? [month] : [] }, updates, { added: newNotes, removedIds }, synced?.changeId);
      goBack();
    } catch {
      setError("This entry could not be saved. Your changes are still on this screen.");
      setSaving(false);
    }
  }
  async function remove() {
    try { await deleteEntry(db, id); goBack(); }
    catch { setAsking(null); setError("This entry could not be deleted. It is still in your archive."); }
  }

  const leave = () => { if (dirty && asking !== "discard") setAsking("discard"); else goBack(); };
  if (load !== "ready") return <Page backLabel="Back" onBack={goBack} title={load === "missing" ? "Entry not found" : load === "failed" ? "Entry not loaded" : "Opening entry"}>
    {load === "loading" ? <ActivityIndicator color={palette.green} /> : <Text accessibilityRole="alert" style={text.body}>{load === "missing" ? "This entry is not on this device. It may have been deleted." : "This entry could not be loaded. It is still on this device."}</Text>}
    {load === "failed" && <Button title="Try again" onPress={() => setLoad("loading")} />}
  </Page>;

  return <Page backLabel="Back" onBack={leave} title={isNew ? "Capture a moment" : entry?.title ?? ""} tabTitle={isNew ? "Capture a moment" : "Entry"}>
    {asking === "discard" && <Confirm question="Leave without saving?" detail="Anything you typed or recorded here since you last saved will be lost." action="Discard changes" cancel="Keep editing" onConfirm={goBack} onCancel={() => setAsking(null)} />}
    {synced?.state === "conflict" && <View accessibilityRole="alert" style={[base.card, { padding: 16, gap: 10 }]}><Text style={text.body}>This entry was also changed on another device. You can choose which version to keep.</Text><Button tone="plain" title="Choose versions" onPress={() => router.push("/sync-review")} /></View>}
    <Text style={text.label}>Title</Text>
    <TextInput accessibilityLabel="Title" value={draft.title} onChangeText={title => change({ title })} maxLength={100} placeholder="Give this moment a name" placeholderTextColor={palette.muted} style={base.field} />
    <Text style={text.label}>Notes</Text>
    <TextInput accessibilityLabel="Notes" value={draft.note} onChangeText={note => change({ note })} multiline textAlignVertical="top" placeholder="What would you like to remember?" placeholderTextColor={palette.muted} style={[base.field, { minHeight: 120, paddingTop: 12 }]} />
    <VoiceNotes notes={[...savedNotes.filter(note => !removedIds.includes(note.id)), ...newNotes]} onAdd={addRecording} onRecording={setRecording}
      onRemove={noteId => { if (newNotes.some(note => note.id === noteId)) setNewNotes(now => now.filter(note => note.id !== noteId)); else setRemovedIds(now => [...now, noteId]); }} />
    <DateField label="Date" value={draft.date} onChange={date => change({ date })} />
    {(hasSchedule(draft.kind) || !!draft.startDate || !!draft.targetDate) && <>
      <DateField optional label="Start date" value={draft.startDate} onChange={startDate => change({ startDate })} />
      <DateField optional label="Target date" value={draft.targetDate} onChange={targetDate => change({ targetDate })} />
    </>}
    <Text style={text.label}>Workspace</Text>
    <Choices label="Workspace" values={["Personal", "Work"]} selected={draft.area} onSelect={value => change({ area: value })} />
    <Text style={text.label}>Record type</Text>
    <Choices label="Record type" values={entryKinds} selected={draft.kind} onSelect={setKind} />
    <Text style={text.small}>{kindHints[draft.kind]}</Text>
    <Text style={text.label}>Status</Text>
    <Choices label="Status" values={entryStatuses} selected={draft.status} onSelect={setStatus} />
    <Text style={text.label}>Progress percentage</Text>
    <TextInput accessibilityLabel="Progress percentage" value={draft.progress} onChangeText={setProgress} keyboardType="number-pad" inputMode="numeric" style={base.field} />
    {!!error && <Text accessibilityRole="alert" style={text.error}>{error}</Text>}
    <Button title={saving ? "Saving…" : recording ? "Stop recording to save" : isNew ? "Save private entry" : "Save changes"} disabled={saving || recording} onPress={() => void save()} />
    {entry && <>
      <Section title="Activity history"><View style={base.card}>{entry.history.map((item, i) => <Text key={item.id} style={[text.body, { padding: 12, borderTopWidth: i ? 1 : 0, borderTopColor: palette.line }]}><Text style={text.label}>{shortDate(item.date)}</Text> · {item.text}</Text>)}</View></Section>
      {asking === "delete"
        ? <Confirm question="Delete this entry?" detail={email ? "This also removes its history and voice notes, here and on your other devices. It can’t be undone." : "This also removes its history and voice notes from this device. It can’t be undone."} action="Delete entry" cancel="Keep it" onConfirm={() => void remove()} onCancel={() => setAsking(null)} />
        : <Button tone="plain" icon="trash-outline" title="Delete entry" onPress={() => setAsking("delete")} />}
    </>}
  </Page>;
}
