import { Stack } from "expo-router";
import { SQLiteProvider } from "expo-sqlite";
import { StatusBar } from "expo-status-bar";
import { useColorScheme } from "react-native";
import { initializeDatabase } from "@/services/database";

export default function RootLayout() {
  const scheme = useColorScheme();
  return (
    <SQLiteProvider databaseName="persona.db" onInit={initializeDatabase}>
      <StatusBar style={scheme === "dark" ? "light" : "dark"} />
      <Stack screenOptions={{ headerShown: false, animation: "fade" }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="entry/[id]" options={{ presentation: "modal" }} />
      </Stack>
    </SQLiteProvider>
  );
}
