import { useMemo, useState } from "react";
import { Text, View } from "react-native";
import { useRouter } from "expo-router";
import { AppShell } from "@/components/AppShell";
import { ArchiveStatus } from "@/components/EntryList";
import { Button, Choices } from "@/components/ui";
import { buildReport } from "@/features/wrapped/report";
import { ReportView } from "@/features/wrapped/ReportView";
import { useWrappedYears } from "@/features/wrapped/WrappedYears";
import { useArchive } from "@/hooks/useArchive";
import { todayKey } from "@/lib/dates";
import { base, palette, text, themed } from "@/lib/theme";

/** A finished year, looked back on. A year that is still going has no Wrapped yet. */
export function WrappedScreen() {
  const router = useRouter();
  const { entries, reflections, loading, error, refresh } = useArchive();
  const years = useWrappedYears();
  const [chosen, setChosen] = useState("");
  const year = years.includes(chosen) ? chosen : years[0];
  const report = useMemo(() => year ? buildReport(entries, reflections, year) : null, [entries, reflections, year]);
  const current = Number(todayKey().slice(0, 4));
  return <AppShell screen="Wrapped">
    <View style={styles.hero}>
      <View aria-hidden pointerEvents="none" style={styles.orbits}>{[62, 92, 122, 152, 182, 212].map(size => <View key={size} style={[styles.orbit, { width: size, height: size, borderRadius: size / 2, left: 106 - size / 2, top: 106 - size / 2 }]} />)}</View>
      <Text style={[text.eyebrow, { color: palette.onDeepMuted }]}>Your year in review</Text>
      <Text accessibilityRole="header" style={[text.title, styles.year]}>{year ? `${year} ` : ""}<Text style={{ fontStyle: "italic" }}>Wrapped</Text></Text>
      <Text style={styles.intro}>{year ? "A look at what you did, what you learned, and what mattered to you." : `Your ${current} Wrapped opens on January 1, ${current + 1}. Until then, keep capturing.`}</Text>
      {!!report && !loading && !error && <View style={{ alignSelf: "flex-start", marginTop: 6 }}><Button tone="plain" icon="share-outline" title="Choose what to share" onPress={() => router.push({ pathname: "/share-wrapped", params: { period: year } })} /></View>}
    </View>
    <ArchiveStatus loading={loading} error={error} retry={() => void refresh()} />
    {!loading && !error && <>
      {years.length > 1 && <Choices label="Year" values={years} selected={year} onSelect={setChosen} />}
      {report ? <ReportView report={report} /> : <View style={[base.card, { padding: 20, gap: 12, alignItems: "flex-start" }]}><Text style={text.body}>You can already look back on single months and quarters.</Text><Button tone="plain" title="See this month so far" onPress={() => router.push("/review")} /></View>}
    </>}
  </AppShell>;
}
const styles = themed(() => ({
  hero: { backgroundColor: palette.deep, borderRadius: 22, padding: 24, paddingVertical: 32, gap: 10, overflow: "hidden" },
  orbits: { position: "absolute", right: -50, top: -50, width: 212, height: 212, opacity: 0.35 },
  orbit: { position: "absolute", borderWidth: 1, borderColor: "#b2c4a7" },
  year: { color: palette.onDeep, fontSize: 46, lineHeight: 52 },
  intro: { color: palette.onDeepMuted, fontSize: 15, lineHeight: 22, maxWidth: 420 },
}));
