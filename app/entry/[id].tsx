import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Text, TextInput, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useDatabase } from "@/features/archive/DatabaseProvider";
import { ScheduleFields, StatusFields, WorkFields } from "@/components/EntryFields";
import { Attachments } from "@/components/Attachments";
import { LinkedEntries } from "@/components/LinkedEntries";
import { Links } from "@/components/Links";
import { VoiceNotes } from "@/components/VoiceNotes";
import { Button, Choices, Confirm, DateField, Page, Section } from "@/components/ui";
import { describeChanges } from "@/features/archive/changes";
import { hasSchedule, kindHints, toDraft, toFields, type Draft } from "@/features/archive/draft";
import { validateEntryDraft } from "@/features/archive/validation";
import { CaptureScreen } from "@/features/capture/CaptureScreen";
import { useSync } from "@/features/sync/SyncProvider";
import { useArchive } from "@/hooks/useArchive";
import { useBack } from "@/hooks/useBack";
import { shortDate, todayKey } from "@/lib/dates";
import { keepStorage } from "@/lib/storage";
import { useUnsaved } from "@/lib/unsaved";
import { newId } from "@/lib/ids";
import { base, palette, text } from "@/lib/theme";
import { ChangedElsewhereError, deleteEntry, getEntry, listVoiceNotes, saveEntry } from "@/services/database";
import { getEntrySync, type EntrySync } from "@/services/sync";
import { entryKinds, type ArchiveEntry, type VoiceNote, type VoiceRecording } from "@/types/entry";

export default function EntryRoute() {
  const params = useLocalSearchParams<{ id: string; area?: string; kind?: string; month?: string; about?: string }>();
  const [captures, setCaptures] = useState(0);
  // A different entry gets a fresh form, so nothing typed for one can be saved to another.
  return params.id === "new"
    ? <CaptureScreen key={`new ${captures}`} {...params} onAnother={() => setCaptures(captures + 1)} />
    : <EntryForm key={params.id} id={params.id} />;
}

