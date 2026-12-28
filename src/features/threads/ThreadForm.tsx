import { useState } from "react";
import { Text, TextInput, View } from "react-native";
import { Button } from "@/components/ui";
import { base, palette, text } from "@/lib/theme";
import { useUnsaved } from "@/lib/unsaved";

/** Names a life thread and says what it is about. */
export function ThreadForm({ title: was = "", note: wrote = "", action, onSave, onCancel }: { title?: string; note?: string; action: string; onSave: (title: string, note: string) => Promise<void>; onCancel: () => void }) {
  const [title, setTitle] = useState(was);
  const [note, setNote] = useState(wrote);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  useUnsaved(title !== was || note !== wrote);
  async function save() {
    setSaving(true); setError("");
    try { await onSave(title.trim(), note.trim()); }
    catch { setError("That could not be saved. Your words are still here."); setSaving(false); }
  }
  return <View style={[base.card, { padding: 16, gap: 10 }]}>
    <Text style={text.label}>Name</Text>
    <TextInput accessibilityLabel="Name" autoFocus value={title} onChangeText={setTitle} maxLength={200} placeholder="Learning to paint" placeholderTextColor={palette.muted} style={base.field} />
    <Text style={text.label}>What it is about</Text>
    <TextInput accessibilityLabel="What it is about" value={note} onChangeText={setNote} multiline textAlignVertical="top" placeholder="Optional" placeholderTextColor={palette.muted} style={[base.field, { minHeight: 90, paddingVertical: 12 }]} />
    {!!error && <Text accessibilityRole="alert" style={text.error}>{error}</Text>}
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}><Button title={action} disabled={!title.trim() || saving} onPress={() => void save()} /><Button tone="plain" title="Cancel" onPress={onCancel} /></View>
  </View>;
}
