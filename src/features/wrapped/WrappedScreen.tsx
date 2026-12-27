import { useState } from "react";
import { Text, View } from "react-native";
import { useRouter } from "expo-router";
import { AppShell } from "@/components/AppShell";
import { ArchiveStatus, EntryList } from "@/components/EntryList";
import { Button, Choices, Section } from "@/components/ui";
import { buildReport, yearsWithRecords } from "@/features/wrapped/report";
import { useArchive } from "@/hooks/useArchive";
import { monthLabel, todayKey } from "@/lib/dates";
import { base, palette, serif, text, themed } from "@/lib/theme";

export function WrappedScreen() {
  const router = useRouter();
  const { entries, reflections, loading, error, refresh } = useArchive();
  const currentYear = todayKey().slice(0, 4);
  const [chosenYear, setYear] = useState(currentYear);
  const years = yearsWithRecords(entries, reflections, currentYear);
  const year = years.includes(chosenYear) ? chosenYear : currentYear;
  const report = buildReport(entries, reflections, year);
  const count = (id: string) => report.sections.find(section => section.id === id)?.entries.length ?? 0;
  const stats = [["Moments", report.entries.length], ["Achievements", count("achievements")], ["Reflections", count("reflections") + report.reflections.length]] as const;
  const busiest = Math.max(1, ...report.months.map(item => item.count));
  const empty = !report.entries.length && !report.reflections.length;
  return <AppShell screen="Wrapped">
    <View style={styles.hero}><Text style={[text.eyebrow, { color: palette.onDeepMuted }]}>{year === currentYear ? "Your year so far" : "Your year in review"}</Text><Text accessibilityRole="header" style={[text.title, { color: palette.onDeep }]}>{year} Wrapped</Text><Text style={{ color: palette.onDeepMuted }}>A look at what you did, what you learned, and what mattered to you.</Text></View>
    <ArchiveStatus loading={loading} error={error} retry={() => void refresh()} />
    {!loading && !error && <>
      {years.length > 1 && <Choices label="Year" values={years} selected={year} onSelect={setYear} />}
      {empty ? <View style={[base.card, { padding: 20 }]}><Text style={text.body}>Nothing was captured for {year} yet. Your review builds itself from what you keep.</Text></View> : <>
        <View style={{ flexDirection: "row", gap: 8 }}>{stats.map(([label, value]) => <View key={label} style={[base.card, { flex: 1, padding: 12, gap: 6 }]}><Text style={styles.number}>{value}</Text><Text style={text.small}>{label}</Text></View>)}</View>
        <Section title="Month by month"><View style={[base.card, { padding: 16, gap: 8 }]}>{report.months.filter(item => item.month <= todayKey().slice(0, 7)).map(item => <View key={item.month} accessible accessibilityLabel={`${monthLabel(item.month)}: ${item.count} ${item.count === 1 ? "entry" : "entries"}`} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Text style={[text.small, { width: 34 }]}>{monthLabel(item.month).slice(0, 3)}</Text>
          <View style={{ flex: 1, height: 10 }}><View style={{ height: 10, borderRadius: 4, backgroundColor: palette.fill, width: `${(item.count / busiest) * 100}%` }} /></View>
          <Text style={[text.small, { width: 26, textAlign: "right" }]}>{item.count}</Text>
        </View>)}</View></Section>
        {report.sections.map(section => <Section key={section.id} title={section.title}><EntryList entries={section.entries} empty="" /></Section>)}
        {report.reflections.length > 0 && <Section title="Monthly reflections"><View style={[base.card, { padding: 16, gap: 14 }]}>{report.reflections.map(item => <View key={item.month} style={{ gap: 4 }}><Text style={text.label}>{monthLabel(item.month)}</Text><Text style={text.body}>{item.note}</Text></View>)}</View></Section>}
        <Button icon="share-outline" title="Choose what to share" onPress={() => router.push({ pathname: "/share-wrapped", params: { year } })} />
      </>}
    </>}
  </AppShell>;
}
const styles = themed(() => ({
  hero: { backgroundColor: palette.deep, borderRadius: 18, padding: 20, gap: 9 },
  number: { color: palette.ink, fontSize: 30, fontWeight: "600", fontFamily: serif },
}));
