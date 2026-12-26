import { useMemo, useState } from "react";
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useArchive } from "@/hooks/useArchive";
import { useMonthlyReflection } from "@/hooks/useMonthlyReflection";
import { EntryCard } from "@/components/EntryCard";
import { palette } from "@/lib/theme";
import { entryKinds, entryStatuses, type ArchiveEntry, type EntryKind, type EntryStatus, type Workspace } from "@/types/entry";

export type ScreenName = "Overview" | "Personal" | "Work" | "Timeline" | "Wrapped";
const today = new Date();
const dateText = today.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
const monthKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
const monthName = today.toLocaleDateString("en-US", { month: "long" });
const year = today.getFullYear();
const card = { backgroundColor: palette.panel, borderColor: palette.line, borderWidth: 1, borderRadius: 18 } as const;

export function PersonaScreen({ screen }: { screen: ScreenName }) {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isWide = width >= 900;
  const { timelineFilter, timelineRequest } = useLocalSearchParams<{ timelineFilter?: string; timelineRequest?: string }>();
  const { entries, loading, error, refresh } = useArchive();
  const reflection = useMonthlyReflection(monthKey);
  const [notice, setNotice] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [localFilterOverride, setLocalFilterOverride] = useState<{ request: string | undefined; query: string; area: Workspace | "All"; kind: EntryKind | "All"; status: EntryStatus | "All" } | null>(null);
  const baseFilters = {
    query: "",
    area: "All" as const,
    kind: timelineFilter === "achievements" ? "Achievement" as const : "All" as const,
    status: timelineFilter === "inProgress" ? "In progress" as const : timelineFilter === "achievements" ? "Completed" as const : "All" as const,
  };
  const localFilters = localFilterOverride?.request === timelineRequest ? localFilterOverride : null;
  const activeFilters = localFilters ?? baseFilters;
  const sorted = useMemo(() => [...entries].sort((a, b) => b.date.localeCompare(a.date)), [entries]);
  const effectiveArea = activeFilters.area;
  const effectiveKind = activeFilters.kind;
  const effectiveStatus = activeFilters.status;
  const effectiveQuery = activeFilters.query;
  const visible = sorted.filter(entry => (screen === "Personal" ? entry.area === "Personal" : screen === "Work" ? entry.area === "Work" : true)
    && (screen === "Timeline" ? effectiveArea === "All" || entry.area === effectiveArea : true)
    && (effectiveKind === "All" || entry.kind === effectiveKind)
    && (effectiveStatus === "All" || entry.status === effectiveStatus)
    && `${entry.title} ${entry.note} ${entry.kind}`.toLowerCase().includes(effectiveQuery.trim().toLowerCase()));
  const completed = entries.filter(entry => entry.kind === "Achievement" && entry.status === "Completed");
  const annual = sorted.filter(entry => entry.date.startsWith(String(year)));
  const annualAchievements = annual.filter(entry => entry.kind === "Achievement" && entry.status === "Completed");
  const annualReflections = annual.filter(entry => entry.kind === "Reflection");
  const monthly = entries.filter(entry => entry.date.startsWith(monthKey));
  function openTimeline(filter: "all" | "inProgress" | "achievements") {
    router.navigate({ pathname: "/(tabs)/timeline", params: { timelineFilter: filter, timelineRequest: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}` } });
  }
  function open(entry?: ArchiveEntry, area: Workspace = screen === "Work" ? "Work" : "Personal", kind: EntryKind = "Activity") {
    router.push({ pathname: "/entry/[id]", params: { id: entry?.id ?? "new", area: entry?.area ?? area, kind: entry?.kind ?? kind } });
  }
  if (loading) return <View style={styles.center}><ActivityIndicator color={palette.green} /><Text style={styles.muted}>Opening your private archive…</Text></View>;
  return <View style={styles.root}>
    {isWide && <View style={styles.sidebar}>
      <Pressable accessibilityRole="button" accessibilityLabel="Go to Overview" onPress={() => router.replace("/(tabs)")} style={styles.brand}><View style={styles.logo}><Ionicons name="leaf-outline" size={19} color="white" /></View><Text style={styles.brandText}>Persona.</Text></Pressable>
      <Text style={styles.sideLabel}>YOUR ARCHIVE</Text>
      {([{label:"Overview",route:"/(tabs)",icon:"grid-outline"},{label:"Personal",route:"/(tabs)/personal",icon:"leaf-outline"},{label:"Work",route:"/(tabs)/work",icon:"briefcase-outline"},{label:"Timeline",route:"/(tabs)/timeline",icon:"time-outline"},{label:"Wrapped",route:"/(tabs)/wrapped",icon:"sparkles-outline"}] as const).map(item => <Pressable key={item.label} accessibilityRole="button" accessibilityState={{ selected: screen === item.label }} onPress={() => router.replace(item.route)} style={[styles.sideItem, screen === item.label && styles.sideItemActive]}><Ionicons name={item.icon} size={18} color={screen === item.label ? palette.green : palette.muted} /><Text style={[styles.sideText, screen === item.label && styles.sideTextActive]}>{item.label}</Text></Pressable>)}
      <View style={{ flex: 1 }} />
      <Pressable accessibilityRole="button" onPress={() => router.push("/settings")} style={[styles.sideItem, { marginBottom: 10 }]}><Ionicons name="settings-outline" size={18} color={palette.muted} /><Text style={styles.sideText}>Settings</Text></Pressable><Pressable accessibilityRole="button" onPress={() => open()} style={styles.sideCapture}><Ionicons name="add" size={19} color="white" /><Text style={styles.captureText}>Capture a moment</Text></Pressable>
      <Text style={styles.sidePrivacy}>Private by default</Text>
    </View>}
    <View style={styles.main}>
    <View style={styles.top}>{!isWide && <Pressable accessibilityRole="button" accessibilityLabel="Go to Overview" onPress={() => router.replace("/(tabs)")} style={styles.brand}><View style={styles.logo}><Ionicons name="leaf-outline" size={19} color="white" /></View><Text style={styles.brandText}>Persona.</Text></Pressable>}<View style={{ flex: 1 }} />{isWide && <Text style={styles.topContext}>{screen === "Overview" ? "YOUR PRIVATE LIFE ARCHIVE" : screen.toUpperCase()}</Text>}<Pressable accessibilityRole="button" accessibilityLabel="Open settings" onPress={() => router.push("/settings")} style={styles.topButton}><Ionicons name="settings-outline" size={20} color={palette.ink} /></Pressable></View>
    <ScrollView contentContainerStyle={[styles.body, isWide && styles.bodyWide]} keyboardShouldPersistTaps="handled">
      {!!error && <View accessibilityRole="alert" style={styles.reflection}><Text style={styles.muted}>{error}</Text><Button title="Retry loading archive" onPress={() => { void refresh().catch(() => undefined); }} /></View>}
      {screen === "Overview" && <>
        <View style={styles.hero}><Text style={styles.eyebrow}>{dateText}</Text><Text style={styles.heroTitle}>Welcome to <Text style={styles.italic}>Persona.</Text></Text><Text style={styles.heroCopy}>A quiet space for the moments, goals, and little things that make up your life.</Text></View>
        <Text style={styles.heading}>At a glance</Text><View style={styles.stats}>{[["Archive entries", entries.length], ["In progress", entries.filter(e => e.status === "In progress").length], ["Achievements", completed.length]].map(([label, count]) => <Pressable accessibilityRole="button" key={String(label)} onPress={() => openTimeline(label === "In progress" ? "inProgress" : label === "Achievements" ? "achievements" : "all")} style={[card, styles.stat]}><Text style={styles.statNumber}>{count}</Text><Text style={styles.muted}>{label}</Text></Pressable>)}</View>
        <View style={styles.sectionHeading}><Text style={styles.heading}>Recent entries</Text><Pressable accessibilityRole="button" onPress={() => openTimeline("all")}><Text style={styles.link}>View timeline →</Text></Pressable></View><View style={card}>{sorted.slice(0, 4).map(entry => <EntryCard key={entry.id} entry={entry} onPress={() => open(entry)} />)}{!sorted.length && <Text style={styles.empty}>Your archive is ready for its first moment.</Text>}</View>
        <View style={styles.month}><Text style={styles.eyebrow}>{monthName} {year} · This month</Text><Text style={styles.monthTitle}>{monthly.length} {monthly.length === 1 ? "entry" : "entries"}</Text><Text style={styles.lightCopy}>in your archive this month.</Text><Pressable accessibilityRole="button" onPress={() => router.push("/monthly-plan")} style={{ alignSelf: "flex-start", minHeight: 38, justifyContent: "center", paddingHorizontal: 12, borderRadius: 10, backgroundColor: "#e0e8dc", marginTop: 4 }}><Text style={{ color: "#244633", fontWeight: "700" }}>Open monthly plan →</Text></Pressable></View>
        <View style={styles.reflection}><Text style={styles.heading}>Monthly reflection</Text>{reflection.loading ? <ActivityIndicator color={palette.green} /> : <TextInput accessibilityLabel="Monthly reflection" multiline value={reflection.note} onChangeText={reflection.setNote} placeholder="This month, I noticed…" placeholderTextColor={palette.muted} style={styles.reflectionInput} />}<Button title={reflection.saving ? "Saving…" : "Save monthly reflection"} disabled={reflection.loading || reflection.saving} onPress={() => { void reflection.save().then(() => setNotice("Monthly reflection saved on this device."), () => setNotice("Could not save monthly reflection.")); }} />{!!reflection.error && <Text style={styles.notice}>{reflection.error}</Text>}</View>
      </>}
      {screen !== "Overview" && <>
        <Text style={styles.eyebrow}>{screen === "Timeline" ? "Your life archive" : "Your workspace"}</Text><Text style={styles.pageTitle}>{screen}</Text><Text style={styles.muted}>{screen === "Personal" ? "Make room for interests, intentions, and everyday moments." : screen === "Work" ? "Keep a record of your projects, goals, accomplishments, and learning." : screen === "Timeline" ? "Find the moments you’ve kept, in the order they happened." : "A look at what you did, what you learned, and what mattered to you."}</Text>
        {screen === "Wrapped" ? <><View style={styles.month}><Text style={styles.eyebrow}>Your year in review · local preview</Text><Text style={styles.monthTitle}>{year} Wrapped</Text><Text style={styles.lightCopy}>A look at what you did, what you learned, and what mattered to you.</Text><Text style={styles.lightCopy}>This is a local summary, not a complete report. Sharing is not available yet.</Text></View><View style={styles.stats}>{[["Moments", annual.length], ["Achievements", annualAchievements.length], ["Reflections", annualReflections.length]].map(([label, count]) => <View key={String(label)} style={[card, styles.stat]}><Text style={styles.statNumber}>{count}</Text><Text style={styles.muted}>{label}</Text></View>)}</View><Text style={styles.heading}>Milestones</Text><View style={card}>{annualAchievements.length ? annualAchievements.map(entry => <EntryCard key={entry.id} entry={entry} onPress={() => open(entry)} />) : <Text style={styles.empty}>No achievements recorded for {year} yet.</Text>}</View></> : <>
          <View style={styles.searchRow}><TextInput value={effectiveQuery} onChangeText={value => setLocalFilterOverride({ request: timelineRequest, ...activeFilters, query: value })} placeholder="Search your archive" placeholderTextColor={palette.muted} style={[styles.search, { flex: 1 }]} /><Pressable accessibilityRole="button" accessibilityState={{ expanded: showFilters }} accessibilityLabel={showFilters ? "Hide filters" : "Show filters"} onPress={() => setShowFilters(!showFilters)} style={styles.filterToggle}><Text style={styles.filterToggleText}>{showFilters ? "Hide filters" : `Filters${[screen === "Timeline" && effectiveArea !== "All", effectiveKind !== "All", effectiveStatus !== "All"].filter(Boolean).length ? ` · ${[screen === "Timeline" && effectiveArea !== "All", effectiveKind !== "All", effectiveStatus !== "All"].filter(Boolean).length}` : ""}`}</Text></Pressable></View>
          {showFilters && <View style={styles.filterPanel}>{screen === "Timeline" && <><Text style={styles.filterTitle}>Area</Text><View style={styles.filterRow}>{(["All", "Personal", "Work"] as const).map(value => <Choice key={value} label={value} selected={effectiveArea === value} onPress={() => setLocalFilterOverride({ request: timelineRequest, ...activeFilters, area: value })} />)}</View></>}
          <Text style={styles.filterTitle}>Type</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>{(["All", ...entryKinds] as const).map(value => <Choice key={value} label={value} selected={effectiveKind === value} onPress={() => setLocalFilterOverride({ request: timelineRequest, ...activeFilters, kind: value as EntryKind | "All" })} />)}</ScrollView>
          <Text style={styles.filterTitle}>Status</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>{(["All", ...entryStatuses] as const).map(value => <Choice key={value} label={value} selected={effectiveStatus === value} onPress={() => setLocalFilterOverride({ request: timelineRequest, ...activeFilters, status: value as EntryStatus | "All" })} />)}</ScrollView></View>}
          {screen !== "Timeline" && <Button title={screen === "Work" ? "Add work entry" : "New entry"} onPress={() => open(undefined, screen as Workspace)} />}
          <Text accessibilityLiveRegion="polite" style={styles.muted}>{visible.length} {visible.length === 1 ? "entry" : "entries"}</Text>
          <View style={{ gap: 14, marginTop: 4 }}>{visible.length ? (screen === "Timeline" ? groupEntriesByMonth(visible).map(group => <View key={group.key} style={{ gap: 8 }}><Text style={styles.monthGroupTitle}>{group.label}</Text><View style={card}>{group.entries.map(entry => <EntryCard key={entry.id} entry={entry} onPress={() => open(entry)} />)}</View></View>) : <View style={card}>{visible.map(entry => <EntryCard key={entry.id} entry={entry} onPress={() => open(entry)} />)}</View>) : <View style={[card, { padding: 22, gap: 8 }]}><Text style={styles.heading}>Nothing here yet</Text><Text style={styles.empty}>No entries found. Try a different search or filter.</Text>{screen !== "Timeline" && <Button title="Capture a moment" onPress={() => open(undefined, screen as Workspace)} />}</View>}</View>
          {screen === "Work" && <View style={styles.reflection}><Text style={styles.muted}>Professional export is not available yet. Excel and PDF files cannot be created in the app.</Text></View>}
        </>}
      </>}
      {!!notice && <Text accessibilityRole="alert" style={styles.notice}>{notice}</Text>}
              <Text style={styles.footer}>Private by default · Stored on this device · No account or sync is set up yet</Text>
    </ScrollView>
    {!isWide && <Pressable accessibilityRole="button" onPress={() => open()} style={styles.capture}><Ionicons name="add" size={20} color="white" /><Text style={styles.captureText}>Capture</Text></Pressable>}
    </View>
  </View>;
}
function groupEntriesByMonth(entries: ArchiveEntry[]) {
  const groups = new Map<string, ArchiveEntry[]>();
  for (const entry of entries) {
    const key = entry.date.slice(0, 7);
    groups.set(key, [...(groups.get(key) ?? []), entry]);
  }
  return Array.from(groups, ([key, items]) => ({
    key,
    label: new Date(`${key}-15T12:00:00`).toLocaleDateString("en-US", { month: "long", year: "numeric" }),
    entries: items,
  }));
}
function Choice({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) { return <Pressable accessibilityRole="radio" accessibilityState={{ checked: selected }} onPress={onPress} style={[styles.choice, selected && styles.choiceSelected]}><Text style={[styles.choiceText, selected && styles.choiceTextSelected]}>{label}</Text></Pressable>; }
function Button({ title, onPress, disabled }: { title: string; onPress: () => void; disabled?: boolean }) { return <Pressable disabled={disabled} onPress={onPress} accessibilityState={{ disabled: !!disabled }} style={[styles.button, disabled && { opacity: 0.55 }]}><Text style={styles.buttonText}>{title}</Text></Pressable>; }
const styles = StyleSheet.create({ root: { flex: 1, flexDirection: "row", backgroundColor: palette.paper }, main: { flex: 1, minWidth: 0 }, sidebar: { width: 248, backgroundColor: palette.rail, borderRightWidth: 1, borderRightColor: palette.line, paddingHorizontal: 20, paddingTop: 28, paddingBottom: 20 }, sideLabel: { color: palette.muted, fontSize: 10, fontWeight: "700", letterSpacing: 1.5, marginTop: 42, marginBottom: 12, paddingHorizontal: 10 }, sideItem: { minHeight: 46, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 12, borderRadius: 12, marginBottom: 4 }, sideItemActive: { backgroundColor: palette.wash }, sideText: { color: palette.muted, fontSize: 14, fontWeight: "600" }, sideTextActive: { color: palette.green }, sideCapture: { minHeight: 48, borderRadius: 13, backgroundColor: palette.green, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, marginBottom: 14 }, sidePrivacy: { color: palette.muted, fontSize: 11, textAlign: "center" }, topContext: { color: palette.muted, fontSize: 10, letterSpacing: 1.4, fontWeight: "700", flex: 1 }, bodyWide: { width: "100%", maxWidth: 1120, alignSelf: "center", paddingHorizontal: 44, paddingTop: 34, paddingBottom: 64 }, dark: { backgroundColor: "#1c211d" }, top: { minHeight: 70, borderBottomWidth: 1, borderBottomColor: palette.line, paddingHorizontal: 16, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }, brand: { flexDirection: "row", alignItems: "center", gap: 9 }, logo: { width: 34, height: 34, borderRadius: 10, backgroundColor: palette.green, alignItems: "center", justifyContent: "center" }, brandText: { color: palette.ink, fontSize: 24, fontWeight: "600", letterSpacing: -1, fontFamily: Platform.OS === "web" ? "Source Serif 4" : undefined }, topButton: { width: 42, height: 42, borderRadius: 14, borderColor: palette.line, borderWidth: 1, alignItems: "center", justifyContent: "center" }, body: { padding: 18, paddingBottom: 100, gap: 14 }, hero: { backgroundColor: palette.wash, borderRadius: 22, padding: 22, gap: 10 }, eyebrow: { color: palette.green, fontSize: 12, fontWeight: "700", letterSpacing: 1.4, textTransform: "uppercase" }, heroTitle: { color: palette.ink, fontSize: 34, lineHeight: 39, fontWeight: "600", letterSpacing: -1.2, fontFamily: Platform.OS === "web" ? "Source Serif 4" : undefined }, italic: { color: palette.green, fontStyle: "italic" }, heroCopy: { color: palette.muted, fontSize: 15, lineHeight: 22, maxWidth: 330 }, heading: { color: palette.ink, fontSize: 24, fontWeight: "600", marginTop: 8, fontFamily: Platform.OS === "web" ? "Source Serif 4" : undefined }, stats: { flexDirection: "row", gap: 8 }, sectionHeading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 8 }, link: { color: palette.green, fontWeight: "700" }, searchRow: { flexDirection: "row", gap: 8 }, filterToggle: { minHeight: 48, paddingHorizontal: 16, borderRadius: 12, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.panel, alignItems: "center", justifyContent: "center" }, filterToggleText: { color: palette.ink, fontWeight: "700" }, filterPanel: { gap: 8, padding: 12, borderRadius: 16, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.panel }, stat: { flex: 1, padding: 12, gap: 7 }, statNumber: { color: palette.ink, fontSize: 30, fontWeight: "600" }, muted: { color: palette.muted, fontSize: 14, lineHeight: 20 }, empty: { color: palette.muted, padding: 20, lineHeight: 22 }, month: { backgroundColor: "#294936", borderRadius: 18, padding: 20, gap: 9, marginTop: 4 }, monthTitle: { color: "#faf8ed", fontSize: 27, fontWeight: "600", lineHeight: 33, fontFamily: Platform.OS === "web" ? "Source Serif 4" : undefined }, lightCopy: { color: "#e0e8dc", fontSize: 14 }, reflection: { ...card, padding: 16, gap: 10 }, reflectionInput: { minHeight: 120, textAlignVertical: "top", padding: 12, color: palette.ink, backgroundColor: palette.paper, borderRadius: 12, borderWidth: 1, borderColor: palette.line }, monthGroupTitle: { color: palette.green, fontSize: 13, fontWeight: "700", letterSpacing: 1.1, textTransform: "uppercase", marginTop: 6 }, pageTitle: { color: palette.ink, fontSize: 42, fontWeight: "600", letterSpacing: -1.5, fontFamily: Platform.OS === "web" ? "Source Serif 4" : undefined }, search: { height: 48, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.panel, borderRadius: 13, paddingHorizontal: 14, color: palette.ink, marginTop: 8 }, filterTitle: { color: palette.ink, fontWeight: "700", marginTop: 4 }, filterRow: { flexDirection: "row", flexWrap: "wrap", gap: 7 }, choice: { borderWidth: 1, borderColor: palette.line, borderRadius: 20, paddingVertical: 8, paddingHorizontal: 12 }, choiceSelected: { backgroundColor: palette.wash, borderColor: palette.green }, choiceText: { color: palette.muted, fontSize: 12, fontWeight: "600" }, choiceTextSelected: { color: palette.green }, button: { minHeight: 46, borderRadius: 13, paddingHorizontal: 16, backgroundColor: palette.green, alignItems: "center", justifyContent: "center", marginTop: 8 }, buttonText: { color: "white", fontWeight: "700" }, footer: { color: palette.muted, marginTop: 16, fontSize: 12 }, capture: { position: "absolute", right: 20, bottom: 14, minHeight: 48, paddingHorizontal: 18, borderRadius: 26, backgroundColor: palette.green, flexDirection: "row", alignItems: "center", gap: 8, elevation: 3 }, captureText: { color: "white", fontWeight: "700" }, notice: { color: palette.green, padding: 10 }, center: { flex: 1, justifyContent: "center", alignItems: "center", gap: 12, backgroundColor: palette.paper } });
