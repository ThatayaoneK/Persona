import { useRef, useState, type ComponentRef, type PropsWithChildren, type ReactNode } from "react";
import { Pressable, ScrollView, Text, View, useWindowDimensions } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Brand, Sidebar } from "@/components/Sidebar";
import { SiteFooter, SiteHeader, site as wideStyles } from "@/components/Site";
import { Fit, IconButton, Reveal, usePageTitle, useReveal } from "@/components/ui";
import { useSync } from "@/features/sync/SyncProvider";
import { useMenu } from "@/hooks/useMenu";
import { COLUMN, useSite } from "@/hooks/useSite";
import { WIDE, palette, themed } from "@/lib/theme";
import type { Workspace } from "@/types/entry";

export type ScreenName = "Overview" | "Personal" | "Work" | "Timeline" | "Wrapped";
/** Header, menu and Capture button shared by the five main screens. */
export function AppShell({ screen, hero, onNearEnd, children }: PropsWithChildren<{ screen: ScreenName; /** Fills the width of the website above the rest. */ hero?: ReactNode; /** Called while the end of the page is close, to draw more of a long list. */ onNearEnd?: () => void }>) {
  // The word gives way to what is being read. The button stays one tap away.
  const [small, setSmall] = useState(false);
  usePageTitle(screen === "Overview" ? "Persona" : screen);
  const router = useRouter();
  const { available, ready, email, owner, state, counts } = useSync();
  const wide = useWindowDimensions().width >= WIDE;
  const frame = useRef<ComponentRef<typeof ScrollView>>(null);
  const { reveal, onScroll } = useReveal(frame, wide ? 0 : 76);
  const { site, medium } = useSite();
  const middle = medium && { width: "100%", maxWidth: COLUMN, alignSelf: "center" } as const;
  const menu = useMenu(screen);
  const area: Workspace = screen === "Work" ? "Work" : "Personal";
  const capture = () => router.push({ pathname: "/entry/[id]", params: { id: "new", area } });
  const page = (content: ReactNode) => site ? <View style={[wideStyles.inner, wideStyles.main]}>{content}</View> : content;
  return <View style={[styles.root, site && { flexDirection: "column" }]}>
    {site ? <SiteHeader menu={menu} area={area} /> : wide && <Sidebar current={screen} area={area} />}
    <View style={{ flex: 1, minWidth: 0 }}>
      {!wide && <View role="banner" style={styles.top}><View style={[styles.topRow, middle]}><Brand onPress={() => router.navigate("/(tabs)")} /><IconButton icon="settings-outline" label="Open settings" onPress={() => router.push("/settings")} /></View></View>}
      <ScrollView ref={frame} role="main" aria-label={screen} scrollEventThrottle={100} onScroll={event => {
        const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
        onScroll(event);
        setSmall(contentOffset.y > 40);
        if (contentSize.height - contentOffset.y - layoutMeasurement.height < 1200) onNearEnd?.();
      }} contentContainerStyle={site ? { flexGrow: 1 } : [styles.body, wide && styles.bodyWide, middle]} keyboardShouldPersistTaps="handled">
        {hero}
        {page(<>
          {!!email && !!counts.conflicts && <Pressable accessibilityRole="button" onPress={() => router.push("/sync-review")} style={styles.notice}><Ionicons name="git-compare-outline" size={18} color={palette.green} /><Text style={styles.noticeText}>{counts.conflicts === 1 ? "A record was" : `${counts.conflicts} records were`} changed on two devices. Choose which version to keep.</Text></Pressable>}
          {/* Without this, entries that never leave the device look as safe as the others. */}
          {screen === "Overview" && available && ready && !email && <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: "/account", params: { mode: "sign in" } })} style={styles.notice}><Ionicons name="cloud-offline-outline" size={18} color={palette.green} /><Text style={styles.noticeText}>{owner ? `You are signed out of ${owner}. New entries stay only on this device.` : "You are not signed in. Your entries are only on this device."} <Text style={{ color: palette.green, textDecorationLine: "underline" }}>Sign in</Text></Text></Pressable>}
          <Fit.Provider value={site || medium}><Reveal.Provider value={reveal}>{children}</Reveal.Provider></Fit.Provider>
        </>)}
        {site ? <SiteFooter menu={menu} /> : <Text style={styles.footer}>Private by default · {email ? state : "Stored on this device"}</Text>}
      </ScrollView>
      {!wide && <Pressable accessibilityRole="button" accessibilityLabel="Capture" onPress={capture} style={[styles.capture, small && styles.captureSmall]}><Ionicons name="add" size={small ? 26 : 20} color="white" />{!small && <Text style={styles.captureText}>Capture</Text>}</Pressable>}
    </View>
  </View>;
}

const styles = themed(() => ({
  root: { flex: 1, flexDirection: "row", backgroundColor: palette.paper },
  noticeText: { flex: 1, color: palette.ink, fontSize: 14, fontWeight: "600" },
  top: { minHeight: 66, borderBottomWidth: 1, borderBottomColor: palette.line, justifyContent: "center" },
  topRow: { paddingHorizontal: 16, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  body: { padding: 18, paddingBottom: 100, gap: 14 },
  bodyWide: { width: "100%", maxWidth: 1040, alignSelf: "center", paddingHorizontal: 44, paddingTop: 34, paddingBottom: 64 },
  footer: { color: palette.muted, marginTop: 16, fontSize: 12 },
  notice: { flexDirection: "row", alignItems: "center", gap: 10, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.wash },
  capture: { borderWidth: 2, borderColor: palette.paper, position: "absolute", right: 20, bottom: 14, minHeight: 48, paddingHorizontal: 18, borderRadius: 26, backgroundColor: palette.fill, flexDirection: "row", alignItems: "center", gap: 8, elevation: 3 },
  captureSmall: { width: 54, minHeight: 54, paddingHorizontal: 0, justifyContent: "center" },
  captureText: { color: "white", fontWeight: "700" },
}));
