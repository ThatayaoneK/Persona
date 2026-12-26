import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { palette } from "@/lib/theme";

export default function RemindersRoute() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const wide = width >= 900;
  return <View style={styles.root}><ScrollView contentContainerStyle={[styles.content, wide && styles.wide]}>
    <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.back}><Ionicons name="chevron-back" size={19} color={palette.green}/><Text style={styles.backText}>Back to settings</Text></Pressable>
    <Text style={styles.eyebrow}>YOUR EXPERIENCE</Text><Text style={styles.title}>Reminders</Text>
    <Text style={styles.intro}>Gentle prompts can help you return to your archive when you choose. They should never turn your life into a list of overdue tasks.</Text>
    <View style={styles.card}>
      <View style={styles.statusIcon}><Ionicons name="notifications-off-outline" size={24} color={palette.green}/></View>
      <Text style={styles.cardTitle}>Reminders are not active yet</Text>
      <Text style={styles.copy}>Persona currently does not schedule or send notifications. No reminder permissions have been requested and no reminder schedule is saved.</Text>
    </View>
    <Text style={styles.section}>Planned reminder areas</Text>
    <View style={styles.list}>
      <ReminderRow icon="calendar-outline" title="Monthly planning" detail="A prompt to make space for intentions at the start of a month."/>
      <ReminderRow icon="book-outline" title="Monthly reflection" detail="A quiet invitation to look back on what mattered."/>
      <ReminderRow icon="leaf-outline" title="Return to your archive" detail="An optional check-in, without streaks or overdue pressure." last/>
    </View>
    <Text style={styles.foot}>These are design intentions, not working notification controls. Reminder scheduling will be added only with clear timing choices and explicit permission.</Text>
  </ScrollView></View>;
}
function ReminderRow({ icon, title, detail, last }: { icon: keyof typeof Ionicons.glyphMap; title: string; detail: string; last?: boolean }) {
  return <View style={[styles.item, !last && styles.divider]}><View style={styles.smallIcon}><Ionicons name={icon} size={18} color={palette.green}/></View><View style={{ flex: 1, gap: 3 }}><Text style={styles.itemTitle}>{title}</Text><Text style={styles.copy}>{detail}</Text></View></View>;
}
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.paper }, content: { padding: 20, gap: 14, paddingBottom: 48 },
  wide: { maxWidth: 900, width: "100%", alignSelf: "center", paddingHorizontal: 36, paddingTop: 32, paddingBottom: 64 },
  back: { minHeight: 42, flexDirection: "row", alignItems: "center", gap: 6 }, backText: { color: palette.green, fontWeight: "700" },
  eyebrow: { color: palette.green, fontSize: 12, fontWeight: "700", letterSpacing: 1.4, marginTop: 8 },
  title: { color: palette.ink, fontSize: 38, lineHeight: 44, fontWeight: "600", letterSpacing: -1, fontFamily: "Source Serif 4" },
  intro: { color: palette.muted, fontSize: 14, lineHeight: 22 },
  card: { borderWidth: 1, borderColor: palette.line, borderRadius: 18, backgroundColor: palette.wash, padding: 22, gap: 10, marginTop: 8 },
  statusIcon: { width: 46, height: 46, borderRadius: 14, backgroundColor: palette.panel, alignItems: "center", justifyContent: "center" },
  cardTitle: { color: palette.ink, fontSize: 22, fontWeight: "600", fontFamily: "Source Serif 4" },
  copy: { color: palette.muted, fontSize: 12, lineHeight: 19 },
  section: { color: palette.ink, fontSize: 20, fontWeight: "600", marginTop: 10, fontFamily: "Source Serif 4" },
  list: { borderWidth: 1, borderColor: palette.line, borderRadius: 18, backgroundColor: palette.panel, paddingHorizontal: 16 },
  item: { flexDirection: "row", gap: 12, paddingVertical: 16 }, divider: { borderBottomWidth: 1, borderBottomColor: palette.line },
  smallIcon: { width: 34, height: 34, borderRadius: 10, backgroundColor: palette.wash, alignItems: "center", justifyContent: "center" },
  itemTitle: { color: palette.ink, fontSize: 14, fontWeight: "700" },
  foot: { color: palette.muted, fontSize: 12, lineHeight: 18, marginTop: 8 },
});