function EntryForm({ id }: { id: string }) {
  const db = useDatabase();
  const goBack = useBack();
  const router = useRouter();
  const { email, revision } = useSync();
  const { entries } = useArchive();
  const [entry, setEntry] = useState<ArchiveEntry | null>(null);
  const [synced, setSynced] = useState<EntrySync | null>(null);
  const [initial, setInitial] = useState<Draft | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [savedNotes, setSavedNotes] = useState<VoiceNote[]>([]);
  const [newNotes, setNewNotes] = useState<VoiceRecording[]>([]);
  const [removedIds, setRemovedIds] = useState<string[]>([]);
  const [recording, setRecording] = useState(false);
  const [load, setLoad] = useState<"loading" | "ready" | "missing" | "failed">("loading");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [asking, setAsking] = useState<"delete" | "discard" | null>(null);
  const change = (next: Partial<Draft>) => { setError(""); setDraft(now => now && { ...now, ...next }); };
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial) || newNotes.length > 0 || removedIds.length > 0 || recording;
  useUnsaved(dirty);
  const untouched = useRef(true);
  untouched.current = !dirty && !saving;
  const shown = useRef(revision);

  useEffect(() => {
    // Loads when asked to, and again when the archive changed elsewhere, unless something was typed here.
    if (load === "missing" || load === "failed" || (load === "ready" && (shown.current === revision || !untouched.current))) return;
    shown.current = revision;
    let active = true;
    Promise.all([getEntry(db, id), listVoiceNotes(db, id), getEntrySync(db, id)]).then(([found, notes, state]) => {
      if (!active || (load === "ready" && !untouched.current)) return;
      if (!found) { setLoad("missing"); return; }
      const loaded = toDraft(found);
      setEntry(found); setSynced(state); setSavedNotes(notes); setInitial(loaded); setDraft(loaded); setLoad("ready");
    }).catch(() => { if (active) setLoad("failed"); });
    return () => { active = false; };
  }, [db, id, load, revision]);

  function addRecording(note: VoiceRecording) {
    setError("");
    setNewNotes(now => [...now, note]);
  }
  async function save() {
    if (!entry || !draft) return;
    const fields = toFields(draft, todayKey());
    if (typeof fields === "string") { setError(fields); return; }
    const problem = validateEntryDraft(fields);
    if (problem) { setError(problem); return; }
    const removed = savedNotes.filter(note => removedIds.includes(note.id));
    const count = (action: string, notes: VoiceNote[], one: string, many: string) => notes.length && `${action} ${notes.length} ${notes.length === 1 ? one : many}`;
    const [isFile, isVoice] = [(note: VoiceNote) => !!note.name, (note: VoiceNote) => !note.name];
    const voiceChange = [count("Added", newNotes.filter(isVoice), "voice note", "voice notes"), count("Removed", removed.filter(isVoice), "voice note", "voice notes"), count("Added", newNotes.filter(isFile), "file", "files"), count("Removed", removed.filter(isFile), "file", "files")].filter(Boolean).join(" · ");
    const change = [describeChanges(entry, fields), voiceChange].filter(Boolean).join(" · ");
    if (!change) { goBack(); return; }
    setSaving(true); setError("");
    try {
      await saveEntry(db, { ...fields, id: entry.id, updatedAt: new Date().toISOString(), history: [], plannedMonths: [] }, [{ id: newId(), date: todayKey(), text: change }], { added: newNotes, removedIds }, synced?.changeId);
      keepStorage();
      goBack();
    } catch (problem) {
      const elsewhere = problem instanceof ChangedElsewhereError;
      if (elsewhere) setSynced(now => now && { ...now, changeId: problem.now });
      setError(elsewhere ? "This entry was changed in another tab. Your changes are still on this screen. Save again to replace the other version." : "This entry could not be saved. Your changes are still on this screen.");
      setSaving(false);
    }
  }
  async function remove() {
    try { await deleteEntry(db, id); goBack(); }
    catch { setAsking(null); setError("This entry could not be deleted. It is still in your archive."); }
  }

  const kept = [...savedNotes.filter(note => !removedIds.includes(note.id)), ...newNotes];
  const removeNote = (noteId: string) => { if (newNotes.some(note => note.id === noteId)) setNewNotes(now => now.filter(note => note.id !== noteId)); else setRemovedIds(now => [...now, noteId]); };
  const leave = () => { if (dirty && asking !== "discard") setAsking("discard"); else goBack(); };
  if (load !== "ready" || !entry || !draft) return <Page backLabel="Back" onBack={goBack} title={load === "missing" ? "Entry not found" : load === "failed" ? "Entry not loaded" : "Opening entry"}>
    {load === "loading" ? <ActivityIndicator color={palette.green} /> : <Text accessibilityRole="alert" style={text.body}>{load === "missing" ? "This entry is not on this device. It may have been deleted." : "This entry could not be loaded. It is still on this device."}</Text>}
    {load === "failed" && <Button title="Try again" onPress={() => setLoad("loading")} />}
  </Page>;

  return <Page backLabel="Back" onBack={leave} title={entry.title} tabTitle="Entry">
    {asking === "discard" && <Confirm question="Leave without saving?" detail="Anything you typed or recorded here since you last saved will be lost." action="Discard changes" cancel="Keep editing" onConfirm={goBack} onCancel={() => setAsking(null)} />}
    {synced?.state === "conflict" && <View accessibilityRole="alert" style={[base.card, { padding: 16, gap: 10 }]}><Text style={text.body}>This entry was also changed on another device. You can choose which version to keep.</Text><Button tone="plain" title="Choose versions" onPress={() => router.push("/sync-review")} /></View>}
    <Text style={text.label}>Title</Text>
    <TextInput accessibilityLabel="Title" value={draft.title} onChangeText={title => change({ title })} maxLength={100} placeholder="Give this moment a name" placeholderTextColor={palette.muted} style={base.field} />
    <Text style={text.label}>Notes</Text>
    <TextInput accessibilityLabel="Notes" value={draft.note} onChangeText={note => change({ note })} multiline textAlignVertical="top" placeholder="What would you like to remember?" placeholderTextColor={palette.muted} style={[base.field, { minHeight: 120, paddingTop: 12 }]} />
    <VoiceNotes notes={kept.filter(note => !note.name)} onAdd={addRecording} onRecording={setRecording} onRemove={removeNote} />
    <Attachments files={kept.filter(note => note.name)} onAdd={files => { setError(""); setNewNotes(now => [...now, ...files]); }} onRemove={removeNote} />
    <Links links={draft.links} typed={draft.link} onChange={change} />
    <DateField label="Date" value={draft.date} onChange={date => change({ date })} />
    {(hasSchedule(draft.kind) || !!draft.startDate || !!draft.targetDate) && <ScheduleFields draft={draft} onChange={change} />}
    <Text style={text.label}>Workspace</Text>
    <Choices label="Workspace" values={["Personal", "Work"]} selected={draft.area} onSelect={value => change({ area: value })} />
    {(draft.area === "Work" || !!draft.project || !!draft.client) && <WorkFields draft={draft} onChange={change} entries={entries} />}
    <Text style={text.label}>Record type</Text>
    <Choices label="Record type" values={entryKinds} selected={draft.kind} onSelect={kind => change({ kind })} />
    <Text style={text.small}>{kindHints[draft.kind]}</Text>
    <StatusFields draft={draft} onChange={change} />
    <LinkedEntries id={id} entries={entries} related={draft.related} onChange={related => change({ related })} />
    {entry.kind !== "Reflection" && <Button tone="plain" icon="create-outline" title="Write a reflection about this" onPress={() => router.push({ pathname: "/entry/[id]", params: { id: "new", kind: "Reflection", area: entry.area, about: entry.id } })} />}
    {!!error && <Text accessibilityRole="alert" style={text.error}>{error}</Text>}
    <Button title={saving ? "Saving…" : recording ? "Stop recording to save" : "Save changes"} disabled={saving || recording} onPress={() => void save()} />
    <Section title="Activity history"><View style={base.card}>{entry.history.map((item, i) => <Text key={item.id} style={[text.body, { padding: 12, borderTopWidth: i ? 1 : 0, borderTopColor: palette.line }]}><Text style={text.label}>{shortDate(item.date)}</Text> · {item.text}</Text>)}</View></Section>
    {asking === "delete"
      ? <Confirm question="Delete this entry?" detail={email ? "This also removes its history, voice notes and files, here and on your other devices. It can’t be undone." : "This also removes its history, voice notes and files from this device. It can’t be undone."} action="Delete entry" cancel="Keep it" onConfirm={() => void remove()} onCancel={() => setAsking(null)} />
      : <Button tone="plain" icon="trash-outline" title="Delete entry" onPress={() => setAsking("delete")} />}
  </Page>;
}
