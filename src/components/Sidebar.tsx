import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useWrappedYears } from "@/features/wrapped/WrappedYears";
import { base, palette, serif, text, themed } from "@/lib/theme";
import { hasUnsaved } from "@/lib/unsaved";
import { onWeb } from "@/lib/web";
import type { Workspace } from "@/types/entry";

const destinations = [
  { label: "Overview", route: "/(tabs)", icon: "grid-outline" }, { label: "Personal", route: "/(tabs)/personal", icon: "heart-outline" },
  { label: "Work", route: "/(tabs)/work", icon: "briefcase-outline" }, { label: "Timeline", route: "/(tabs)/timeline", icon: "time-outline" },
  { label: "Wrapped", route: "/(tabs)/wrapped", icon: "sparkles-outline" },
] as const;

export function Brand({ onPress }: { onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel="Persona. Go to Overview" onPress={onPress} style={styles.brand}>
    <View style={styles.logo}><Ionicons name="leaf-outline" size={19} color="white" /></View><Text style={styles.brandText}>Persona.</Text>
  </Pressable>;
}

/** The menu beside every screen on a computer. `current` is the screen in view, and `writing` leaves out Capture while an entry is being written. */
export function Sidebar({ current, area = "Personal", writing }: { current?: string; area?: Workspace; writing?: boolean }) {
  const router = useRouter();
  const hasWrapped = useWrappedYears().length > 0;
  const [asking, setAsking] = useState<{ go: () => void }>();
  const leave = (go: () => void) => { if (hasUnsaved()) setAsking({ go }); else go(); };
  const onMain = destinations.some(item => item.label === current);
  // From a page on top of the main screens, this closes the page instead of opening the main screens a second time.
  const open = (route: typeof destinations[number]["route"]) => leave(() => { if (onMain) router.navigate(route); else if (router.canDismiss()) { router.dismissAll(); router.navigate(route); } else router.replace(route); });
  return <View role="navigation" aria-label="Main" style={styles.sidebar}>
    <Brand onPress={() => open("/(tabs)")} />
    <Text style={styles.sideLabel}>YOUR ARCHIVE</Text>
    {destinations.filter(item => hasWrapped || item.label !== "Wrapped").map(item => <Item key={item.label} label={item.label} icon={item.icon} current={current === item.label} onPress={() => open(item.route)} />)}
    <Item label="Monthly plan" icon="calendar-outline" current={current === "Monthly plan"} onPress={() => { if (current !== "Monthly plan") leave(() => router.push("/monthly-plan")); }} />
    <Item label="Life threads" icon="git-commit-outline" current={current === "Life threads"} onPress={() => { if (current !== "Life threads") leave(() => router.push("/threads")); }} />
    <Item label="Growth map" icon="leaf-outline" current={current === "Growth map"} onPress={() => { if (current !== "Growth map") leave(() => router.push("/growth")); }} />
    <View style={{ flex: 1 }} />
    {asking && <View accessibilityRole="alert" style={[base.card, { padding: 12, gap: 8 }]}>
      <Text style={text.label}>Leave without saving?</Text><Text style={text.small}>What you have not saved here will be lost.</Text>
      <Pressable accessibilityRole="button" onPress={() => { setAsking(undefined); asking.go(); }} style={styles.answer}><Text style={[text.link, { color: palette.danger }]}>Leave</Text></Pressable>
      <Pressable accessibilityRole="button" onPress={() => setAsking(undefined)} style={styles.answer}><Text style={text.link}>Stay here</Text></Pressable>
    </View>}
    <Item label="Settings" icon="settings-outline" current={current === "Settings"} onPress={() => { if (current !== "Settings") leave(() => router.push("/settings")); }} />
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
