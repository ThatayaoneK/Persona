import { useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { useRouter, type Href } from "expo-router";
import Constants from "expo-constants";
import { useSQLiteContext } from "expo-sqlite";
import { Ionicons } from "@expo/vector-icons";
import { Button, Choices, Confirm, Page, Section, type IconName } from "@/components/ui";
import { usePreferences } from "@/features/preferences/Preferences";
import { useBack } from "@/hooks/useBack";
import { base, palette, text } from "@/lib/theme";
import { eraseEverything } from "@/services/database";

export default function SettingsRoute() {
  const db = useSQLiteContext();
  const router = useRouter();
  const back = useBack();
  const preferences = usePreferences();
  const [name, setName] = useState(preferences.name);
  const [message, setMessage] = useState("");
  const [erasing, setErasing] = useState(false);
  const saveName = async () => setMessage(await preferences.save({ name: name.trim() }) ? "Name saved." : "Your name could not be saved.");
  async function erase() {
    try { await eraseEverything(db); router.dismissTo("/"); preferences.reset(); }
    catch { setErasing(false); setMessage("Your archive could not be fully erased. Please try again."); }
  }
  return <Page backLabel="Back to archive" onBack={back} eyebrow="Persona" title="Settings">
    <Section title="You"><View style={[base.card, { padding: 16, gap: 10 }]}>
      <Text style={text.label}>Your name</Text>
      <View style={{ flexDirection: "row", gap: 8 }}><TextInput accessibilityLabel="Your name" value={name} onChangeText={value => { setMessage(""); setName(value); }} maxLength={45} placeholder="Optional" placeholderTextColor={palette.muted} style={[base.field, { flex: 1, minWidth: 0 }]} /><Button title="Save" disabled={name.trim() === preferences.name} onPress={() => void saveName()} /></View>
      <Text style={text.label}>Appearance</Text>
      <Choices label="Appearance" values={["System", "Light", "Dark"]} selected={preferences.appearance} onSelect={appearance => void preferences.save({ appearance }).then(ok => { if (!ok) setMessage("The appearance could not be saved."); })} />
    </View></Section>
    {!!message && <Text accessibilityRole="alert" style={text.link}>{message}</Text>}
    <Section title="Your archive"><View style={[base.card, { paddingHorizontal: 16 }]}>
      <LinkRow icon="notifications-outline" title="Reminders" detail="Choose gentle prompts inside Persona." href="/reminders" />
      <LinkRow icon="download-outline" title="Backup and restore" detail="Keep a copy of everything, or bring one back." href="/backup" />
      <LinkRow icon="briefcase-outline" title="Professional export" detail="Excel or PDF from the Work records you choose." href="/export-work" last />
    </View></Section>
    <Section title="Privacy"><View style={[base.card, { padding: 16, gap: 8 }]}>
      <Text style={text.body}>Your archive is stored on this device only. There is no account, and nothing is synced or backed up for you. Persona has no analytics.</Text>
      <Text style={text.body}>It is not separately encrypted, so anyone who can unlock this device or use this browser profile can open it.</Text>
    </View></Section>
    <Section title="Erase">
      {erasing ? <Confirm question="Erase your whole archive?" detail="Every entry, reflection, voice note and setting on this device will be removed. It can’t be undone unless you have a backup." action="Erase everything" cancel="Keep my archive" onConfirm={() => void erase()} onCancel={() => setErasing(false)} /> : <Button tone="plain" icon="trash-outline" title="Erase everything on this device" onPress={() => setErasing(true)} />}
    </Section>
    <Text style={text.small}>Persona {Constants.expoConfig?.version ?? ""}</Text>
  </Page>;
}

function LinkRow({ icon, title, detail, href, last }: { icon: IconName; title: string; detail: string; href: Href; last?: boolean }) {
  const router = useRouter();
  return <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={() => router.push(href)} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 14, borderBottomWidth: last ? 0 : 1, borderBottomColor: palette.line }}>
    <View style={{ width: 36, height: 36, borderRadius: 11, backgroundColor: palette.wash, alignItems: "center", justifyContent: "center" }}><Ionicons name={icon} size={19} color={palette.green} /></View>
    <View style={{ flex: 1, gap: 3 }}><Text style={text.label}>{title}</Text><Text style={text.small}>{detail}</Text></View>
    <Ionicons name="chevron-forward" size={18} color={palette.muted} />
  </Pressable>;
}
