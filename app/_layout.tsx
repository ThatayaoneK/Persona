import { useCallback, useEffect, useState } from "react";
import { Platform, Text, View } from "react-native";
import { Stack } from "expo-router";
import { Button } from "@/components/ui";
import { DatabaseProvider, startNewArchive } from "@/features/archive/DatabaseProvider";
import { PreferencesProvider } from "@/features/preferences/Preferences";
import { SyncProvider } from "@/features/sync/SyncProvider";
import { WrappedYearsProvider } from "@/features/wrapped/WrappedYears";
import { keepOfflineCopy } from "@/lib/offline";
import { palette, text } from "@/lib/theme";
import { clearCopies } from "@/services/files";
import type { ArchiveProblem } from "@/types/database";

export default function RootLayout() {
  useEffect(keepOfflineCopy, []);
  useEffect(clearCopies, []);
  const [problem, setProblem] = useState<ArchiveProblem | null>(null);
  // The provider may report an error while it is being drawn, so wait for that to finish.
  const onError = useCallback((found: ArchiveProblem) => { setTimeout(() => setProblem(found), 0); }, []);
  const retry = () => {
    if (Platform.OS === "web") { window.location.reload(); return; }
    setProblem(null);
  };
  const box = { flex: 1, justifyContent: "center", alignSelf: "center", maxWidth: 420, padding: 24, gap: 14 } as const;
  if (problem === "locked") return <View accessibilityRole="alert" style={box}>
      <Text style={text.heading}>This phone cannot unlock your archive</Text>
      <Text style={text.body}>The archive is encrypted, and its key is not on this phone. This can happen when an archive is copied from another phone.</Text>
      <Text style={text.body}>You can start a new archive here, then sign in or restore a backup to bring your entries in. The locked one is kept aside and not deleted.</Text>
      <Button title="Try again" onPress={retry} />
      <Button tone="plain" title="Start a new archive" onPress={() => { try { startNewArchive(); retry(); } catch { setProblem("failed"); } }} />
    </View>;
  if (problem) return <View accessibilityRole="alert" style={box}>
      <Text style={text.heading}>Your archive could not be opened</Text>
      <Text style={text.body}>{Platform.OS === "web" ? "Reload to try again. If it keeps happening, check that this browser is not in private browsing and is up to date. Anything already saved is still in this browser." : "Your entries are still on this device. Close Persona, open it again, and try once more."}</Text>
      <Button title="Try again" onPress={retry} />
    </View>;
  return <DatabaseProvider onError={onError}>
    <SyncProvider><PreferencesProvider><WrappedYearsProvider><Stack screenOptions={{ headerShown: false, animation: "fade", contentStyle: { backgroundColor: palette.paper } }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="entry/[id]" />
    </Stack></WrappedYearsProvider></PreferencesProvider></SyncProvider>
  </DatabaseProvider>;
}
