import type { PropsWithChildren } from "react";
import { Pressable, ScrollView, Text, View, useWindowDimensions } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Brand, Sidebar } from "@/components/Sidebar";
import { IconButton, usePageTitle } from "@/components/ui";
import { useSync } from "@/features/sync/SyncProvider";
import { WIDE, palette, themed } from "@/lib/theme";
import type { Workspace } from "@/types/entry";

export type ScreenName = "Overview" | "Personal" | "Work" | "Timeline" | "Wrapped";
/** Header, menu and Capture button shared by the five main screens. */
export function AppShell({ screen, children }: PropsWithChildren<{ screen: ScreenName }>) {
  usePageTitle(screen === "Overview" ? "Persona" : screen);
  const router = useRouter();
  const { email, state, counts } = useSync();
  const wide = useWindowDimensions().width >= WIDE;
  const area: Workspace = screen === "Work" ? "Work" : "Personal";
  const capture = () => router.push({ pathname: "/entry/[id]", params: { id: "new", area } });
  return <View style={styles.root}>
    {wide && <Sidebar current={screen} area={area} />}
    <View style={{ flex: 1, minWidth: 0 }}>
      {!wide && <View role="banner" style={styles.top}><Brand onPress={() => router.navigate("/(tabs)")} /><IconButton icon="settings-outline" label="Open settings" onPress={() => router.push("/settings")} /></View>}
      <ScrollView role="main" aria-label={screen} contentContainerStyle={[styles.body, wide && styles.bodyWide]} keyboardShouldPersistTaps="handled">
        {!!email && !!counts.conflicts && <Pressable accessibilityRole="button" onPress={() => router.push("/sync-review")} style={styles.notice}><Ionicons name="git-compare-outline" size={18} color={palette.green} /><Text style={styles.noticeText}>{counts.conflicts === 1 ? "A record was" : `${counts.conflicts} records were`} changed on two devices. Choose which version to keep.</Text></Pressable>}
        {children}
        <Text style={styles.footer}>Private by default · {email ? state : "Stored on this device"}</Text>
      </ScrollView>
      {!wide && <Pressable accessibilityRole="button" accessibilityLabel="Capture" onPress={capture} style={styles.capture}><Ionicons name="add" size={20} color="white" /><Text style={styles.captureText}>Capture</Text></Pressable>}
    </View>
  </View>;
}

const styles = themed(() => ({
  root: { flex: 1, flexDirection: "row", backgroundColor: palette.paper },
  noticeText: { flex: 1, color: palette.ink, fontSize: 14, fontWeight: "600" },
  top: { minHeight: 66, borderBottomWidth: 1, borderBottomColor: palette.line, paddingHorizontal: 16, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  body: { padding: 18, paddingBottom: 100, gap: 14 },
  bodyWide: { width: "100%", maxWidth: 1040, alignSelf: "center", paddingHorizontal: 44, paddingTop: 34, paddingBottom: 64 },
  footer: { color: palette.muted, marginTop: 16, fontSize: 12 },
  notice: { flexDirection: "row", alignItems: "center", gap: 10, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.wash },
  capture: { borderWidth: 2, borderColor: palette.paper, position: "absolute", right: 20, bottom: 14, minHeight: 48, paddingHorizontal: 18, borderRadius: 26, backgroundColor: palette.fill, flexDirection: "row", alignItems: "center", gap: 8, elevation: 3 },
  captureText: { color: "white", fontWeight: "700" },
}));
