import { useState } from "react";
import { Text, TextInput, View } from "react-native";
import { Button, Choices } from "@/components/ui";
import { useDatabase } from "@/features/archive/DatabaseProvider";
import { statusChange } from "@/features/archive/draft";
import { updateEntry } from "@/features/entry/updateEntry";
import { useKeptDraft } from "@/hooks/useKeptDraft";
import { todayKey } from "@/lib/dates";
import { base, palette, text } from "@/lib/theme";
import { useUnsaved } from "@/lib/unsaved";
import { entryStatuses, statusNames, type ArchiveEntry, type EntryStatus } from "@/types/entry";

export const updateKey = (id: string) => `update:${id}`;
/** An account keeps at most 20,000 characters for each line of history. */
const mostWords = 10_000;
const untouched = { words: "", status: "" as EntryStatus | "" };

/** A few words about how something is going, without opening the whole entry to change it. */
export function AddUpdate({ entry, onSaved }: { entry: ArchiveEntry; onSaved: () => void }) {
  const db = useDatabase();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(untouched);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const status = draft.status || entry.status;
  const changed = !!draft.words.trim() || status !== entry.status;
  useUnsaved(changed);
  const kept = useKeptDraft(updateKey(entry.id), untouched, draft, found => { setDraft(now => ({ ...now, ...found })); setOpen(true); });
  const close = () => { kept.forget(); setDraft(untouched); setError(""); setOpen(false); };
  async function save() {
    setSaving(true); setError("");
    try {
      await updateEntry(db, entry.id, now => status === now.status ? {} : statusChange(now, status, todayKey()), draft.words);
      close(); onSaved();
    } catch { setError("This update could not be saved. Your words are still here."); }
    finally { setSaving(false); }
  }
  if (!open) return <Button icon="add" title="Add an update" onPress={() => setOpen(true)} />;
  return <View style={[base.card, { padding: 16, gap: 12 }]}>
    <Text style={text.label}>What happened?</Text>
    <TextInput accessibilityLabel="What happened?" autoFocus multiline maxLength={mostWords} textAlignVertical="top" value={draft.words} onChangeText={words => { setError(""); setDraft(now => ({ ...now, words })); }} placeholder="A step, a change of mind, how it is going…" placeholderTextColor={palette.muted} style={[base.field, { minHeight: 96, paddingTop: 12 }]} />
    {/* A curiosity is not something to finish. */}
    {entry.kind !== "Interest" && <><Text style={text.label}>Where it stands</Text><Choices label="Where it stands" values={entryStatuses} names={statusNames} selected={status} onSelect={next => setDraft(now => ({ ...now, status: next === entry.status ? "" : next }))} /></>}
    {!!error && <Text accessibilityRole="alert" style={text.error}>{error}</Text>}
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}><Button title={saving ? "Saving…" : "Save update"} disabled={!changed || saving} onPress={() => void save()} /><Button tone="plain" title="Cancel" disabled={saving} onPress={close} /></View>
  </View>;
}
