import { useCallback, useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";
import { Button, Page, Section, ToggleRow } from "@/components/ui";
import { useSync } from "@/features/sync/SyncProvider";
import { useBack } from "@/hooks/useBack";
import { useSetting } from "@/hooks/useSetting";
import { base, palette, text } from "@/lib/theme";
import { cloudBuilt, cloudState, noConsent, type Cloud } from "@/services/ai";
import { fileSize } from "@/services/files";
import { NoRoomError, StoppedError, type EngineState, type SpeechEngine } from "@/services/speech/engine";
import { speechEngines } from "@/services/speech/engines";

export default function VoiceRoute() {
  const back = useBack();
  const { email } = useSync();
  return <Page backLabel="Back" onBack={back} eyebrow="Your archive" title="Voice" intro="When you record a moment, Persona can write down what you said and suggest how to fill in the entry. You check it before anything is saved.">
    <Section title="On this device">
      <Text style={text.body}>These work without sending your recording anywhere. Persona uses the first one that is ready.</Text>
      <View style={[base.card, { paddingHorizontal: 16 }]}>{speechEngines.map((engine, i) => <Engine key={engine.id} engine={engine} first={!i} />)}</View>
    </Section>
    <Section title="Online help">
      {cloudBuilt && email ? <OnlineHelp /> : <Text style={text.body}>{cloudBuilt ? "Sign in to see what is offered." : "Not set up. Nothing you say or write is sent to an AI service. Recording, writing it down and the suggestions all work on this device."}</Text>}
    </Section>
  </Page>;
}

function Engine({ engine, first }: { engine: SpeechEngine; first: boolean }) {
  const [state, setState] = useState<EngineState | null>(null);
  const [part, setPart] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const abort = useRef<AbortController | null>(null);
  const check = useCallback(() => engine.check().catch((): EngineState => ({ state: "unavailable", why: "It did not answer." })).then(setState), [engine]);
  useEffect(() => { void check(); return () => abort.current?.abort(); }, [check]);
  async function fetchIt() {
    const own = abort.current = new AbortController();
    setMessage(""); setPart(0);
    try { if (!await engine.prepare!(done => { if (!own.signal.aborted) setPart(done); }, own.signal)) setMessage("Your device is fetching it by itself now. That can take a few minutes."); }
    catch (problem) { if (!(problem instanceof StoppedError)) setMessage(problem instanceof NoRoomError ? "There is not enough free storage on this device." : "The download did not finish. Check your connection, then try again."); }
    setPart(null); await check();
  }
  async function remove() {
    setMessage("");
    try { await engine.remove!(); } catch { setMessage("It could not be removed."); }
    await check();
  }
  const about = !state ? "Checking…" : state.state === "ready" ? "Ready to use." : state.state === "unavailable" ? state.why : state.bytes ? `Not on this device yet. It is a download of about ${fileSize(state.bytes)}, once, and understands English.` : "Your device has one, and still has to fetch its English part.";
  return <View style={{ paddingVertical: 14, gap: 10, alignItems: "flex-start", borderTopWidth: first ? 0 : 1, borderTopColor: palette.line }}>
    <View style={{ gap: 3 }}><Text style={text.label}>{engine.name}</Text><Text accessibilityLiveRegion="polite" style={text.small}>{part === null ? about : part ? `Fetching: ${Math.floor(part * 100)}%` : "Fetching…"}</Text></View>
    {!!message && <Text accessibilityRole="alert" style={text.small}>{message}</Text>}
    {part !== null ? <Button tone="plain" title="Stop" onPress={() => abort.current?.abort()} />
      : state?.state === "download" ? <Button tone="plain" icon="download-outline" title={state.bytes ? `Download (${fileSize(state.bytes)})` : "Let my device fetch it"} onPress={() => void fetchIt()} />
      : state?.state === "ready" && engine.remove ? <Button tone="plain" icon="trash-outline" title="Remove the download" onPress={() => void remove()} /> : null}
  </View>;
}

function OnlineHelp() {
  const { value, save, error } = useSetting("cloudVoice", noConsent);
  const [cloud, setCloud] = useState<Cloud | null>(null);
  const [problem, setProblem] = useState("");
  useEffect(() => { cloudState().then(setCloud, failure => setProblem(failure instanceof Error ? failure.message : "Online help could not be reached.")); }, []);
  if (problem || error) return <Text accessibilityRole="alert" style={text.body}>{problem || error}</Text>;
  if (!cloud || !value) return <Text style={text.body}>Checking…</Text>;
  if (!cloud.suggestions && !cloud.transcription) return <Text style={text.body}>Not set up.</Text>;
  return <View style={[base.card, { paddingHorizontal: 16 }]}>
    {cloud.suggestions && <ToggleRow title="Offer suggestions by AI" detail={`Adds a button that sends the words of one recording to ${cloud.suggestions.provider}. Never the sound, and never by itself.`} value={value.suggestions} onChange={suggestions => void save({ ...value, suggestions })} />}
    {cloud.transcription && <ToggleRow title="Offer writing down online" detail={`Adds a button that sends one recording to ${cloud.transcription.provider}, for when this device cannot write it down.`} value={value.transcription} onChange={transcription => void save({ ...value, transcription })} />}
    <Text style={[text.small, { paddingVertical: 12 }]}>{`Each use costs money and asks first. This month: US$${cloud.spent.toFixed(2)} of US$${cloud.limit.toFixed(2)}. At the limit it stops.`}</Text>
  </View>;
}
