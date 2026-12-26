import { useEffect, useState } from "react";
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { Ionicons } from "@expo/vector-icons";
import { palette } from "@/lib/theme";
import { deleteEntry, listEntries, saveEntry } from "@/services/database";
import { entryKinds, entryStatuses, type ArchiveEntry, type EntryKind, type EntryStatus, type Workspace } from "@/types/entry";
import { validateEntryDraft } from "@/features/archive/validation";
const field = { minHeight: 48, borderWidth: 1, borderColor: palette.line, borderRadius: 12, paddingHorizontal: 12, color: palette.ink, backgroundColor: palette.panel } as const;
export default function EntryRoute() {
  const { id, area: areaParam, kind: kindParam } = useLocalSearchParams<{ id: string; area?: string; kind?: string }>();
  const db = useSQLiteContext(); const router = useRouter();
  const { width } = useWindowDimensions();
  const isWide = width >= 900;
  const [entry, setEntry] = useState<ArchiveEntry | null>(null);
  const [title, setTitle] = useState(""); const [note, setNote] = useState("");
  const [area, setArea] = useState<Workspace>((areaParam === "Work" ? "Work" : "Personal"));
  const [kind, setKind] = useState<EntryKind>(entryKinds.includes(kindParam as EntryKind) ? kindParam as EntryKind : "Activity");
  const [status, setStatus] = useState<EntryStatus>("Planned"); const [progress, setProgress] = useState("0");
  const [error, setError] = useState("");
  const isNew = id === "new";
  useEffect(() => {
    if (isNew) return;
    let active = true;
    void listEntries(db).then(items => {
      if (!active) return;
      const found = items.find(item => item.id === id);
      if (!found) { setError("This entry is not available on this device."); return; }
      setEntry(found); setTitle(found.title); setNote(found.note); setArea(found.area); setKind(found.kind); setStatus(found.status); setProgress(String(found.progress));
    }).catch(() => { if (active) setError("This entry could not be loaded. Try again."); });
    return () => { active = false; };
  }, [db, id, isNew]);
  async function save() {
    const pct = Number(progress);
    const validationError = validateEntryDraft({ title, progress: pct });
    if (validationError) { setError(validationError); return; }
    const current = new Date(); const now = current.toISOString();
    const date = `${current.getFullYear()}-${String(current.getMonth() + 1).padStart(2, "0")}-${String(current.getDate()).padStart(2, "0")}`;
    const changes: string[] = [];
    if (entry) {
      if (entry.title !== title.trim()) changes.push(`Title: ${entry.title} → ${title.trim()}`);
      if (entry.note !== note.trim()) changes.push("Updated notes");
      if (entry.area !== area) changes.push(`Workspace: ${entry.area} → ${area}`);
      if (entry.kind !== kind) changes.push(`Type: ${entry.kind} → ${kind}`);
      if (entry.status !== status) changes.push(`Status: ${entry.status} → ${status}`);
      if (entry.progress !== pct) changes.push(`Progress: ${entry.progress}% → ${pct}%`);
    }
    const addedUpdates = changes.length ? [{ id: `${entry?.id ?? "entry"}-${Date.now()}`, date, text: changes.join(" · ") }] : [];
    const item: ArchiveEntry = { id: entry?.id ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`, title: title.trim(), note: note.trim(), area, kind, status, progress: pct, date: entry?.date ?? date, updatedAt: now, history: [...(entry?.history ?? [{ id: `${Date.now()}-created`, date, text: `Added as ${kind.toLowerCase()} · ${status}` }]), ...addedUpdates] };
    setError("");
    try {
      await saveEntry(db, item, entry ? addedUpdates : item.history);
      router.back();
    } catch {
      setError("This entry could not be saved. Your changes are still on this screen.");
    }
  }
  function updateProgress(value: string) {
    setProgress(value);
    const percent = Number(value);
    if (!Number.isFinite(percent) || percent < 0 || percent > 100) return;
    setStatus(percent === 100 ? "Completed" : percent > 0 && status === "Planned" ? "In progress" : status === "Completed" ? "In progress" : status);
  }
  return <ScrollView style={styles.root} contentContainerStyle={[styles.content, isWide && styles.contentWide]} keyboardShouldPersistTaps="handled">
    <Pressable onPress={() => router.back()} style={styles.back}><Ionicons name="chevron-back" size={20} color={palette.green}/><Text style={styles.backText}>Back</Text></Pressable>
    <Text style={styles.title}>{isNew ? "Capture a moment" : title || "Entry details"}</Text>
    {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
    <Text style={styles.label}>Title</Text><TextInput value={title} onChangeText={setTitle} maxLength={100} placeholder="Give this moment a name" placeholderTextColor={palette.muted} style={field} />
    <Text style={styles.label}>Notes</Text><TextInput value={note} onChangeText={setNote} multiline textAlignVertical="top" placeholder="What would you like to remember?" placeholderTextColor={palette.muted} style={[field, { minHeight: 110, paddingTop: 12 }]} />
    <Text style={styles.label}>Workspace</Text><View style={styles.row}>{(["Personal", "Work"] as const).map(value => <Choice key={value} label={value} selected={area === value} onPress={() => setArea(value)} />)}</View>
    <Text style={styles.label}>Record type</Text><Text style={styles.hint}>{kind === "Interest" ? "Something you are curious about. An interest is not an unfinished task." : kind === "Intention" ? "A direction you would like to move in." : kind === "Commitment" ? "Something you have decided to pursue." : "Choose the kind of moment you want to keep."}</Text><View style={styles.wrap}>{entryKinds.map(value => <Choice key={value} label={value} selected={kind === value} onPress={() => setKind(value)} />)}</View>
    <Text style={styles.label}>Status</Text><View style={styles.wrap}>{entryStatuses.map(value => <Choice key={value} label={value} selected={status === value} onPress={() => { setStatus(value); setProgress(value === "Completed" ? "100" : progress === "100" ? "0" : progress); }} />)}</View>
    <Text style={styles.label}>Progress percentage</Text><TextInput value={progress} onChangeText={updateProgress} keyboardType="number-pad" style={field} />
    {!isNew && <><Text style={styles.section}>Activity history</Text>{entry?.history.map(item => <Text key={item.id} style={styles.history}>{item.date} · {item.text}</Text>)}</>}
    {!isNew && <Pressable accessibilityRole="button" onPress={() => Alert.alert("Delete this entry?", "This also removes its saved activity history from this device.", [{ text: "Cancel", style: "cancel" }, { text: "Delete", style: "destructive", onPress: () => { void deleteEntry(db, id).then(() => router.back()).catch(() => setError("This entry could not be deleted.")); } }])} style={styles.delete}><Text style={styles.deleteText}>Delete entry</Text></Pressable>}
    <Pressable accessibilityRole="button" onPress={() => void save()} style={styles.save}><Text style={styles.saveText}>Save private entry</Text></Pressable>
  </ScrollView>;
}
function Choice({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) { return <Pressable accessibilityRole="radio" accessibilityState={{ checked: selected }} onPress={onPress} style={[styles.choice, selected && styles.choiceSelected]}><Text style={[styles.choiceText, selected && styles.choiceTextSelected]}>{label}</Text></Pressable>; }
const styles = StyleSheet.create({ root: { flex: 1, backgroundColor: palette.paper }, content: { width: "100%", padding: 20, gap: 10, paddingBottom: 42 }, contentWide: { maxWidth: 760, alignSelf: "center", paddingHorizontal: 36, paddingTop: 32, paddingBottom: 64 }, back: { flexDirection: "row", alignItems: "center", minHeight: 44 }, backText: { color: palette.green, fontWeight: "700" }, title: { color: palette.ink, fontSize: 32, fontWeight: "600", letterSpacing: -0.8, marginBottom: 8, fontFamily: Platform.OS === "web" ? "Source Serif 4" : undefined }, label: { color: palette.ink, fontWeight: "700", marginTop: 8 }, hint: { color: palette.muted, lineHeight: 20 }, row: { flexDirection: "row", gap: 8 }, wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 }, choice: { borderWidth: 1, borderColor: palette.line, borderRadius: 20, paddingVertical: 9, paddingHorizontal: 13 }, choiceSelected: { backgroundColor: palette.wash, borderColor: palette.green }, choiceText: { color: palette.muted, fontWeight: "600" }, choiceTextSelected: { color: palette.green }, section: { color: palette.ink, fontSize: 22, fontWeight: "600", marginTop: 18 }, history: { color: palette.muted, padding: 12, backgroundColor: palette.panel, borderRadius: 10 }, save: { minHeight: 50, backgroundColor: palette.green, borderRadius: 13, alignItems: "center", justifyContent: "center", marginTop: 18 }, saveText: { color: "white", fontWeight: "700" }, delete: { minHeight: 48, borderRadius: 13, borderWidth: 1, borderColor: "#a43e32", alignItems: "center", justifyContent: "center", marginTop: 8 }, deleteText: { color: "#a43e32", fontWeight: "700" }, error: { color: "#a43e32", marginVertical: 8 } });
