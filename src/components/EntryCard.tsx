import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { kindOf, statusNames, type ArchiveEntry, type KeptFile } from "@/types/entry";
import { palette, themed } from "@/lib/theme";
import { shortDate } from "@/lib/dates";
import { hovered } from "@/lib/web";

/** What a screen already says for the whole list, so its rows need not repeat it. */
export type RowSettings = { hideArea?: boolean; hideProject?: boolean };
const marks = [
  { icon: "image-outline", one: "photo", has: (file: KeptFile) => file.mimeType.startsWith("image/") },
  { icon: "attach", one: "file", has: (file: KeptFile) => !!file.name && !file.mimeType.startsWith("image/") },
  { icon: "mic-outline", one: "recording", has: (file: KeptFile) => !file.name },
] as const;

export function EntryCard({ entry, files = [], onPress, last, date = entry.date, hideArea, hideProject }: RowSettings & { entry: ArchiveEntry; files?: KeptFile[]; date?: string; onPress: () => void; last?: boolean }) {
  const icon = entry.extra.milestone ? "flag" : entry.extra.unsorted ? "ellipse-outline" : entry.kind === "Achievement" ? "ribbon-outline" : entry.area === "Work" ? "briefcase-outline" : "leaf-outline";
  // Nothing about an interest is planned. It is only something to be curious about.
  const status = entry.kind === "Interest" && entry.status === "Planned" ? "" : statusNames[entry.status];
  const kept = marks.filter(mark => files.some(mark.has));
  const meta = [entry.extra.milestone && "Milestone", !hideArea && entry.area, kindOf(entry), !hideProject && entry.project, entry.status !== "Completed" && status].filter(Boolean).join(" · ");
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${entry.title}. ${entry.extra.milestone ? "Milestone, " : ""}${entry.area}, ${kindOf(entry)}, ${entry.project ? `${entry.project}, ` : ""}${status ? `${status}, ` : ""}${kept.map(mark => `has a ${mark.one}, `).join("")}${shortDate(date)}`} onPress={onPress} style={state => [styles.row, last && { borderBottomWidth: 0 }, hovered(state) && { backgroundColor: palette.rail }, state.pressed && styles.pressed]}>
      <View style={styles.icon}><Ionicons name={icon} size={20} color={palette.green} /></View>
      <View style={styles.copy}>
        <Text style={styles.title} numberOfLines={2}>{entry.title}</Text>
        <Text style={styles.meta}>{meta}</Text>
      </View>
      <View style={styles.side}><Text style={styles.date}>{shortDate(date)}</Text>{kept.length > 0 && <View style={{ flexDirection: "row", gap: 6 }}>{kept.map(mark => <Ionicons key={mark.icon} name={mark.icon} size={15} color={palette.muted} />)}</View>}</View>
    </Pressable>
  );
}
const styles = themed(() => ({
  row: { minHeight: 76, paddingHorizontal: 16, paddingVertical: 12, flexDirection: "row", alignItems: "center", gap: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: palette.line },
  pressed: { opacity: 0.65 },
  icon: { width: 40, height: 40, borderRadius: 12, backgroundColor: palette.wash, alignItems: "center", justifyContent: "center" },
  copy: { flex: 1, gap: 3 }, side: { alignItems: "flex-end", gap: 5 }, title: { color: palette.ink, fontWeight: "700", fontSize: 15 },
  meta: { color: palette.muted, fontSize: 12 }, date: { color: palette.muted, fontSize: 12 },
}));
