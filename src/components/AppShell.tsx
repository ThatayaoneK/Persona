import type { PropsWithChildren } from "react";
import { Pressable, ScrollView, Text, View, useWindowDimensions } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { IconButton, usePageTitle } from "@/components/ui";
import { useSync } from "@/features/sync/SyncProvider";
import { useWrappedYears } from "@/features/wrapped/WrappedYears";
import { WIDE, palette, serif, themed } from "@/lib/theme";
import { onWeb } from "@/lib/web";
import type { Workspace } from "@/types/entry";

export type ScreenName = "Overview" | "Personal" | "Work" | "Timeline" | "Wrapped";
const destinations = [
  { label: "Overview", route: "/(tabs)", icon: "grid-outline" }, { label: "Personal", route: "/(tabs)/personal", icon: "heart-outline" },
  { label: "Work", route: "/(tabs)/work", icon: "briefcase-outline" }, { label: "Timeline", route: "/(tabs)/timeline", icon: "time-outline" },
  { label: "Wrapped", route: "/(tabs)/wrapped", icon: "sparkles-outline" },
] as const;

/** Header, desktop sidebar and Capture button shared by the five main screens. */
export function AppShell({ screen, children }: PropsWithChildren<{ screen: ScreenName }>) {
  usePageTitle(screen === "Overview" ? "Persona" : screen);
  const router = useRouter();
  const { email, state, counts } = useSync();
  const hasWrapped = useWrappedYears().length > 0;
  const wide = useWindowDimensions().width >= WIDE;
  const area: Workspace = screen === "Work" ? "Work" : "Personal";
  const capture = () => router.push({ pathname: "/entry/[id]", params: { id: "new", area } });
  const brand = <Pressable accessibilityRole="button" accessibilityLabel="Persona. Go to Overview" onPress={() => router.navigate("/(tabs)")} style={styles.brand}>
    <View style={styles.logo}><Ionicons name="leaf-outline" size={19} color="white" /></View><Text style={styles.brandText}>Persona.</Text>
  </Pressable>;
  return <View style={styles.root}>
    {wide && <View role="navigation" aria-label="Main" style={styles.sidebar}>
      {brand}
      <Text style={styles.sideLabel}>YOUR ARCHIVE</Text>
      {destinations.filter(item => hasWrapped || item.label !== "Wrapped").map(item => <Pressable key={item.label} accessibilityRole="button" accessibilityLabel={item.label} {...onWeb({ "aria-current": screen === item.label ? "page" : undefined })} onPress={() => router.navigate(item.route)} style={[styles.sideItem, screen === item.label && { backgroundColor: palette.wash }]}>
        <Ionicons name={item.icon} size={18} color={screen === item.label ? palette.green : palette.muted} /><Text style={[styles.sideText, screen === item.label && { color: palette.green }]}>{item.label}</Text>
      </Pressable>)}
      <View style={{ flex: 1 }} />
      <Pressable accessibilityRole="button" accessibilityLabel="Settings" onPress={() => router.push("/settings")} style={styles.sideItem}><Ionicons name="settings-outline" size={18} color={palette.muted} /><Text style={styles.sideText}>Settings</Text></Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Capture a moment" onPress={capture} style={styles.sideCapture}><Ionicons name="add" size={19} color="white" /><Text style={styles.captureText}>Capture a moment</Text></Pressable>
    </View>}
    <View style={{ flex: 1, minWidth: 0 }}>
      {!wide && <View role="banner" style={styles.top}>{brand}<IconButton icon="settings-outline" label="Open settings" onPress={() => router.push("/settings")} /></View>}
      <ScrollView role="main" aria-label={screen} contentContainerStyle={[styles.body, wide && styles.bodyWide]} keyboardShouldPersistTaps="handled">
        {!!email && !!counts.conflicts && <Pressable accessibilityRole="button" onPress={() => router.push("/sync-review")} style={styles.notice}><Ionicons name="git-compare-outline" size={18} color={palette.green} /><Text style={[styles.sideText, { flex: 1, color: palette.ink }]}>{counts.conflicts === 1 ? "A record was" : `${counts.conflicts} records were`} changed on two devices. Choose which version to keep.</Text></Pressable>}
        {children}
        <Text style={styles.footer}>Private by default · {email ? state : "Stored on this device"}</Text>
      </ScrollView>
      {!wide && <Pressable accessibilityRole="button" accessibilityLabel="Capture" onPress={capture} style={styles.capture}><Ionicons name="add" size={20} color="white" /><Text style={styles.captureText}>Capture</Text></Pressable>}
    </View>
  </View>;
}

const styles = themed(() => ({
  root: { flex: 1, flexDirection: "row", backgroundColor: palette.paper },
  sidebar: { width: 248, backgroundColor: palette.rail, borderRightWidth: 1, borderRightColor: palette.line, paddingHorizontal: 20, paddingTop: 28, paddingBottom: 24 },
  sideLabel: { color: palette.muted, fontSize: 11, fontWeight: "700", letterSpacing: 1.5, marginTop: 42, marginBottom: 12, paddingHorizontal: 10 },
  sideItem: { minHeight: 46, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 12, borderRadius: 12, marginBottom: 4 },
  sideText: { color: palette.muted, fontSize: 14, fontWeight: "600" },
  sideCapture: { minHeight: 48, borderRadius: 13, backgroundColor: palette.fill, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, marginTop: 6 },
  top: { minHeight: 66, borderBottomWidth: 1, borderBottomColor: palette.line, paddingHorizontal: 16, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  brand: { flexDirection: "row", alignItems: "center", gap: 9, minHeight: 44 },
  logo: { width: 34, height: 34, borderRadius: 10, backgroundColor: palette.fill, alignItems: "center", justifyContent: "center" },
  brandText: { color: palette.ink, fontSize: 24, fontWeight: "600", letterSpacing: -1, fontFamily: serif },
  body: { padding: 18, paddingBottom: 100, gap: 14 },
  bodyWide: { width: "100%", maxWidth: 1040, alignSelf: "center", paddingHorizontal: 44, paddingTop: 34, paddingBottom: 64 },
  footer: { color: palette.muted, marginTop: 16, fontSize: 12 },
  notice: { flexDirection: "row", alignItems: "center", gap: 10, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.wash },
  capture: { borderWidth: 2, borderColor: palette.paper, position: "absolute", right: 20, bottom: 14, minHeight: 48, paddingHorizontal: 18, borderRadius: 26, backgroundColor: palette.fill, flexDirection: "row", alignItems: "center", gap: 8, elevation: 3 },
  captureText: { color: "white", fontWeight: "700" },
}));
