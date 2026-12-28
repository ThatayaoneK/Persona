import { useCallback, useEffect, useState } from "react";
import { Platform, Text, View } from "react-native";
import { Stack } from "expo-router";
import { SQLiteProvider } from "expo-sqlite";
import { TabGate } from "@/components/TabGate";
import { Button } from "@/components/ui";
import { PreferencesProvider } from "@/features/preferences/Preferences";
import { SyncProvider } from "@/features/sync/SyncProvider";
import { keepOfflineCopy } from "@/lib/offline";
import { palette, text } from "@/lib/theme";
import { initializeDatabase } from "@/services/database";

export default function RootLayout() {
  useEffect(keepOfflineCopy, []);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  // The provider reports errors while rendering, so wait for that render to finish.
  const onError = useCallback(() => { setTimeout(() => setFailed(true)); }, []);
  const retry = () => {
    if (Platform.OS === "web") { window.location.reload(); return; }
    setAttempt(attempt + 1); setFailed(false);
  };
  if (failed) return <View accessibilityRole="alert" style={{ flex: 1, justifyContent: "center", alignSelf: "center", maxWidth: 420, padding: 24, gap: 14 }}>
      <Text style={text.heading}>Your archive could not be opened</Text>
      <Text style={text.body}>{Platform.OS === "web" ? "Reload to try again. If it keeps happening, check that this browser is not in private browsing and is up to date. Anything already saved is still in this browser." : "Your entries are still on this device. Close Persona, open it again, and try once more."}</Text>
      <Button title="Try again" onPress={retry} />
    </View>;
  return <TabGate><SQLiteProvider key={attempt} databaseName="persona.db" onInit={initializeDatabase} onError={onError}>
    <SyncProvider><PreferencesProvider><Stack screenOptions={{ headerShown: false, animation: "fade", contentStyle: { backgroundColor: palette.paper } }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="entry/[id]" />
    </Stack></PreferencesProvider></SyncProvider>
  </SQLiteProvider></TabGate>;
}
