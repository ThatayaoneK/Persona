import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Text, TextInput, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useDatabase } from "@/features/archive/DatabaseProvider";
import { Attachments } from "@/components/Attachments";
import { LinkedEntries } from "@/components/LinkedEntries";
import { Links } from "@/components/Links";
import { VoiceNotes } from "@/components/VoiceNotes";
import { Button, Choices, Confirm, DateField, Page, Section } from "@/components/ui";
import { describeChanges, type EntryFields } from "@/features/archive/changes";
import { namesUsed } from "@/features/archive/filters";
import { maxLinks, toLink } from "@/features/archive/links";
import { validateEntryDraft } from "@/features/archive/validation";
import { useSync } from "@/features/sync/SyncProvider";
import { useKeptDraft } from "@/hooks/useKeptDraft";
import { useArchive } from "@/hooks/useArchive";
import { useBack } from "@/hooks/useBack";
import { shortDate, todayKey } from "@/lib/dates";
import { keepStorage } from "@/lib/storage";
import { useUnsaved } from "@/lib/unsaved";
import { newId } from "@/lib/ids";
import { base, palette, text } from "@/lib/theme";
import { ChangedElsewhereError, deleteEntry, getEntry, listVoiceNotes, saveEntry } from "@/services/database";
import { getEntrySync, type EntrySync } from "@/services/sync";
import { entryKinds, entryStatuses, noDetails, type ArchiveEntry, type EntryKind, type EntryStatus, type VoiceNote, type VoiceRecording } from "@/types/entry";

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
type Draft = Omit<EntryFields, "progress"> & { progress: string; /** A web address being typed. */ link: string };
const toDraft = ({ id: _id, history: _history, updatedAt: _updatedAt, plannedMonths: _months, ...entry }: ArchiveEntry): Draft => ({ ...entry, progress: String(entry.progress), link: "" });
function blankDraft(area?: string, kindParam?: string, about?: string): Draft {
  const kind = entryKinds.find(value => value === kindParam) ?? "Activity";
  return { ...noDetails, related: about ? [about] : [], link: "", title: "", note: "", area: area === "Work" ? "Work" : "Personal", kind, status: startsCompleted(kind) ? "Completed" : "Planned", progress: startsCompleted(kind) ? "100" : "0", date: todayKey(), startDate: "", targetDate: "", completedDate: "" };
}
/** Things that happen over time can have a start and a target. Moments cannot. */
const hasSchedule = (kind: EntryKind) => kind === "Intention" || kind === "Commitment" || kind === "Activity" || kind === "Learning";

export default function EntryRoute() {
  const params = useLocalSearchParams<{ id: string; area?: string; kind?: string; month?: string; about?: string }>();
  // A different entry gets a fresh form, so nothing typed for one can be saved to another.
  return <EntryForm key={params.id} {...params} />;
}

