import { Text, View } from "react-native";
import { AppShell } from "@/components/AppShell";
import { ArchiveStatus, EntryList } from "@/components/EntryList";
import { Section } from "@/components/ui";
import { useArchive } from "@/hooks/useArchive";
import { todayKey } from "@/lib/dates";
import { card, palette, serif, text } from "@/lib/theme";

export function WrappedScreen() {
  const { entries, loading, error, refresh } = useArchive();
  const year = todayKey().slice(0, 4);
  const annual = entries.filter(entry => entry.date.startsWith(year));
  const achievements = annual.filter(entry => entry.kind === "Achievement" && entry.status === "Completed");
  const stats = [["Moments", annual.length], ["Milestones", achievements.length], ["Reflections", annual.filter(entry => entry.kind === "Reflection").length]] as const;
  return <AppShell screen="Wrapped">
    <View style={{ backgroundColor: palette.deep, borderRadius: 18, padding: 20, gap: 9 }}><Text style={[text.eyebrow, { color: palette.onDeepMuted }]}>Your year in review</Text><Text accessibilityRole="header" style={[text.title, { color: palette.onDeep }]}>{year} Wrapped</Text><Text style={{ color: palette.onDeepMuted }}>A look at what you did, what you learned, and what mattered to you.</Text></View>
    <ArchiveStatus loading={loading} error={error} retry={() => void refresh()} />
    {!loading && !error && <>
      <View style={{ flexDirection: "row", gap: 8 }}>{stats.map(([label, count]) => <View key={label} style={[card, { flex: 1, padding: 12, gap: 6 }]}><Text style={{ color: palette.ink, fontSize: 30, fontWeight: "600", fontFamily: serif }}>{count}</Text><Text style={text.small}>{label}</Text></View>)}</View>
      <Section title="Milestones"><EntryList entries={achievements} empty={`No achievements recorded for ${year} yet.`} /></Section>
    </>}
  </AppShell>;
}
