import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { EntryEditor } from "@/components/EntryEditor";
import { Button, Confirm, Page } from "@/components/ui";
import { describeChanges } from "@/features/archive/changes";
import { useDatabase } from "@/features/archive/DatabaseProvider";
import { toDraft, toFields, withDay, type Draft } from "@/features/archive/draft";
import { validateEntryDraft } from "@/features/archive/validation";
import { maxTitle } from "@/features/capture/naming";
import { useKeptDraft } from "@/hooks/useKeptDraft";
import { todayKey } from "@/lib/dates";
import { newId } from "@/lib/ids";
import { keepStorage } from "@/lib/storage";
import { base, text } from "@/lib/theme";
import { useUnsaved } from "@/lib/unsaved";
import { ChangedElsewhereError, saveEntry } from "@/services/database";
import type { ArchiveEntry, VoiceNote, VoiceRecording } from "@/types/entry";

/** Words belong to the version they were typed over, so they never come back on top of a newer one. */
export const draftKey = (entry: ArchiveEntry) => `draft:${entry.id}:${entry.updatedAt}`;

type Props = { entry: ArchiveEntry; notes: VoiceNote[]; changeId?: string; entries: ArchiveEntry[]; threads: ArchiveEntry[]; onTyped: (typed: boolean) => void; onClose: (changed: boolean) => void };
export function EditEntry({ entry, notes, changeId, entries, threads, onTyped, onClose }: Props) {
  const db = useDatabase();
  const [initial] = useState(() => toDraft(entry));
  const [draft, setDraft] = useState(initial);
  const [added, setAdded] = useState<VoiceRecording[]>([]);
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
    const fields = toFields(draft, entry.status === "Completed" ? draft.date : todayKey());
    if (typeof fields === "string") { setError(fields); return; }
    const problem = validateEntryDraft(fields);
    if (problem) { if (fields.title) setDetails(true); setError(problem); return; }
    const removed = notes.filter(note => removedIds.includes(note.id));
    const count = (action: string, items: VoiceNote[], one: string, many: string) => items.length && `${action} ${items.length} ${items.length === 1 ? one : many}`;
    const [isFile, isVoice] = [(note: VoiceNote) => !!note.name, (note: VoiceNote) => !note.name];
    const keptChange = [count("Added", added.filter(isVoice), "voice note", "voice notes"), count("Removed", removed.filter(isVoice), "voice note", "voice notes"), count("Added", added.filter(isFile), "file", "files"), count("Removed", removed.filter(isFile), "file", "files")];
    const changes = [describeChanges(entry, fields), ...keptChange].filter(Boolean).join(" · ");
    if (!changes) { keptDraft.forget(); onClose(false); return; }
    setSaving(true); setError("");
    try {
      await saveEntry(db, { ...fields, id: entry.id, updatedAt: new Date().toISOString(), history: [], plannedMonths: [] }, [{ id: newId(), date: todayKey(), text: changes }], { added, removedIds }, version);
      keptDraft.forget();
      keepStorage();
      onClose(true);
    } catch (problem) {
      const elsewhere = problem instanceof ChangedElsewhereError;
      if (elsewhere) setVersion(problem.now);
      setError(elsewhere ? "This entry was changed in another tab. Your changes are still on this screen. Save again to replace the other version." : "This entry could not be saved. Your changes are still on this screen.");
      setSaving(false);
    }
  }
  const remove = (id: string) => { if (added.some(note => note.id === id)) setAdded(now => now.filter(note => note.id !== id)); else setRemovedIds(now => [...now, id]); };
  const cancel = () => { if (dirty && !asking) setAsking(true); else if (!dirty) onClose(false); };
  return <Page writing article key="edit" backLabel="Cancel" onBack={cancel} title="Edit entry" bar={<>
    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Cancel" onPress={cancel} style={{ minHeight: 44, justifyContent: "center", paddingRight: 16 }}><Text style={text.link}>Cancel</Text></Pressable>
      <Button title={saving ? "Saving…" : "Save changes"} disabled={saving || recording} onPress={() => void save()} />
    </View>
    {!!error && <Text accessibilityRole="alert" style={text.error}>{error}</Text>}
    {asking && <Confirm question="Discard your changes?" detail="The entry stays as it was before you started editing." action="Discard changes" cancel="Keep editing" onConfirm={() => { keptDraft.forget(); onClose(false); }} onCancel={() => setAsking(false)} />}
  </>}>
    {keptDraft.restored && <View style={[base.card, { padding: 14, gap: 10, alignItems: "flex-start" }]}><Text accessibilityRole="alert" style={text.body}>These are changes you started earlier and did not save.</Text><Button tone="plain" title="Start from the saved entry" onPress={() => { keptDraft.forget(); setDraft(initial); }} /></View>}
    <EntryEditor id={entry.id} draft={draft} entries={entries} threads={threads} onChange={change} onPlace={next => change(next.date ? { ...next, ...withDay(draft, next.date) } : next)} kept={[...notes.filter(note => !removedIds.includes(note.id)), ...added]} onAdd={items => { setError(""); setAdded(now => [...now, ...items]); }} onRemove={remove} recording={recording} onRecording={setRecording} question="Notes" maxTitle={maxTitle} details={details} onDetails={setDetails} />
  </Page>;
}
