import { useMemo, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useArchive } from "@/hooks/useArchive";
import { useMonthlyReflection } from "@/hooks/useMonthlyReflection";
import { EntryCard } from "@/components/EntryCard";
import { palette } from "@/lib/theme";
import { entryKinds, entryStatuses, type ArchiveEntry, type EntryKind, type EntryStatus, type Workspace } from "@/types/entry";

export type ScreenName = "Overview" | "Personal" | "Work" | "Timeline" | "Wrapped";
const dateText = new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
const monthKey = new Date().toISOString().slice(0, 7);
const card = { backgroundColor: palette.panel, borderColor: palette.line, borderWidth: 1, borderRadius: 18 } as const;

export function PersonaScreen({ screen }: { screen: ScreenName }) {
  const router = useRouter();
  const { entries, loading, error, refresh } = useArchive();
  const reflection = useMonthlyReflection(monthKey);
  const [query, setQuery] = useState("");
  const [notice, setNotice] = useState("");
  const [dark, setDark] = useState(false);
  const [areaFilter, setAreaFilter] = useState<Workspace | "All">("All");
  const [kindFilter, setKindFilter] = useState<EntryKind | "All">("All");
  const [statusFilter, setStatusFilter] = useState<EntryStatus | "All">("All");
  const sorted = useMemo(() => [...entries].sort((a, b) => b.date.localeCompare(a.date)), [entries]);
  const visible = sorted.filter(entry => (screen === "Personal" ? entry.area === "Personal" : screen === "Work" ? entry.area === "Work" : true)
    && (screen !== "Timeline" || areaFilter === "All" || entry.area === areaFilter)
    && (kindFilter === "All" || entry.kind === kindFilter)
    && (statusFilter === "All" || entry.status === statusFilter)
    && `${entry.title} ${entry.note} ${entry.kind}`.toLowerCase().includes(query.trim().toLowerCase()));
  const completed = entries.filter(entry => entry.kind === "Achievement" && entry.status === "Completed");
  function open(entry?: ArchiveEntry, area: Workspace = screen === "Work" ? "Work" : "Personal", kind: EntryKind = "Activity") {
    router.push({ pathname: "/entry/[id]", params: { id: entry?.id ?? "new", area: entry?.area ?? area, kind: entry?.kind ?? kind } });
  }
  if (loading) return <View style={styles.center}><ActivityIndicator color={palette.green} /><Text style={styles.muted}>Opening your private archive…</Text></View>;
  return <View style={[styles.root, dark && styles.dark]}>
    <View style={styles.top}><Pressable onPress={() => router.replace("/(tabs)")} style={styles.brand}><View style={styles.logo}><Ionicons name="leaf-outline" size={19} color="white" /></View><Text style={styles.brandText}>Persona.</Text></Pressable><Pressable accessibilityLabel="Toggle appearance" onPress={() => setDark(!dark)} style={styles.topButton}><Ionicons name={dark ? "sunny-outline" : "moon-outline"} size={20} color={palette.ink} /></Pressable></View>
    <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
      {!!error && <View accessibilityRole="alert" style={styles.reflection}><Text style={styles.muted}>{error}</Text><Button title="Retry loading archive" onPress={() => { void refresh().catch(() => undefined); }} /></View>}
      {screen === "Overview" && <>
        <View style={styles.hero}><Text style={styles.eyebrow}>{dateText}</Text><Text style={styles.heroTitle}>Your archive, <Text style={styles.italic}>your pace.</Text></Text><Text style={styles.heroCopy}>A quiet space for the moments, goals, and little things that make up your life.</Text></View>
        <Text style={styles.heading}>At a glance</Text><View style={styles.stats}>{[["Archive entries", entries.length], ["In progress", entries.filter(e => e.status === "In progress").length], ["Achievements", completed.length]].map(([label, count]) => <View key={String(label)} style={[card, styles.stat]}><Text style={styles.statNumber}>{count}</Text><Text style={styles.muted}>{label}</Text></View>)}</View>
        <Text style={styles.heading}>Recent entries</Text><View style={card}>{sorted.slice(0, 4).map(entry => <EntryCard key={entry.id} entry={entry} onPress={() => open(entry)} />)}{!sorted.length && <Text style={styles.empty}>Your archive is ready for its first moment.</Text>}</View>
        <View style={styles.month}><Text style={styles.eyebrow}>{new Date().toLocaleDateString("en-US", { month: "long", year: "numeric" })}</Text><Text style={styles.monthTitle}>{entries.length} moments saved</Text><Text style={styles.lightCopy}>Monthly planning is not available yet.</Text></View>
        <View style={styles.reflection}><Text style={styles.heading}>Monthly reflection</Text>{reflection.loading ? <ActivityIndicator color={palette.green} /> : <TextInput accessibilityLabel="Monthly reflection" multiline value={reflection.note} onChangeText={reflection.setNote} placeholder="This month, I noticed…" placeholderTextColor={palette.muted} style={styles.reflectionInput} />}<Button title={reflection.saving ? "Saving…" : "Save reflection"} disabled={reflection.loading || reflection.saving} onPress={() => { void reflection.save().then(() => setNotice("Reflection saved on this device."), () => setNotice("Could not save reflection.")); }} />{!!reflection.error && <Text style={styles.notice}>{reflection.error}</Text>}</View>
      </>}
      {screen !== "Overview" && <>
        <Text style={styles.eyebrow}>{screen === "Timeline" ? "Your life archive" : "Your workspace"}</Text><Text style={styles.pageTitle}>{screen}</Text><Text style={styles.muted}>{screen === "Personal" ? "Make room for interests, intentions, and everyday moments." : screen === "Work" ? "Keep a record of your projects, goals, accomplishments, and learning." : screen === "Timeline" ? "Find the moments you’ve kept, in the order they happened." : "A look at what you did, what you learned, and what mattered to you."}</Text>
        {screen === "Wrapped" ? <><View style={styles.month}><Text style={styles.eyebrow}>Preview · current local entries</Text><Text style={styles.monthTitle}>{new Date().getFullYear()} Wrapped</Text><Text style={styles.lightCopy}>{entries.length} moments · {completed.length} achievements</Text><Text style={styles.lightCopy}>This is a local summary, not a complete Wrapped report.</Text></View><Text style={styles.heading}>Milestones</Text><View style={card}>{completed.map(entry => <EntryCard key={entry.id} entry={entry} onPress={() => open(entry)} />)}</View><Button title="Sharing is not available yet" disabled onPress={() => undefined} /></> : <>
          <TextInput value={query} onChangeText={setQuery} placeholder="Search your archive" placeholderTextColor={palette.muted} style={styles.search} />
          {screen === "Timeline" && <><Text style={styles.filterTitle}>Area</Text><View style={styles.filterRow}>{(["All", "Personal", "Work"] as const).map(value => <Choice key={value} label={value} selected={areaFilter === value} onPress={() => setAreaFilter(value)} />)}</View></>}
          <Text style={styles.filterTitle}>Type</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>{(["All", ...entryKinds] as const).map(value => <Choice key={value} label={value} selected={kindFilter === value} onPress={() => setKindFilter(value as EntryKind | "All")} />)}</ScrollView>
          <Text style={styles.filterTitle}>Status</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>{(["All", ...entryStatuses] as const).map(value => <Choice key={value} label={value} selected={statusFilter === value} onPress={() => setStatusFilter(value as EntryStatus | "All")} />)}</ScrollView>
          {screen !== "Timeline" && <Button title={screen === "Work" ? "Add work entry" : "New entry"} onPress={() => open(undefined, screen as Workspace)} />}
          <Text style={styles.muted}>{visible.length} {visible.length === 1 ? "entry" : "entries"}</Text>
          <View style={[card, { marginTop: 12 }]}>{visible.length ? visible.map(entry => <EntryCard key={entry.id} entry={entry} onPress={() => open(entry)} />) : <Text style={styles.empty}>No entries found. Try a different search or filter.</Text>}</View>
          {screen === "Work" && <View style={styles.reflection}><Text style={styles.muted}>Professional Excel and PDF export are not available yet.</Text></View>}
        </>}
      </>}
      {!!notice && <Text accessibilityRole="alert" style={styles.notice}>{notice}</Text>}
              <Text style={styles.footer}>Private by default · Stored on this device · No account or sync is set up yet</Text>
    </ScrollView>
    <Pressable accessibilityRole="button" onPress={() => open()} style={styles.capture}><Ionicons name="add" size={20} color="white" /><Text style={styles.captureText}>Capture</Text></Pressable>
  </View>;
}
function Choice({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) { return <Pressable accessibilityRole="radio" accessibilityState={{ checked: selected }} onPress={onPress} style={[styles.choice, selected && styles.choiceSelected]}><Text style={[styles.choiceText, selected && styles.choiceTextSelected]}>{label}</Text></Pressable>; }
function Button({ title, onPress, disabled }: { title: string; onPress: () => void; disabled?: boolean }) { return <Pressable disabled={disabled} onPress={onPress} accessibilityState={{ disabled: !!disabled }} style={[styles.button, disabled && { opacity: 0.55 }]}><Text style={styles.buttonText}>{title}</Text></Pressable>; }
const styles = StyleSheet.create({ root: { flex: 1, backgroundColor: palette.paper }, dark: { backgroundColor: "#1c211d" }, top: { minHeight: 62, borderBottomWidth: 1, borderBottomColor: palette.line, paddingHorizontal: 16, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }, brand: { flexDirection: "row", alignItems: "center", gap: 9 }, logo: { width: 34, height: 34, borderRadius: 10, backgroundColor: palette.green, alignItems: "center", justifyContent: "center" }, brandText: { color: palette.ink, fontSize: 24, fontWeight: "600", letterSpacing: -1 }, topButton: { width: 42, height: 42, borderRadius: 14, borderColor: palette.line, borderWidth: 1, alignItems: "center", justifyContent: "center" }, body: { padding: 18, paddingBottom: 100, gap: 14 }, hero: { backgroundColor: palette.wash, borderRadius: 22, padding: 22, gap: 10 }, eyebrow: { color: palette.green, fontSize: 12, fontWeight: "700", letterSpacing: 1.4, textTransform: "uppercase" }, heroTitle: { color: palette.ink, fontSize: 34, lineHeight: 39, fontWeight: "600", letterSpacing: -1.2 }, italic: { color: palette.green, fontStyle: "italic" }, heroCopy: { color: palette.muted, fontSize: 15, lineHeight: 22, maxWidth: 330 }, heading: { color: palette.ink, fontSize: 24, fontWeight: "600", marginTop: 8 }, stats: { flexDirection: "row", gap: 8 }, stat: { flex: 1, padding: 12, gap: 7 }, statNumber: { color: palette.ink, fontSize: 30, fontWeight: "600" }, muted: { color: palette.muted, fontSize: 14, lineHeight: 20 }, empty: { color: palette.muted, padding: 20, lineHeight: 22 }, month: { backgroundColor: "#294936", borderRadius: 18, padding: 20, gap: 9, marginTop: 4 }, monthTitle: { color: "#faf8ed", fontSize: 27, fontWeight: "600", lineHeight: 33 }, lightCopy: { color: "#e0e8dc", fontSize: 14 }, reflection: { ...card, padding: 16, gap: 10 }, reflectionInput: { minHeight: 120, textAlignVertical: "top", padding: 12, color: palette.ink, backgroundColor: palette.paper, borderRadius: 12, borderWidth: 1, borderColor: palette.line }, pageTitle: { color: palette.ink, fontSize: 42, fontWeight: "600", letterSpacing: -1.5 }, search: { height: 48, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.panel, borderRadius: 13, paddingHorizontal: 14, color: palette.ink, marginTop: 8 }, filterTitle: { color: palette.ink, fontWeight: "700", marginTop: 4 }, filterRow: { flexDirection: "row", flexWrap: "wrap", gap: 7 }, choice: { borderWidth: 1, borderColor: palette.line, borderRadius: 20, paddingVertical: 8, paddingHorizontal: 12 }, choiceSelected: { backgroundColor: palette.wash, borderColor: palette.green }, choiceText: { color: palette.muted, fontSize: 12, fontWeight: "600" }, choiceTextSelected: { color: palette.green }, button: { minHeight: 46, borderRadius: 13, paddingHorizontal: 16, backgroundColor: palette.green, alignItems: "center", justifyContent: "center", marginTop: 8 }, buttonText: { color: "white", fontWeight: "700" }, footer: { color: palette.muted, marginTop: 16, fontSize: 12 }, capture: { position: "absolute", right: 20, bottom: 14, minHeight: 48, paddingHorizontal: 18, borderRadius: 26, backgroundColor: palette.green, flexDirection: "row", alignItems: "center", gap: 8, elevation: 3 }, captureText: { color: "white", fontWeight: "700" }, notice: { color: palette.green, padding: 10 }, center: { flex: 1, justifyContent: "center", alignItems: "center", gap: 12, backgroundColor: palette.paper } });
