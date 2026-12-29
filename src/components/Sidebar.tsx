import { Pressable, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useMenu, type Place } from "@/hooks/useMenu";
import { base, palette, serif, text, themed } from "@/lib/theme";
import { onWeb } from "@/lib/web";
import type { Workspace } from "@/types/entry";

export function Brand({ onPress }: { onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel="Persona. Go to Overview" onPress={onPress} style={styles.brand}>
    <View style={styles.logo}><Ionicons name="leaf-outline" size={19} color="white" /></View><Text style={styles.brandText}>Persona.</Text>
  </Pressable>;
}

/** The menu beside every screen of the app on a large tablet. A browser on a computer has the menu of Site.tsx instead. `current` is the screen in view, and `writing` leaves out Capture while an entry is being written. */
export function Sidebar({ current, area = "Personal", writing }: { current?: string; area?: Workspace; writing?: boolean }) {
  const router = useRouter();
  const menu = useMenu(current);
  const item = (label: Place) => { const place = menu.items.find(found => found.label === label); return place && <Item key={label} label={label} icon={place.icon} current={current === label} onPress={() => menu.open(label)} />; };
  return <View role="navigation" aria-label="Main" style={styles.sidebar}>
    <Brand onPress={() => menu.open("Overview")} />
    <Text style={styles.sideLabel}>YOUR ARCHIVE</Text>
    {(["Overview", "Personal", "Work", "Timeline", "Wrapped", "Monthly plan", "Life threads", "Growth map"] as const).map(item)}
    <View style={{ flex: 1 }} />
    {menu.asking && <View accessibilityRole="alert" style={[base.card, { padding: 12, gap: 8 }]}>
      <Text style={text.label}>Leave without saving?</Text><Text style={text.small}>What you have not saved here will be lost.</Text>
      <Pressable accessibilityRole="button" onPress={() => menu.answer(true)} style={styles.answer}><Text style={[text.link, { color: palette.danger }]}>Leave</Text></Pressable>
      <Pressable accessibilityRole="button" onPress={() => menu.answer(false)} style={styles.answer}><Text style={text.link}>Stay here</Text></Pressable>
    </View>}
    {item("Settings")}
    {!writing && <Pressable accessibilityRole="button" accessibilityLabel="Capture a moment" onPress={() => router.push({ pathname: "/entry/[id]", params: { id: "new", area } })} style={styles.sideCapture}><Ionicons name="add" size={19} color="white" /><Text style={styles.captureText}>Capture a moment</Text></Pressable>}
  </View>;
}
function Item({ label, icon, current, onPress }: { label: string; icon: keyof typeof Ionicons.glyphMap; current: boolean; onPress: () => void }) {
  const color = current ? palette.green : palette.muted;
  return <Pressable accessibilityRole="button" accessibilityLabel={label} {...onWeb({ "aria-current": current ? "page" : undefined })} onPress={onPress} style={[styles.sideItem, current && { backgroundColor: palette.wash }]}>
    <Ionicons name={icon} size={18} color={color} /><Text style={[styles.sideText, { color }]}>{label}</Text>
  </Pressable>;
}

const styles = themed(() => ({
  sidebar: { width: 248, backgroundColor: palette.rail, borderRightWidth: 1, borderRightColor: palette.line, paddingHorizontal: 20, paddingTop: 28, paddingBottom: 24 },
  sideLabel: { color: palette.muted, fontSize: 11, fontWeight: "700", letterSpacing: 1.5, marginTop: 42, marginBottom: 12, paddingHorizontal: 10 },
  sideItem: { minHeight: 46, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 12, borderRadius: 12, marginBottom: 4 },
  sideText: { fontSize: 14, fontWeight: "600" },
  sideCapture: { minHeight: 48, borderRadius: 13, backgroundColor: palette.fill, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, marginTop: 6 },
  captureText: { color: "white", fontWeight: "700" },
  answer: { minHeight: 36, justifyContent: "center" },
  brand: { flexDirection: "row", alignItems: "center", gap: 9, minHeight: 44 },
  logo: { width: 34, height: 34, borderRadius: 10, backgroundColor: palette.fill, alignItems: "center", justifyContent: "center" },
  brandText: { color: palette.ink, fontSize: 24, fontWeight: "600", letterSpacing: -1, fontFamily: serif },
}));
