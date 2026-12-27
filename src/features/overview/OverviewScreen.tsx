import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useRouter } from "expo-router";
import { AppShell } from "@/components/AppShell";
import { ArchiveStatus, EntryList } from "@/components/EntryList";
import { Button, Section, field } from "@/components/ui";
import { useArchive } from "@/hooks/useArchive";
import { useMonthlyReflection } from "@/hooks/useMonthlyReflection";
import { longDate, monthLabel, monthOf, todayKey } from "@/lib/dates";
import { card, palette, serif, text } from "@/lib/theme";

export function OverviewScreen() {
  const router = useRouter();
  const { entries, loading, error, refresh } = useArchive();
  const today = todayKey();
  const month = monthOf(today);
  const thisMonth = entries.filter(entry => monthOf(entry.date) === month).length;
  const showTimeline = (show: "all" | "inProgress" | "achievements") => router.navigate({ pathname: "/(tabs)/timeline", params: { show, request: String(Date.now()) } });
  const stats = [
    { label: "Entries", count: entries.length, show: "all" },
    { label: "In progress", count: entries.filter(entry => entry.status === "In progress").length, show: "inProgress" },
    { label: "Milestones", count: entries.filter(entry => entry.kind === "Achievement" && entry.status === "Completed").length, show: "achievements" },
  ] as const;
  return <AppShell screen="Overview">
    <View style={styles.hero}><Text style={text.eyebrow}>{longDate(today)}</Text><Text accessibilityRole="header" style={text.title}>Welcome to <Text style={{ color: palette.green, fontStyle: "italic" }}>Persona.</Text></Text><Text style={text.body}>A quiet space for the moments, goals, and little things that make up your life.</Text></View>
    <ArchiveStatus loading={loading} error={error} retry={() => void refresh()} />
    {!loading && !error && <>
      <Section title="At a glance"><View style={{ flexDirection: "row", gap: 8 }}>{stats.map(item => <Pressable key={item.label} accessibilityRole="button" accessibilityLabel={`${item.count} ${item.label}. Show in timeline`} onPress={() => showTimeline(item.show)} style={[card, styles.stat]}><Text style={styles.number}>{item.count}</Text><Text style={text.small}>{item.label}</Text></Pressable>)}</View></Section>
      <Section title="Recent entries"><EntryList entries={entries.slice(0, 4)} empty="Your archive is ready for its first moment." /><Button tone="plain" title="View timeline" onPress={() => showTimeline("all")} /></Section>
      <View style={styles.month}><Text style={[text.eyebrow, { color: palette.onDeepMuted }]}>{monthLabel(month)}</Text><Text style={styles.monthTitle}>{thisMonth} {thisMonth === 1 ? "entry" : "entries"} this month</Text><Button tone="plain" title="Open monthly plan" onPress={() => router.push("/monthly-plan")} /></View>
      <MonthlyReflection month={month} />
    </>}
  </AppShell>;
}

export function MonthlyReflection({ month }: { month: string }) {
  const reflection = useMonthlyReflection(month);
  const [saved, setSaved] = useState(false);
  return <Section title="Monthly reflection"><View style={[card, { padding: 16, gap: 10 }]}>
    {reflection.loading ? <ActivityIndicator color={palette.green} /> : <TextInput accessibilityLabel={`Reflection for ${monthLabel(month)}`} multiline textAlignVertical="top" value={reflection.note} onChangeText={value => { setSaved(false); reflection.setNote(value); }} placeholder="This month, I noticed…" placeholderTextColor={palette.muted} style={[field, { minHeight: 120, paddingTop: 12 }]} />}
    <Button title={reflection.saving ? "Saving…" : "Save reflection"} disabled={reflection.loading || reflection.saving || !reflection.changed} onPress={() => { void reflection.save().then(setSaved); }} />
    {saved && <Text accessibilityRole="alert" style={text.link}>Reflection saved on this device.</Text>}
    {!!reflection.error && <Text accessibilityRole="alert" style={text.error}>{reflection.error}</Text>}
  </View></Section>;
}
const styles = StyleSheet.create({
  hero: { backgroundColor: palette.wash, borderRadius: 22, padding: 22, gap: 10 },
  stat: { flex: 1, padding: 12, gap: 6 }, number: { color: palette.ink, fontSize: 30, fontWeight: "600", fontFamily: serif },
  month: { backgroundColor: palette.deep, borderRadius: 18, padding: 20, gap: 12, marginTop: 10, alignItems: "flex-start" },
  monthTitle: { color: palette.onDeep, fontSize: 27, fontWeight: "600", fontFamily: serif },
});
