import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { ArchiveEntry } from "@/types/entry";
import { palette } from "@/lib/theme";

export function EntryCard({ entry, onPress }: { entry: ArchiveEntry; onPress: () => void }) {
  const icon = entry.kind === "Achievement" ? "ribbon-outline" : entry.area === "Work" ? "briefcase-outline" : "leaf-outline";
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <View style={styles.icon}><Ionicons name={icon} size={20} color={palette.green} /></View>
      <View style={styles.copy}>
        <Text style={styles.title} numberOfLines={2}>{entry.title}</Text>
        <Text style={styles.meta}>{entry.area} · {entry.kind}{entry.status !== "Completed" ? ` · ${entry.status}` : ""}</Text>
      </View>
      <Text style={styles.date}>{entry.date.slice(5)}</Text>
    </Pressable>
  );
}
const styles = StyleSheet.create({
  row: { minHeight: 76, paddingHorizontal: 16, paddingVertical: 12, flexDirection: "row", alignItems: "center", gap: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: palette.line },
  pressed: { opacity: 0.65 },
  icon: { width: 40, height: 40, borderRadius: 12, backgroundColor: palette.wash, alignItems: "center", justifyContent: "center" },
  copy: { flex: 1, gap: 3 }, title: { color: palette.ink, fontWeight: "700", fontSize: 15 },
  meta: { color: palette.muted, fontSize: 12 }, date: { color: palette.muted, fontSize: 12 },
});
