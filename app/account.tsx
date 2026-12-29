import { momentLabel } from "@/lib/dates";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Button, Confirm, Page, Section } from "@/components/ui";
import { AccountForm, type AccountMode } from "@/features/account/AccountForm";
import { usePreferences } from "@/features/preferences/Preferences";
import { Start } from "@/features/preferences/Start";
import { useSync } from "@/features/sync/SyncProvider";
import { useBack } from "@/hooks/useBack";
import { base, palette, text } from "@/lib/theme";

const stateDetail = {
  "Local only": "", Syncing: "Your changes are on their way.", Synced: "This device and your account match.",
  Pending: "Some changes have not reached your account yet.", "Needs attention": "Some records were changed in two places. Choose which version to keep.",
};

export default function AccountRoute() {
  const params = useLocalSearchParams<{ mode?: string; code?: string; error_description?: string }>();
  const router = useRouter();
  const back = useBack();
  const sync = useSync();
  const preferences = usePreferences();
  const { ready, openEmailLink } = sync;
  const [mode, setMode] = useState<AccountMode>(params.mode === "sign in" ? "sign in" : "create");
  const [message, setMessage] = useState<{ ok: boolean; text: string }>({ ok: true, text: params.error_description ? "That link has expired or was already used. If your email is confirmed, you can sign in." : "" });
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
      setMessage({ ok: true, text: ok ? "Your email is confirmed." : "Your email is confirmed. If you started in the Persona app, go back to it now. Otherwise, sign in here." });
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
  // Someone who has not begun yet sees the first screen, with its form open.
  if (!sync.email && !preferences.welcomed) return busy ? <View style={{ flex: 1, justifyContent: "center" }}><ActivityIndicator color={palette.green} /></View> : <Start first={params.mode === "create" ? "create" : "sign in"} notice={message.text} onAlone={preferences.startAlone} />;
  if (!sync.email) return <Page backLabel="Back" onBack={back} eyebrow="Persona" title="Account" intro={sync.owner ? `This archive belongs to ${sync.owner}. Sign in to keep it in sync.` : "An account keeps a private copy of your archive online and brings it to your other devices. Everything already on this device is added to it."}>
    <AccountForm key={sync.owner} mode={sync.owner ? "sign in" : mode} onMode={setMode} notice={message.text || sync.notice} />
    {!!sync.owner && (leaving ? <Confirm question="Use a different account?" detail={`This archive will stop belonging to ${sync.owner}. Everything on this device will be added to the next account you sign in to here.`} action="Use a different account" cancel="Keep it as it is" onConfirm={() => { setLeaving(false); void act(sync.forgetOwner); }} onCancel={() => setLeaving(false)} />
      : <Button tone="plain" title="Use a different account" disabled={busy} onPress={() => setLeaving(true)} />)}
  </Page>;

  return <Page backLabel="Back" onBack={back} eyebrow="Persona" title="Account" intro={`Signed in as ${sync.email}.`}>
    {note}
    <Section title="Sync"><View style={[base.card, { padding: 16, gap: 10 }]}>
      <Text accessibilityLiveRegion="polite" style={text.label}>{sync.state}</Text>
      <Text style={text.body}>{sync.problem || stateDetail[sync.state]}</Text>
      {!!sync.counts.waiting && <Text style={text.small}>{sync.counts.waiting} {sync.counts.waiting === 1 ? "change" : "changes"} waiting to be sent.</Text>}
      {!!sync.lastSyncedAt && <Text style={text.small}>Last synced {momentLabel(sync.lastSyncedAt)}.</Text>}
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
