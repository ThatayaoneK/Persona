import { useEffect, useState } from "react";
import { Platform, Text, TextInput, View } from "react-native";
import { useRouter } from "expo-router";
import { Button, usePageTitle } from "@/components/ui";
import { isAddress } from "@/features/account/AccountForm";
import { Entrance } from "@/features/account/Entrance";
import { PasswordField } from "@/features/account/PasswordField";
import { passwordLink } from "@/features/account/passwordLink";
import { useSync } from "@/features/sync/SyncProvider";
import { base, text } from "@/lib/theme";

/** Opened from the link in a password email, on any device. It asks for the new password first and signs nobody in. */
export default function ResetPasswordRoute() {
  usePageTitle("New password");
  const router = useRouter();
  const { email: signedIn, setPassword: change, sendReset } = useSync();
  const [step, setStep] = useState<"choose" | "expired" | "done">(passwordLink && passwordLink !== "expired" ? "choose" : "expired");
  const [password, setPassword] = useState("");
  const [email, setEmail] = useState("");
  const [said, setSaid] = useState<{ ok: boolean; message: string } | null>(null);
  const [busy, setBusy] = useState(false);
  // The link must not stay in the browser's history. The router writes the address once after the first drawing, so this comes after it.
  useEffect(() => {
    if (Platform.OS !== "web") return;
    const timer = setTimeout(() => window.history.replaceState(window.history.state, "", window.location.pathname), 100);
    return () => clearTimeout(timer);
  }, []);
  async function save() {
    if (busy || !passwordLink || passwordLink === "expired") return;
    if (password.length < 8) { setSaid({ ok: false, message: "Use at least 8 characters for your password." }); return; }
    setBusy(true); setSaid(null);
    const answer = await change(passwordLink, password);
    setBusy(false);
    if (answer.ok) setStep("done"); else setSaid(answer);
  }
  async function ask() {
    if (!isAddress(email.trim())) { setSaid({ ok: false, message: "Enter your full email address." }); return; }
    setBusy(true); setSaid(null); setSaid(await sendReset(email.trim())); setBusy(false);
  }
  const note = !!said?.message && <Text accessibilityRole="alert" style={said.ok ? text.link : text.error}>{said.message}</Text>;
  if (step === "done") return <Entrance icon="checkmark" title="Your new password is saved" intro="Use it to sign in to the Persona app and on every other device. Devices where you are already signed in stay signed in.">
    <Button title={signedIn ? "Open my archive" : "Sign in here"} onPress={() => router.replace(signedIn ? "/" : "/account")} />
  </Entrance>;
  if (step === "choose") return <Entrance icon="key-outline" title="Choose a new password">
    <PasswordField label="New password" isNew value={password} onChange={setPassword} onSubmit={() => void save()} />
    {note}
    <Button title={busy ? "Saving…" : "Save new password"} disabled={busy} onPress={() => void save()} />
  </Entrance>;
  return <Entrance icon="key-outline" title="This link no longer works" intro="Each link works once, and only for a short while. Ask for a new one here.">
    <View style={{ gap: 6 }}><Text style={text.label}>Email</Text><TextInput accessibilityLabel="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} autoComplete="email" keyboardType="email-address" inputMode="email" onSubmitEditing={() => void ask()} style={base.field} /></View>
    {note}
    <Button title={busy ? "One moment…" : "Send a new link"} disabled={busy} onPress={() => void ask()} />
    <Button tone="plain" title="Back" onPress={() => router.replace("/")} />
  </Entrance>;
}
