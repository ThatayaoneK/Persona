import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { useRouter, type Href } from "expo-router";
import Constants from "expo-constants";
import { useDatabase, useEncrypted } from "@/features/archive/DatabaseProvider";
import { Ionicons } from "@expo/vector-icons";
import { Button, Choices, Confirm, Page, Section, type IconName } from "@/components/ui";
import { usePreferences } from "@/features/preferences/Preferences";
import { BirthDateField } from "@/features/account/BirthDateField";
import { useSync } from "@/features/sync/SyncProvider";
import { forgetUnsavedReflections } from "@/hooks/useMonthlyReflection";
import { useBack } from "@/hooks/useBack";
import { base, palette, text } from "@/lib/theme";
import { eraseEverything } from "@/services/database";

export default function SettingsRoute() {
  const db = useDatabase();
  const encrypted = useEncrypted();
  const router = useRouter();
  const back = useBack();
  const preferences = usePreferences();
  const sync = useSync();
  const { saveProfile } = sync;
  const [name, setName] = useState(preferences.name);
  const [message, setMessage] = useState("");
  const [erasing, setErasing] = useState(false);
  // Saved a moment after the last letter, or when the page is left before that.
  const waiting = useRef<{ name: string; timer: ReturnType<typeof setTimeout> } | null>(null);
  const save = useRef(preferences.save);
  save.current = preferences.save;
  const keepName = useCallback(async () => {
    if (!waiting.current) return true;
    const { name: typed, timer } = waiting.current;
    clearTimeout(timer); waiting.current = null;
    const ok = await save.current({ name: typed.trim() });
    if (ok) saveProfile({ name: typed.trim() });
    return ok;
  }, [saveProfile]);
  const changeName = (typed: string) => {
    setMessage(""); setName(typed);
    if (waiting.current) clearTimeout(waiting.current.timer);
    waiting.current = { name: typed, timer: setTimeout(() => void keepName().then(ok => { if (!ok) setMessage("Your name could not be saved."); }), 600) };
  };
  useEffect(() => () => { void keepName(); }, [keepName]);
  async function erase() {
    if (waiting.current) { clearTimeout(waiting.current.timer); waiting.current = null; }
    try { await sync.signOut(); await eraseEverything(db); forgetUnsavedReflections(); sync.syncNow(); router.dismissTo("/"); preferences.reset(); }
    catch { setErasing(false); setMessage("Your archive could not be fully erased. Please try again."); }
  }
  return <Page backLabel="Back to archive" onBack={back} eyebrow="Persona" title="Settings">
    <Section title="You"><View style={[base.card, { padding: 16, gap: 10 }]}>
      <Text style={text.label}>Your name</Text>
      <TextInput accessibilityLabel="Your name" value={name} onChangeText={changeName} onBlur={() => void keepName()} maxLength={45} placeholder="Optional" placeholderTextColor={palette.muted} style={base.field} />
      <BirthDateField value={preferences.birthDate} onChange={(birthDate, empty) => { if (birthDate || empty) void preferences.save({ birthDate }).then(ok => { if (ok) saveProfile({ birthDate }); else setMessage("Your birth date could not be saved."); }); }} />
      <Text style={text.label}>Appearance</Text>
      <Choices label="Appearance" values={["System", "Light", "Dark"]} selected={preferences.appearance} onSelect={appearance => void preferences.save({ appearance }).then(ok => { if (!ok) setMessage("The appearance could not be saved."); })} />
      <Text style={text.small}>Changes are saved as you make them.</Text>
    </View></Section>
    {!!message && <Text accessibilityRole="alert" style={text.link}>{message}</Text>}
    <Section title="Account"><View style={[base.card, { paddingHorizontal: 16 }]}>
      <LinkRow icon="cloud-outline" title={sync.email ? "Account and sync" : sync.owner ? "Sync your devices" : "Keep your archive safe"} detail={sync.email ? `${sync.email} · ${sync.state}` : sync.owner ? `Signed out of ${sync.owner}.` : "An account keeps a private copy online and brings it to your other devices."} href="/account" last />
    </View></Section>
    <Section title="Your archive"><View style={[base.card, { paddingHorizontal: 16 }]}>
      <LinkRow icon="notifications-outline" title="Reminders and memories" detail="Prompts shown on Overview when you open Persona, and how often a memory comes back." href="/reminders" />
      <LinkRow icon="mic-outline" title="Voice" detail="How recordings are turned into words." href="/voice" />
      <LinkRow icon="download-outline" title="Backup and restore" detail="Keep a copy of everything, or bring one back." href="/backup" last />
    </View></Section>
    <Section title="Privacy"><View style={[base.card, { padding: 16, gap: 8 }]}>
      <Text style={text.body}>{sync.email ? "Your archive is on this device and in your account, where only you can read it through Persona. It is not end-to-end encrypted. Persona has no analytics." : "Your archive is stored on this device. Nothing is sent anywhere unless you sign in to an account. Persona has no analytics."}</Text>
      <Text style={text.body}>{encrypted ? "The copy on this phone is encrypted, and its key is in the phone’s secure storage. Anyone who can unlock this phone can still open Persona and read it." : "The copy on this device is not separately encrypted, so anyone who can unlock this device or use this browser profile can open it."}</Text>
    </View></Section>
    <Section title="Erase">
      {erasing ? <Confirm question="Erase your whole archive?" detail={`Every entry, reflection, voice note, file and setting on this device will be removed. ${sync.email ? `You will be signed out. What reached your account stays there${sync.counts.waiting ? `, but ${sync.counts.waiting} ${sync.counts.waiting === 1 ? "change has" : "changes have"} not been sent yet` : ""}. To remove that too, delete your account first.` : "It can’t be undone unless you have a backup."}`} action="Erase everything" cancel="Keep my archive" onConfirm={() => void erase()} onCancel={() => setErasing(false)} /> : <Button tone="plain" icon="trash-outline" title="Erase everything on this device" onPress={() => setErasing(true)} />}
    </Section>
    <Text style={text.small}>Persona {Constants.expoConfig?.version ?? ""}</Text>
  </Page>;
}

function LinkRow({ icon, title, detail, href, last }: { icon: IconName; title: string; detail: string; href: Href; last?: boolean }) {
  const router = useRouter();
  return <Pressable accessibilityRole="button" accessibilityLabel={`${title}. ${detail}`} onPress={() => router.push(href)} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 14, borderBottomWidth: last ? 0 : 1, borderBottomColor: palette.line }}>
    <View style={{ width: 36, height: 36, borderRadius: 11, backgroundColor: palette.wash, alignItems: "center", justifyContent: "center" }}><Ionicons name={icon} size={19} color={palette.green} /></View>
    <View style={{ flex: 1, gap: 3 }}><Text style={text.label}>{title}</Text><Text style={text.small}>{detail}</Text></View>
    <Ionicons name="chevron-forward" size={18} color={palette.muted} />
  </Pressable>;
}
