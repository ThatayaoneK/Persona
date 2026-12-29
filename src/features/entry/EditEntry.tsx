import { useEffect, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { EntryEditor } from "@/components/EntryEditor";
import { Button, Confirm, Page } from "@/components/ui";
import { describeChanges } from "@/features/archive/changes";
import { useDatabase } from "@/features/archive/DatabaseProvider";
import { toDraft, toFields, withDay, type Draft } from "@/features/archive/draft";
import { SpokenWords } from "@/features/voice/SpokenWords";
import { withTranscript } from "@/features/voice/transcripts";
import { validateEntryDraft } from "@/features/archive/validation";
import { maxTitle } from "@/features/capture/naming";
import { useKeptFiles } from "@/hooks/useKeptFiles";
import { useKeptDraft } from "@/hooks/useKeptDraft";
import { todayKey } from "@/lib/dates";
import { newId } from "@/lib/ids";
import { keepStorage } from "@/lib/storage";
import { base, text } from "@/lib/theme";
import { useUnsaved } from "@/lib/unsaved";
import { savedElsewhere } from "@/services/captures";
import { ChangedElsewhereError, saveEntry } from "@/services/database";
import type { ArchiveEntry, VoiceNote, VoiceRecording } from "@/types/entry";

/** Words belong to the version they were typed over, so they never come back on top of a newer one. */
export const draftKey = (entry: ArchiveEntry) => `draft:${entry.id}:${entry.updatedAt}`;
/** Recordings and files belong to the entry, whichever version it has. */
export const filesKey = (entry: Pick<ArchiveEntry, "id">) => `draft:${entry.id}`;

type Props = { entry: ArchiveEntry; notes: VoiceNote[]; changeId?: string; entries: ArchiveEntry[]; threads: ArchiveEntry[]; onTyped: (typed: boolean) => void; onClose: (changed: boolean) => void };
export function EditEntry({ entry, notes, changeId, entries, threads, onTyped, onClose }: Props) {
  const db = useDatabase();
  const [initial] = useState(() => toDraft(entry));
  const [draft, setDraft] = useState(initial);
  const { files: added, ...keptFiles } = useKeptFiles(filesKey(entry));
  const [fresh, setFresh] = useState<string[]>([]);
  /** What was heard in recordings that were saved earlier. */
  const [heard, setHeard] = useState<Record<string, string>>({});
  const letGo = useRef(false);
  const [historyId] = useState(newId);
  const [removedIds, setRemovedIds] = useState<string[]>([]);
  const [recording, setRecording] = useState(false);
  const [version, setVersion] = useState(changeId);
  const [details, setDetails] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [asking, setAsking] = useState(false);
  const change = (next: Partial<Draft>) => { setError(""); setDraft(now => ({ ...now, ...next })); };
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial) || added.length > 0 || removedIds.length > 0 || recording;
  useUnsaved(dirty);
  useEffect(() => { onTyped(dirty || saving); });
  const keptDraft = useKeptDraft(draftKey(entry), initial, draft, found => setDraft(now => now === initial ? { ...now, ...found } : now));

  async function save() {
    // An older record without a day of finishing was not finished today.
    const typed = toFields(draft, entry.status === "Completed" ? draft.date : todayKey());
    if (typeof typed === "string") { setError(typed); return; }
    const fields = { ...typed, extra: withTranscript(typed, [...added.map(item => item.transcript), ...Object.values(heard)]) };
    const problem = validateEntryDraft(fields);
    if (problem) { if (fields.title) setDetails(true); setError(problem); return; }
    const removed = notes.filter(note => removedIds.includes(note.id));
    const count = (action: string, items: VoiceNote[], one: string, many: string) => items.length && `${action} ${items.length} ${items.length === 1 ? one : many}`;
    const [isFile, isVoice] = [(note: VoiceNote) => !!note.name, (note: VoiceNote) => !note.name];
    const keptChange = [count("Added", added.filter(isVoice), "voice note", "voice notes"), count("Removed", removed.filter(isVoice), "voice note", "voice notes"), count("Added", added.filter(isFile), "file", "files"), count("Removed", removed.filter(isFile), "file", "files")];
    const changes = [describeChanges(entry, fields), ...keptChange].filter(Boolean).join(" · ");
    if (!changes) { letAllGo(); onClose(false); return; }
    setSaving(true); setError("");
    try {
      const taken = await savedElsewhere(db, added.map(item => item.id), entry.id);
      const files = added.filter(item => item.keep || !item.transcript.trim()).map(({ transcript: _transcript, keep: _keep, ...item }) => taken.includes(item.id) ? { ...item, id: newId() } : item);
      await saveEntry(db, { ...fields, id: entry.id, updatedAt: new Date().toISOString(), history: [], plannedMonths: [] }, [{ id: historyId, date: todayKey(), text: changes }], { added: files, removedIds, draft: { words: draftKey(entry), files: filesKey(entry) } }, version);
      letAllGo();
      keepStorage();
      onClose(true);
    } catch (problem) {
      const elsewhere = problem instanceof ChangedElsewhereError;
      if (elsewhere) setVersion(problem.now);
      setError(elsewhere ? "This entry was changed in another tab. Your changes are still on this screen. Save again to replace the other version." : "This entry could not be saved. Your changes are still on this screen.");
      setSaving(false);
    }
  }
  const letAllGo = () => { letGo.current = true; keptDraft.forget(); void keptFiles.forget(); };
  const remove = (id: string) => { if (added.some(note => note.id === id)) keptFiles.remove(id); else setRemovedIds(now => [...now, id]); };
  const cancel = () => { if (dirty && !asking) setAsking(true); else if (!dirty) onClose(false); };
  return <Page writing article key="edit" backLabel="Cancel" onBack={cancel} title="Edit entry" bar={<>
    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Cancel" onPress={cancel} style={{ minHeight: 44, justifyContent: "center", paddingRight: 16 }}><Text style={text.link}>Cancel</Text></Pressable>
      <Button title={saving ? "Saving…" : "Save changes"} disabled={saving || recording} onPress={() => void save()} />
    </View>
    {!!error && <Text accessibilityRole="alert" style={text.error}>{error}</Text>}
    {asking && <Confirm question="Discard your changes?" detail="The entry stays as it was before you started editing." action="Discard changes" cancel="Keep editing" onConfirm={() => { letAllGo(); onClose(false); }} onCancel={() => setAsking(false)} />}
  </>}>
    {(keptDraft.restored || keptFiles.restored) && <View style={[base.card, { padding: 14, gap: 10, alignItems: "flex-start" }]}><Text accessibilityRole="alert" style={text.body}>These are changes you started earlier and did not save.</Text><Button tone="plain" title="Start from the saved entry" onPress={() => { keptDraft.forget(); void keptFiles.forget(); setDraft(initial); }} /></View>}
    <EntryEditor id={entry.id} draft={draft} entries={entries} threads={threads} onChange={change} onPlace={next => change(next.date ? { ...next, ...withDay(draft, next.date) } : next)} kept={[...notes.filter(note => !removedIds.includes(note.id)), ...added]} onAdd={(items: VoiceRecording[]) => { setError(""); setFresh(now => [...now, ...items.map(item => item.id)]); keptFiles.add(items); }} onRemove={remove} recording={recording} onRecording={setRecording} keptAs={filesKey(entry)} letGo={letGo}
      spoken={<>
        {notes.filter(note => !note.name && !removedIds.includes(note.id)).map(note => <SpokenWords key={note.id} note={note} transcript={heard[note.id] ?? ""} onTranscript={words => setHeard(now => ({ ...now, [note.id]: words }))} auto={false} entries={entries} draft={draft} onDraft={change} />)}
        {added.filter(item => !item.name).map(item => <SpokenWords key={item.id} note={item} transcript={item.transcript} onTranscript={transcript => keptFiles.change(item.id, { transcript })} auto={fresh.includes(item.id)} entries={entries} draft={draft} onDraft={change} keep={item.keep} onKeep={keep => keptFiles.change(item.id, { keep })} />)}
        {!!keptFiles.problem && <Text accessibilityRole="alert" style={text.error}>{keptFiles.problem}</Text>}
      </>}
      question="Notes" maxTitle={maxTitle} details={details} onDetails={setDetails} />
  </Page>;
}
