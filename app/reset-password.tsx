import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Text, TextInput } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Button, Page } from "@/components/ui";
import { useSync } from "@/features/sync/SyncProvider";
import { base, palette, text } from "@/lib/theme";

/** Opened from the link in a password email. */
export default function ResetPasswordRoute() {
  const { code } = useLocalSearchParams<{ code?: string }>();
  const router = useRouter();
  const { available, ready, openEmailLink, setPassword: change } = useSync();
  const [step, setStep] = useState<"checking" | "choose" | "expired">(code && available ? "checking" : "expired");
  const [password, setPassword] = useState("");
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const opened = useRef(false);
  useEffect(() => {
    if (!ready || !code || opened.current) return;
    opened.current = true;
    void openEmailLink(code).then(({ ok, message }) => { setStep(ok ? "choose" : "expired"); if (message.startsWith("This archive belongs")) setProblem(message); });
  }, [code, openEmailLink, ready]);
  async function save() {
    if (password.length < 8) { setProblem("Use at least 8 characters for your password."); return; }
    setBusy(true); setProblem("");
    const { ok, message } = await change(password);
    if (ok) router.replace("/account"); else { setProblem(message); setBusy(false); }
  }
  return <Page backLabel="Account" onBack={() => router.replace("/account")} eyebrow="Persona" title="New password">
    {step === "checking" && <ActivityIndicator color={palette.green} />}
    {step === "expired" && !problem && <Text style={text.body}>This link has expired, was already used, or was opened on a different device from the one that asked for it. Ask for a new one from the Account page.</Text>}
    {step === "choose" && <>
      <Text style={text.label}>New password</Text>
      <TextInput accessibilityLabel="New password" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoComplete="new-password" onSubmitEditing={() => void save()} style={base.field} />
      <Button title={busy ? "Saving…" : "Save password"} disabled={busy} onPress={() => void save()} />
    </>}
    {!!problem && <Text accessibilityRole="alert" style={text.error}>{problem}</Text>}
  </Page>;
}
