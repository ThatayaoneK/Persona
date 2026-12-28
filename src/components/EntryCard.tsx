import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { kindNames, type ArchiveEntry } from "@/types/entry";
import { palette, themed } from "@/lib/theme";
import { shortDate } from "@/lib/dates";

export function EntryCard({ entry, onPress, last, date = entry.date }: { entry: ArchiveEntry; date?: string; onPress: () => void; last?: boolean }) {
  const icon = entry.kind === "Achievement" ? "ribbon-outline" : entry.area === "Work" ? "briefcase-outline" : "leaf-outline";
  // Nothing about an interest is planned. It is only something to be curious about.
  const status = entry.kind === "Interest" && entry.status === "Planned" ? "" : entry.status;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${entry.title}. ${entry.area}, ${kindNames[entry.kind]}, ${entry.project ? `${entry.project}, ` : ""}${status ? `${status}, ` : ""}${shortDate(date)}`} onPress={onPress} style={({ pressed }) => [styles.row, last && { borderBottomWidth: 0 }, pressed && styles.pressed]}>
      <View style={styles.icon}><Ionicons name={icon} size={20} color={palette.green} /></View>
      <View style={styles.copy}>
        <Text style={styles.title} numberOfLines={2}>{entry.title}</Text>
        <Text style={styles.meta}>{entry.area} · {kindNames[entry.kind]}{entry.project ? ` · ${entry.project}` : ""}{status && status !== "Completed" ? ` · ${status}` : ""}</Text>
      </View>
      <Text style={styles.date}>{shortDate(date)}</Text>
    </Pressable>
  );
}
const styles = themed(() => ({
  row: { minHeight: 76, paddingHorizontal: 16, paddingVertical: 12, flexDirection: "row", alignItems: "center", gap: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: palette.line },
  pressed: { opacity: 0.65 },
  icon: { width: 40, height: 40, borderRadius: 12, backgroundColor: palette.wash, alignItems: "center", justifyContent: "center" },
  copy: { flex: 1, gap: 3 }, title: { color: palette.ink, fontWeight: "700", fontSize: 15 },
  meta: { color: palette.muted, fontSize: 12 }, date: { color: palette.muted, fontSize: 12 },
}));
