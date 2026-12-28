import { useCallback, useEffect, useState } from "react";
import { Platform, Text, View } from "react-native";
import { Stack } from "expo-router";
import { Button } from "@/components/ui";
import { DatabaseProvider } from "@/features/archive/DatabaseProvider";
import { PreferencesProvider } from "@/features/preferences/Preferences";
import { SyncProvider } from "@/features/sync/SyncProvider";
import { WrappedYearsProvider } from "@/features/wrapped/WrappedYears";
import { keepOfflineCopy } from "@/lib/offline";
import { palette, text } from "@/lib/theme";
import { clearCopies } from "@/services/files";

export default function RootLayout() {
  useEffect(keepOfflineCopy, []);
  useEffect(clearCopies, []);
  const [failed, setFailed] = useState(false);
  // The provider may report an error while it is being drawn, so wait for that to finish.
  const onError = useCallback(() => { setTimeout(() => setFailed(true), 0); }, []);
  const retry = () => {
    if (Platform.OS === "web") { window.location.reload(); return; }
    setFailed(false);
  };
  if (failed) return <View accessibilityRole="alert" style={{ flex: 1, justifyContent: "center", alignSelf: "center", maxWidth: 420, padding: 24, gap: 14 }}>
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
