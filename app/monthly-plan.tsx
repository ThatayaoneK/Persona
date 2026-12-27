import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useRouter } from "expo-router";
import { useBack } from "@/hooks/useBack";
import { Ionicons } from "@expo/vector-icons";
import { useArchive } from "@/hooks/useArchive";
import { EntryCard } from "@/components/EntryCard";
import { palette, serif } from "@/lib/theme";
import type { ArchiveEntry } from "@/types/entry";

const month = new Date().toLocaleDateString("en-US", { month: "long", year: "numeric" });

export default function MonthlyPlanRoute() {
  const router = useRouter();
  const back = useBack();
  const { width } = useWindowDimensions();
  const wide = width >= 900;
  const { entries, loading, error, refresh } = useArchive();
  const planned = entries.filter(entry =>
    (entry.kind === "Intention" || entry.kind === "Commitment") &&
    (entry.status === "Planned" || entry.status === "In progress" || entry.status === "Paused")
  );
  const openEntry = (entry?: ArchiveEntry) => router.push({
    pathname: "/entry/[id]",
    params: { id: entry?.id ?? "new", area: entry?.area ?? "Personal", kind: entry?.kind ?? "Intention" },
  });

  return <View style={styles.root}>
    <ScrollView contentContainerStyle={[styles.content, wide && styles.contentWide]}>
      <Pressable accessibilityRole="button" onPress={back} style={styles.back}>
        <Ionicons name="chevron-back" size={19} color={palette.green} />
        <Text style={styles.backText}>Back to archive</Text>
      </Pressable>
      <Text style={styles.eyebrow}>{month}</Text>
      <Text style={styles.title}>Monthly plan</Text>
      <Text style={styles.copy}>A place to revisit what you intend to make space for. These are intentions and commitments already saved in your archive—not deadlines or tasks.</Text>
      <View style={styles.summary}>
        <Text style={styles.count}>{planned.length}</Text>
        <View style={{ flex: 1 }}>
          <Text style={styles.summaryTitle}>Things in view</Text>
          <Text style={styles.summaryCopy}>Planned, in-progress or paused intentions and commitments.</Text>
        </View>
      </View>
      {!!error && <View style={styles.panel}><Text style={styles.copy}>{error}</Text><Action title="Retry" onPress={() => { void refresh().catch(() => undefined); }} /></View>}
      {loading ? <ActivityIndicator color={palette.green} /> : planned.length ? <View style={styles.panel}>
        {planned.map(entry => <EntryCard key={entry.id} entry={entry} onPress={() => openEntry(entry)} />)}
      </View> : <View style={styles.panel}>
        <Text style={styles.emptyTitle}>Nothing planned here yet</Text>
        <Text style={styles.copy}>Capture an intention or commitment when something feels worth making room for. Interests can stay interests; they do not need to become plans.</Text>
      </View>}
      <Action title="Add an intention" onPress={() => openEntry()} />
      <Text style={styles.footnote}>Your entries are stored on this device. Monthly planning does not currently assign dates, send reminders or sync to an account.</Text>
    </ScrollView>
  </View>;
}

function Action({ title, onPress }: { title: string; onPress: () => void }) {
  return <Pressable accessibilityRole="button" onPress={onPress} style={styles.action}><Text style={styles.actionText}>{title}</Text></Pressable>;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.paper },
  content: { width: "100%", padding: 20, gap: 14, paddingBottom: 48 },
  contentWide: { maxWidth: 900, alignSelf: "center", paddingHorizontal: 36, paddingTop: 32, paddingBottom: 64 },
  back: { minHeight: 42, flexDirection: "row", alignItems: "center", gap: 6 },
  backText: { color: palette.green, fontWeight: "700" },
  eyebrow: { color: palette.green, fontSize: 12, fontWeight: "700", letterSpacing: 1.3, textTransform: "uppercase", marginTop: 8 },
  title: { color: palette.ink, fontSize: 38, lineHeight: 44, fontWeight: "600", letterSpacing: -1, fontFamily: serif },
  copy: { color: palette.muted, fontSize: 14, lineHeight: 22 },
  summary: { flexDirection: "row", alignItems: "center", gap: 16, padding: 18, borderRadius: 18, backgroundColor: palette.wash },
  count: { color: palette.green, fontSize: 38, fontWeight: "600" },
  summaryTitle: { color: palette.ink, fontWeight: "700", fontSize: 15 },
  summaryCopy: { color: palette.muted, fontSize: 12, lineHeight: 18, marginTop: 3 },
  panel: { borderWidth: 1, borderColor: palette.line, borderRadius: 18, backgroundColor: palette.panel, padding: 16, gap: 8 },
  emptyTitle: { color: palette.ink, fontSize: 22, fontWeight: "600", fontFamily: serif },
  action: { minHeight: 48, borderRadius: 13, backgroundColor: palette.green, alignItems: "center", justifyContent: "center", paddingHorizontal: 16 },
  actionText: { color: "white", fontWeight: "700" },
  footnote: { color: palette.muted, fontSize: 12, lineHeight: 18, marginTop: 6 },
});
