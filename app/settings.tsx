import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useRouter } from "expo-router";
import { useBack } from "@/hooks/useBack";
import { Ionicons } from "@expo/vector-icons";
import { palette, serif } from "@/lib/theme";

export default function SettingsRoute() {
  const router = useRouter();
  const back = useBack();
  const { width } = useWindowDimensions();
  const wide = width >= 900;
  return <View style={styles.root}><ScrollView contentContainerStyle={[styles.content, wide && styles.wide]}>
    <Pressable accessibilityRole="button" onPress={back} style={styles.back}><Ionicons name="chevron-back" size={19} color={palette.green}/><Text style={styles.backText}>Back to archive</Text></Pressable>
    <Text style={styles.eyebrow}>PERSONA</Text><Text style={styles.title}>Settings</Text>
    <Text style={styles.intro}>Manage the foundations of your private archive.</Text>
    <Text style={styles.section}>Your data</Text>
    <View style={styles.card}>
      <SettingRow icon="lock-closed-outline" title="Privacy" detail="Your entries are stored locally on this device. No account, cloud sync or server backup is connected." />
      <SettingRow icon="server-outline" title="Storage" detail="Local SQLite archive. Removing the app or clearing its data may remove locally stored records." />
      <SettingRow icon="cloud-offline-outline" title="Sync and backup" detail="Not configured. Your archive is not currently synced between devices." last />
    </View>
    <Text style={styles.section}>Your experience</Text>
    <View style={styles.card}>
      <SettingRow icon="contrast-outline" title="Appearance" detail="The current interface uses the light Persona palette. A complete dark appearance is not yet available." />
      <Pressable accessibilityRole="button" onPress={() => router.push("/reminders")} style={styles.linkRow}>
        <View style={styles.icon}><Ionicons name="notifications-outline" size={19} color={palette.green}/></View>
        <View style={{ flex: 1, gap: 3 }}><Text style={styles.rowTitle}>Reminders</Text><Text style={styles.rowCopy}>Review reminder availability and settings.</Text></View>
        <Ionicons name="chevron-forward" size={18} color={palette.muted}/>
      </Pressable>
    </View>
    <Text style={styles.foot}>Persona is private by default. Features that are not connected are identified rather than simulated.</Text>
  </ScrollView></View>;
}

function SettingRow({ icon, title, detail, last }: { icon: keyof typeof Ionicons.glyphMap; title: string; detail: string; last?: boolean }) {
  return <View style={[styles.row, !last && styles.divider]}>
    <View style={styles.icon}><Ionicons name={icon} size={19} color={palette.green}/></View>
    <View style={{ flex: 1, gap: 4 }}><Text style={styles.rowTitle}>{title}</Text><Text style={styles.rowCopy}>{detail}</Text></View>
  </View>;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.paper }, content: { padding: 20, gap: 14, paddingBottom: 48 },
  wide: { maxWidth: 900, width: "100%", alignSelf: "center", paddingHorizontal: 36, paddingTop: 32, paddingBottom: 64 },
  back: { minHeight: 42, flexDirection: "row", alignItems: "center", gap: 6 }, backText: { color: palette.green, fontWeight: "700" },
  eyebrow: { color: palette.green, fontSize: 12, fontWeight: "700", letterSpacing: 1.4, marginTop: 8 },
  title: { color: palette.ink, fontSize: 38, lineHeight: 44, fontWeight: "600", letterSpacing: -1, fontFamily: serif },
  intro: { color: palette.muted, fontSize: 14, lineHeight: 22 }, section: { color: palette.ink, fontSize: 20, fontWeight: "600", marginTop: 12, fontFamily: serif },
  card: { borderWidth: 1, borderColor: palette.line, borderRadius: 18, backgroundColor: palette.panel, paddingHorizontal: 16 },
  row: { flexDirection: "row", gap: 12, paddingVertical: 16 }, divider: { borderBottomWidth: 1, borderBottomColor: palette.line },
  icon: { width: 36, height: 36, borderRadius: 11, backgroundColor: palette.wash, alignItems: "center", justifyContent: "center" },
  rowTitle: { color: palette.ink, fontWeight: "700", fontSize: 14 }, rowCopy: { color: palette.muted, fontSize: 12, lineHeight: 18 },
  linkRow: { minHeight: 68, flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12 },
  foot: { color: palette.muted, fontSize: 12, lineHeight: 18, marginTop: 8 },
});
