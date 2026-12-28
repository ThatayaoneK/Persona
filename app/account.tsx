import { useEffect, useRef, useState, type ReactNode } from "react";
import { ActivityIndicator, Text, TextInput, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Button, Choices, Confirm, Page, Section } from "@/components/ui";
import { useSync } from "@/features/sync/SyncProvider";
import { useBack } from "@/hooks/useBack";
import { base, palette, text } from "@/lib/theme";

const modes = ["Sign in", "Create account"] as const;
const stateDetail = {
  "Local only": "", Syncing: "Your changes are on their way.", Synced: "This device and your account match.",
  Pending: "Some changes have not reached your account yet.", "Needs attention": "Some records were changed in two places. Choose which version to keep.",
};

export default function AccountRoute() {
  const params = useLocalSearchParams<{ mode?: string; code?: string; error_description?: string }>();
  const router = useRouter();
  const back = useBack();
  const sync = useSync();
  const { ready, openEmailLink } = sync;
  const [message, setMessage] = useState<{ ok: boolean; text: string }>({ ok: true, text: params.error_description ? "That link has expired or was already used. Sign in, or ask for a new one." : "" });
  const [busy, setBusy] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [removing, setRemoving] = useState(false);
  const opened = useRef("");
  useEffect(() => {
    if (!ready || !params.code || opened.current === params.code) return;
    opened.current = params.code;
    setBusy(true);
    void openEmailLink(params.code).then(({ ok }) => {
      // The address is confirmed as soon as the link opens, even when this browser did not ask for it.
      setMessage({ ok: true, text: ok ? "Your email is confirmed." : "Your email is confirmed. Sign in to continue." });
      setBusy(false);
      router.setParams({ code: undefined });
    });
  }, [openEmailLink, params.code, ready, router]);
  const act = async (work: () => Promise<{ ok: boolean; message: string }>) => {
    setBusy(true); setMessage({ ok: true, text: "" });
    const answer = await work();
    setMessage({ ok: answer.ok, text: answer.message }); setBusy(false);
    return answer.ok;
  };
  const note = !!message.text && <Text accessibilityRole="alert" style={message.ok ? text.link : text.error}>{message.text}</Text>;

  if (!sync.available) return <Page backLabel="Back" onBack={back} eyebrow="Persona" title="Account"><Text style={text.body}>Accounts are not set up in this copy of Persona. Your archive works fully on this device.</Text></Page>;
  if (!sync.ready) return <Page backLabel="Back" onBack={back} eyebrow="Persona" title="Account"><ActivityIndicator color={palette.green} /></Page>;
  if (!sync.email) return <Page backLabel="Back" onBack={back} eyebrow="Persona" title="Account" intro="An account keeps a private copy of your archive online and brings it to your other devices. Persona works without one.">
    {!message.text && !!sync.notice && <Text accessibilityRole="alert" style={text.link}>{sync.notice}</Text>}
    <SignInForm key={sync.owner} note={note} onSwitch={() => setMessage(now => now.ok ? now : { ok: true, text: "" })} creating={params.mode === "create"} owner={sync.owner} busy={busy} onSubmit={(mode, email, password) => act(() => mode === "Sign in" ? sync.signIn(email, password) : sync.signUp(email, password))} onReset={email => act(() => sync.sendReset(email))} onProblem={problem => setMessage({ ok: false, text: problem })} />
    {!!sync.owner && (leaving ? <Confirm question="Use a different account?" detail={`This archive will stop belonging to ${sync.owner}. Everything on this device will be added to the next account you sign in to here.`} action="Use a different account" cancel="Keep it as it is" onConfirm={() => { setLeaving(false); void act(sync.forgetOwner); }} onCancel={() => setLeaving(false)} />
      : <Button tone="plain" title="Use a different account" disabled={busy} onPress={() => setLeaving(true)} />)}
  </Page>;

  return <Page backLabel="Back" onBack={back} eyebrow="Persona" title="Account" intro={`Signed in as ${sync.email}.`}>
    {note}
    <Section title="Sync"><View style={[base.card, { padding: 16, gap: 10 }]}>
      <Text accessibilityLiveRegion="polite" style={text.label}>{sync.state}</Text>
      <Text style={text.body}>{sync.problem || stateDetail[sync.state]}</Text>
      {!!sync.counts.waiting && <Text style={text.small}>{sync.counts.waiting} {sync.counts.waiting === 1 ? "change" : "changes"} waiting to be sent.</Text>}
      {!!sync.lastSyncedAt && <Text style={text.small}>Last synced {new Date(sync.lastSyncedAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}.</Text>}
      {!!sync.counts.conflicts && <Button title="Choose versions" onPress={() => router.push("/sync-review")} />}
      <Button tone="plain" icon="sync-outline" title="Sync now" disabled={sync.state === "Syncing"} onPress={sync.syncNow} />
    </View></Section>
    <Section title="What is synced"><Text style={text.body}>Entries, their history, monthly plans, reflections, voice notes, photos and files. Settings stay on each device.</Text></Section>
    <Section title="Leave">
      <Button tone="plain" title="Sign out" disabled={busy} onPress={() => void act(async () => { await sync.signOut(); return { ok: true, message: "You are signed out. Your archive is still on this device." }; })} />
      {removing ? <Confirm question="Delete your account?" detail="Your account and the online copy of your archive will be removed for good. What is on this device stays here. Your other devices keep what they have, but stop syncing." action="Delete account" cancel="Keep my account" onConfirm={() => { setRemoving(false); void act(sync.removeAccount); }} onCancel={() => setRemoving(false)} />
        : <Button tone="plain" icon="trash-outline" title="Delete account and online copy" disabled={busy} onPress={() => setRemoving(true)} />}
    </Section>
  </Page>;
}

function SignInForm({ note, onSwitch, creating, owner, busy, onSubmit, onReset, onProblem }: { note: ReactNode; onSwitch: () => void; creating: boolean; owner: string; busy: boolean; onSubmit: (mode: (typeof modes)[number], email: string, password: string) => Promise<boolean>; onReset: (email: string) => Promise<boolean>; onProblem: (problem: string) => void }) {
  const [mode, setMode] = useState<(typeof modes)[number]>(creating && !owner ? "Create account" : "Sign in");
  const [email, setEmail] = useState(owner);
  const [password, setPassword] = useState("");
  const address = email.trim();
  const complete = /^\S+@\S+\.\S+$/.test(address);
  const submit = () => {
    if (!complete) return onProblem("Enter your full email address.");
    if (mode === "Create account" && password.length < 8) return onProblem("Use at least 8 characters for your password.");
    if (!password) return onProblem("Enter your password.");
    void onSubmit(mode, address, password).then(ok => { if (ok) setPassword(""); });
  };
  return <View style={{ gap: 12 }}>
    {!!owner && <Text style={text.body}>This archive belongs to {owner}. Sign in to keep it in sync.</Text>}
    {!owner && <Choices label="Account" values={modes} selected={mode} onSelect={next => { setMode(next); onSwitch(); }} />}
    <Text style={text.label}>Email</Text>
    <TextInput accessibilityLabel="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} autoComplete="email" keyboardType="email-address" inputMode="email" style={base.field} />
    <Text style={text.label}>Password</Text>
    <TextInput accessibilityLabel="Password" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoComplete={mode === "Sign in" ? "current-password" : "new-password"} onSubmitEditing={submit} style={base.field} />
    <Text style={text.small}>Everything already on this device will be added to your account. Only you can read your records through Persona. They are encrypted while travelling and in storage, but not end to end, so the people who run this service could technically reach them.</Text>
    {note}
    <Button title={busy ? "One moment…" : mode} disabled={busy} onPress={submit} />
    {mode === "Sign in" && <Button tone="plain" title="I forgot my password" disabled={busy} onPress={() => { if (complete) void onReset(address); else onProblem("Enter your email address first, then ask for a new password."); }} />}
  </View>;
}
