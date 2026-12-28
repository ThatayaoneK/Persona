import { useState } from "react";
import { ScrollView, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Button, type IconName } from "@/components/ui";
import type { Href } from "expo-router";
import { usePreferences } from "@/features/preferences/Preferences";
import { base, palette, text } from "@/lib/theme";
import { accountsAvailable } from "@/services/supabase";

const points: { icon: IconName; title: string; detail: string }[] = [
  { icon: "leaf-outline", title: "Document your life", detail: "Keep what you do, learn, reach and notice. It is not a task list, and nothing here is ever overdue." },
  { icon: "lock-closed-outline", title: "Private by default", detail: "Your archive is stored on this device. An account is optional. It keeps a private copy online and syncs your devices." },
  { icon: "download-outline", title: "Keep a copy", detail: "Without an account, your archive goes if you remove Persona or clear its data. You can make a backup in Settings." },
];
/** Starts with or without an account. `onStart` says which screen comes next, if not Overview. */
export function Welcome({ onStart }: { onStart: (next: Href | null) => void }) {
  const { save } = usePreferences();
  const [name, setName] = useState("");
  const [failed, setFailed] = useState(false);
  const start = async (next: Href | null) => {
    onStart(next);
    setFailed(!await save({ name: name.trim(), welcomed: true }));
  };
  return <ScrollView role="main" contentContainerStyle={{ padding: 24, gap: 20, width: "100%", maxWidth: 560, alignSelf: "center", paddingBottom: 48 }} keyboardShouldPersistTaps="handled">
    <Text accessibilityRole="header" style={[text.title, { marginTop: 20 }]}>Welcome to <Text style={{ color: palette.green, fontStyle: "italic" }}>Persona.</Text></Text>
    {points.map(point => <View key={point.title} style={{ flexDirection: "row", gap: 14 }}>
      <View style={{ width: 42, height: 42, borderRadius: 13, backgroundColor: palette.wash, alignItems: "center", justifyContent: "center" }}><Ionicons name={point.icon} size={20} color={palette.green} /></View>
      <View style={{ flex: 1, gap: 4 }}><Text style={text.label}>{point.title}</Text><Text style={text.body}>{point.detail}</Text></View>
    </View>)}
    <View style={{ gap: 8 }}><Text style={text.label}>What should Persona call you? (optional)</Text><TextInput accessibilityLabel="Your name" value={name} onChangeText={setName} maxLength={45} placeholder="Your name" placeholderTextColor={palette.muted} style={base.field} /></View>
    {failed && <Text accessibilityRole="alert" style={text.error}>This could not be saved on your device. Please try again.</Text>}
    {accountsAvailable && <>
      <Button title="Create an account" onPress={() => void start("/account?mode=create")} />
      <Button tone="plain" title="Sign in" onPress={() => void start("/account")} />
    </>}
    <Button tone={accountsAvailable ? "plain" : "primary"} title={accountsAvailable ? "Start without an account" : "Open my archive"} onPress={() => void start(null)} />
  </ScrollView>;
}