function EntryForm({ id, area, kind, month, about }: { id: string; area?: string; kind?: string; month?: string; about?: string }) {
  const db = useDatabase();
  const goBack = useBack();
  const router = useRouter();
  const { email, revision } = useSync();
  const { entries } = useArchive();
  const isNew = id === "new";
  const [entry, setEntry] = useState<ArchiveEntry | null>(null);
  const [synced, setSynced] = useState<EntrySync | null>(null);
  const [initial, setInitial] = useState<Draft>(() => blankDraft(area, kind, about));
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
  // The device's own Back button, a reload or a closed app never asks first, so words for a new entry are kept until they are saved or let go.
  const keptDraft = useKeptDraft(isNew ? `draft:${kind ?? ""}:${about ?? ""}:${month ?? ""}` : "", initial, draft, found => setDraft(now => now === initial ? { ...now, ...found } : now));
  const untouched = useRef(true);
  untouched.current = !dirty && !saving;
  const shown = useRef(revision);

  useEffect(() => {
    // Loads when asked to, and again when the archive changed elsewhere, unless something was typed here.
    if (isNew || load === "missing" || load === "failed" || (load === "ready" && (shown.current === revision || !untouched.current))) return;
    shown.current = revision;
    let active = true;
    Promise.all([getEntry(db, id), listVoiceNotes(db, id), getEntrySync(db, id)]).then(([found, notes, state]) => {
      if (!active || (load === "ready" && !untouched.current)) return;
      if (!found) { setLoad("missing"); return; }
      const loaded = toDraft(found);
      setEntry(found); setSynced(state); setSavedNotes(notes); setInitial(loaded); setDraft(loaded); setLoad("ready");
    }).catch(() => { if (active) setLoad("failed"); });
    return () => { active = false; };
  }, [db, id, isNew, load, revision]);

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
    const { link: typed, ...rest } = draft;
    const link = toLink(typed);
    if (typed.trim() && !link) { setError("The link you typed is not a full web address. Correct it or clear it, then save."); return; }
    const links = link && !draft.links.includes(link) && draft.links.length < maxLinks ? [...draft.links, link] : draft.links;
    const fields: EntryFields = { ...rest, links, project: draft.project.trim(), client: draft.client.trim(), title: draft.title.trim(), note: draft.note.trim(), progress: draft.progress ? Number(draft.progress) : 0, completedDate: draft.status === "Completed" ? draft.completedDate || (isNew ? draft.date : todayKey()) : "" };
    const problem = validateEntryDraft(fields);
    if (problem) { setError(problem); return; }
    const removed = savedNotes.filter(note => removedIds.includes(note.id));
    const count = (action: string, notes: VoiceNote[], one: string, many: string) => notes.length && `${action} ${notes.length} ${notes.length === 1 ? one : many}`;
    const [isFile, isVoice] = [(note: VoiceNote) => !!note.name, (note: VoiceNote) => !note.name];
    const voiceChange = [count("Added", newNotes.filter(isVoice), "voice note", "voice notes"), count("Removed", removed.filter(isVoice), "voice note", "voice notes"), count("Added", newNotes.filter(isFile), "file", "files"), count("Removed", removed.filter(isFile), "file", "files")].filter(Boolean).join(" · ");
    const change = entry ? [describeChanges(entry, fields), voiceChange].filter(Boolean).join(" · ") : `Added as ${fields.kind.toLowerCase()} · ${fields.status}`;
    const updates = change ? [{ id: newId(), date: todayKey(), text: change }] : [];
    if (entry && !change) { goBack(); return; }
    setSaving(true); setError("");
    try {
      await saveEntry(db, { ...fields, id: entry?.id ?? newId(), updatedAt: new Date().toISOString(), history: [], plannedMonths: isNew && month && /^\d{4}-\d{2}$/.test(month) ? [month] : [] }, updates, { added: newNotes, removedIds }, synced?.changeId);
      keptDraft.forget();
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
  if (load !== "ready") return <Page backLabel="Back" onBack={goBack} title={load === "missing" ? "Entry not found" : load === "failed" ? "Entry not loaded" : "Opening entry"}>
    {load === "loading" ? <ActivityIndicator color={palette.green} /> : <Text accessibilityRole="alert" style={text.body}>{load === "missing" ? "This entry is not on this device. It may have been deleted." : "This entry could not be loaded. It is still on this device."}</Text>}
    {load === "failed" && <Button title="Try again" onPress={() => setLoad("loading")} />}
  </Page>;

  return <Page backLabel="Back" onBack={leave} title={isNew ? "Capture a moment" : entry?.title ?? ""} tabTitle={isNew ? "Capture a moment" : "Entry"}>
    {asking === "discard" && <Confirm question="Leave without saving?" detail="Anything you typed or recorded here since you last saved will be lost." action="Discard changes" cancel="Keep editing" onConfirm={() => { keptDraft.forget(); goBack(); }} onCancel={() => setAsking(null)} />}
    {synced?.state === "conflict" && <View accessibilityRole="alert" style={[base.card, { padding: 16, gap: 10 }]}><Text style={text.body}>This entry was also changed on another device. You can choose which version to keep.</Text><Button tone="plain" title="Choose versions" onPress={() => router.push("/sync-review")} /></View>}
    {keptDraft.restored && <View style={[base.card, { padding: 14, gap: 10, alignItems: "flex-start" }]}><Text accessibilityRole="alert" style={text.body}>These are words you started earlier and did not save.</Text><Button tone="plain" title="Start fresh" onPress={() => { keptDraft.forget(); setDraft(initial); }} /></View>}
    <Text style={text.label}>Title</Text>
    <TextInput accessibilityLabel="Title" value={draft.title} onChangeText={title => change({ title })} maxLength={100} placeholder="Give this moment a name" placeholderTextColor={palette.muted} style={base.field} />
    <Text style={text.label}>Notes</Text>
    <TextInput accessibilityLabel="Notes" value={draft.note} onChangeText={note => change({ note })} multiline textAlignVertical="top" placeholder="What would you like to remember?" placeholderTextColor={palette.muted} style={[base.field, { minHeight: 120, paddingTop: 12 }]} />
    <VoiceNotes notes={kept.filter(note => !note.name)} onAdd={addRecording} onRecording={setRecording} onRemove={removeNote} />
    <Attachments files={kept.filter(note => note.name)} onAdd={files => { setError(""); setNewNotes(now => [...now, ...files]); }} onRemove={removeNote} />
    <Links links={draft.links} typed={draft.link} onChange={change} />
    <DateField label="Date" value={draft.date} onChange={date => change({ date })} />
    {(hasSchedule(draft.kind) || !!draft.startDate || !!draft.targetDate) && <>
      <DateField optional label="Start date" value={draft.startDate} onChange={startDate => change({ startDate })} />
      <DateField optional label="Target date" value={draft.targetDate} onChange={targetDate => change({ targetDate })} />
    </>}
    <Text style={text.label}>Workspace</Text>
    <Choices label="Workspace" values={["Personal", "Work"]} selected={draft.area} onSelect={value => change({ area: value })} />
    {(draft.area === "Work" || !!draft.project || !!draft.client) && <>
      <NameField label="Project" value={draft.project} used={namesUsed(entries, "project")} onChange={project => change({ project })} />
      <NameField label="Client" value={draft.client} used={namesUsed(entries, "client")} onChange={client => change({ client })} />
    </>}
    <Text style={text.label}>Record type</Text>
    <Choices label="Record type" values={entryKinds} selected={draft.kind} onSelect={setKind} />
    <Text style={text.small}>{kindHints[draft.kind]}</Text>
    <Text style={text.label}>Status</Text>
    <Choices label="Status" values={entryStatuses} selected={draft.status} onSelect={setStatus} />
    <Text style={text.label}>Progress percentage</Text>
    <TextInput accessibilityLabel="Progress percentage" value={draft.progress} onChangeText={setProgress} keyboardType="number-pad" inputMode="numeric" style={base.field} />
    <LinkedEntries id={id} entries={entries} related={draft.related} onChange={related => change({ related })} />
    {entry && entry.kind !== "Reflection" && <Button tone="plain" icon="create-outline" title="Write a reflection about this" onPress={() => router.push({ pathname: "/entry/[id]", params: { id: "new", kind: "Reflection", area: entry.area, about: entry.id } })} />}
    {!!error && <Text accessibilityRole="alert" style={text.error}>{error}</Text>}
    <Button title={saving ? "Saving…" : recording ? "Stop recording to save" : isNew ? "Save private entry" : "Save changes"} disabled={saving || recording} onPress={() => void save()} />
    {entry && <>
      <Section title="Activity history"><View style={base.card}>{entry.history.map((item, i) => <Text key={item.id} style={[text.body, { padding: 12, borderTopWidth: i ? 1 : 0, borderTopColor: palette.line }]}><Text style={text.label}>{shortDate(item.date)}</Text> · {item.text}</Text>)}</View></Section>
      {asking === "delete"
        ? <Confirm question="Delete this entry?" detail={email ? "This also removes its history, voice notes and files, here and on your other devices. It can’t be undone." : "This also removes its history, voice notes and files from this device. It can’t be undone."} action="Delete entry" cancel="Keep it" onConfirm={() => void remove()} onCancel={() => setAsking(null)} />
        : <Button tone="plain" icon="trash-outline" title="Delete entry" onPress={() => setAsking("delete")} />}
    </>}
  </Page>;
}

/** A free name, with the ones used before to pick from, so one project is not written two ways. */
function NameField({ label, value, used, onChange }: { label: string; value: string; used: string[]; onChange: (value: string) => void }) {
  const typed = value.trim().toLowerCase();
  const matches = used.filter(name => name !== value && name.toLowerCase().includes(typed)).slice(0, 5);
  return <View style={{ gap: 8 }}>
    <Text style={text.label}>{label}</Text>
    <TextInput accessibilityLabel={label} value={value} onChangeText={onChange} maxLength={100} placeholder="Optional" placeholderTextColor={palette.muted} style={base.field} />
    {matches.length > 0 && <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{matches.map(name => <Button key={name} tone="plain" title={name} onPress={() => onChange(name)} />)}</View>}
  </View>;
}
