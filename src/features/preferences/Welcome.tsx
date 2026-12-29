import { useState } from "react";
import { ScrollView, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Button, type IconName } from "@/components/ui";
import { usePreferences } from "@/features/preferences/Preferences";
import { useSync } from "@/features/sync/SyncProvider";
import { base, palette, text } from "@/lib/theme";

type Point = { icon: IconName; title: string; detail: string };
const points: Point[] = [
  { icon: "leaf-outline", title: "Document your life", detail: "Use Capture to keep what you do, learn, reach and notice. It is not a task list, and nothing here is ever overdue." },
  { icon: "sparkles-outline", title: "Look back", detail: "Plan and reflect each month. When a year is over, Wrapped brings it back to you." },
];
const kept: Record<"account" | "alone", Point> = {
  account: { icon: "cloud-done-outline", title: "Private, and saved to your account", detail: "Sign in on any device or browser to find your archive there. Nothing is shared unless you choose to share it." },
  alone: { icon: "lock-closed-outline", title: "Private, and only here", detail: "Your archive stays on this device and is lost if its data is cleared. Create an account in Settings to keep it safe." },
};

/** A short introduction, shown once, after a person has created an account or chosen to start without one. */
export function Welcome({ onDone }: { onDone: () => void }) {
  const { save, name: known, birthDate } = usePreferences();
  const { email, profile } = useSync();
  // Given while the account was made, maybe in another browser.
  const given = known || profile.name;
  const [name, setName] = useState(given);
  const [failed, setFailed] = useState(false);
  const start = async () => {
    if (await save({ name: name.trim(), birthDate: birthDate || profile.birthDate, welcomed: true })) onDone(); else setFailed(true);
  };
  return <ScrollView role="main" contentContainerStyle={{ padding: 24, gap: 20, width: "100%", maxWidth: 560, alignSelf: "center", paddingBottom: 48 }} keyboardShouldPersistTaps="handled">
    {!!email && <Text accessibilityRole="alert" style={[text.link, { marginTop: 20 }]}>Your account is ready.</Text>}
    <Text accessibilityRole="header" style={[text.title, !email && { marginTop: 20 }]}>Welcome to <Text style={{ color: palette.green, fontStyle: "italic" }}>Persona.</Text></Text>
    {[...points, kept[email ? "account" : "alone"]].map(point => <View key={point.title} style={{ flexDirection: "row", gap: 14 }}>
      <View style={{ width: 42, height: 42, borderRadius: 13, backgroundColor: palette.wash, alignItems: "center", justifyContent: "center" }}><Ionicons name={point.icon} size={20} color={palette.green} /></View>
      <View style={{ flex: 1, gap: 4 }}><Text style={text.label}>{point.title}</Text><Text style={text.body}>{point.detail}</Text></View>
    </View>)}
    {!given && <View style={{ gap: 8 }}><Text style={text.label}>What should Persona call you? (optional)</Text><TextInput accessibilityLabel="Your name" value={name} onChangeText={setName} maxLength={45} placeholder="Your name" placeholderTextColor={palette.muted} style={base.field} /></View>}
    {failed && <Text accessibilityRole="alert" style={text.error}>This could not be saved on your device. Please try again.</Text>}
    <Button title="Open my archive" onPress={() => void start()} />
  </ScrollView>;
}
