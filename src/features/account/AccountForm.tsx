import { useState } from "react";
import { Text, TextInput, View } from "react-native";
import { Button } from "@/components/ui";
import { BirthDateField } from "@/features/account/BirthDateField";
import { PasswordField } from "@/features/account/PasswordField";
import { usePreferences } from "@/features/preferences/Preferences";
import { useSync } from "@/features/sync/SyncProvider";
import { base, palette, text } from "@/lib/theme";

export type AccountMode = "create" | "sign in";
export const isAddress = (email: string) => /^\S+@\S+\.\S+$/.test(email);

/** Signs in or creates an account, wherever it is placed. It never leads to another page. */
export function AccountForm({ mode, onMode, notice = "" }: { mode: AccountMode; onMode: (mode: AccountMode) => void; /** Something to say before anything is sent. */ notice?: string }) {
  const { owner, signIn, signUp, sendReset } = useSync();
  const preferences = usePreferences();
  const [name, setName] = useState(preferences.name);
  const [birthDate, setBirthDate] = useState(preferences.birthDate);
  const [email, setEmail] = useState(owner);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ ok: boolean; message: string } | null>(null);
  const creating = mode === "create";
  const address = email.trim();
  const refuse = (message: string) => setSaid({ ok: false, message });
  async function send(work: () => Promise<{ ok: boolean; message: string }>) {
    setBusy(true); setSaid(null);
    const answer = await work();
    setSaid(answer); setBusy(false);
    return answer.ok;
  }
  async function submit() {
    if (busy) return;
    if (creating && !name.trim()) return refuse("Enter the name Persona should call you.");
    if (creating && !birthDate) return refuse("Enter your birth date as day, month and year, such as 03 04 1998.");
    if (!isAddress(address)) return refuse("Enter your full email address.");
    if (creating && password.length < 8) return refuse("Use at least 8 characters for your password.");
    if (!password) return refuse("Enter your password.");
    if (!creating) { await send(() => signIn(address, password)); return; }
    const about = { name: name.trim(), birthDate };
    // The address and password stay filled in, so after the email is confirmed one press signs in.
    if (await send(() => signUp(address, password, about))) { await preferences.save(about); onMode("sign in"); }
  }
  const change = (next: AccountMode) => { setSaid(null); onMode(next); };
  const message = said ?? (notice ? { ok: true, message: notice } : null);
  return <View style={{ gap: 14 }}>
    {creating && <>
      <View style={{ gap: 6 }}><Text style={text.label}>Display name</Text><TextInput accessibilityLabel="Display name" value={name} onChangeText={setName} maxLength={45} autoComplete="name" placeholder="What Persona calls you" placeholderTextColor={palette.muted} style={base.field} /></View>
      <BirthDateField value={birthDate} onChange={setBirthDate} />
    </>}
    <View style={{ gap: 6 }}><Text style={text.label}>Email</Text><TextInput accessibilityLabel="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} autoComplete="email" keyboardType="email-address" inputMode="email" style={base.field} /></View>
    <PasswordField isNew={creating} value={password} onChange={setPassword} onSubmit={() => void submit()} />
    {!!message?.message && <Text accessibilityRole="alert" style={message.ok ? text.link : text.error}>{message.message}</Text>}
    <Button title={busy ? "One moment…" : creating ? "Create account" : "Sign in"} disabled={busy} onPress={() => void submit()} />
    {creating && <Text style={text.small}>Your name, birth date and archive are private to your account. They are encrypted while travelling and in storage, but not end to end, so the people who run this service could technically reach them.</Text>}
    {!creating && <Button tone="plain" title="I forgot my password" disabled={busy} onPress={() => { if (isAddress(address)) void send(() => sendReset(address)); else refuse("Enter your email address first, then press “I forgot my password” again."); }} />}
    {!owner && <Button tone="plain" title={creating ? "I already have an account" : "Create an account instead"} disabled={busy} onPress={() => change(creating ? "sign in" : "create")} />}
  </View>;
}
