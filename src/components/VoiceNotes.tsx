import { momentLabel } from "@/lib/dates";
import { useEffect, useRef, useState } from "react";
import { Platform, Text, View } from "react-native";
import { createAudioPlayer, useAudioRecorder, useAudioRecorderState, type AudioPlayer } from "expo-audio";
import { useDatabase } from "@/features/archive/DatabaseProvider";
import { Button, IconButton } from "@/components/ui";
import { newId } from "@/lib/ids";
import { base, text } from "@/lib/theme";
import { maxRecordingMs, openAudio, readRecording, startMicrophone, stopMicrophone, voiceRecording } from "@/services/audio";
import { getVoiceAudio } from "@/services/database";
import type { VoiceNote, VoiceRecording } from "@/types/entry";

const shortestMs = 1200;
/** What the phone said, short enough to read out or send. */
const reasonOf = (problem: unknown) => (problem instanceof Error ? problem.message : String(problem)).split("\n")[0].slice(0, 160);
const clock = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`;

type Props = { notes: (VoiceNote | VoiceRecording)[]; onAdd: (note: VoiceRecording) => void; onRemove: (id: string) => void; onRecording: (active: boolean) => void };
/** The recordings, the button and any problem, for a screen to place where it needs them. */
export function useVoiceNotes({ notes, onAdd, onRemove, onRecording }: Props) {
  // The phone's recorder reports a failure here, and not where it is stopped.
  const failure = useRef("");
  const recorder = useAudioRecorder(voiceRecording, status => { if (status.hasError) failure.current = status.error || "The recorder stopped"; });
  const { durationMillis } = useAudioRecorderState(recorder, 250);
  const [state, setState] = useState<"idle" | "starting" | "recording" | "stopping">("idle");
  const [error, setError] = useState("");
  const startedAt = useRef("");
  const began = useRef(0);

  async function start() {
    setError(""); setState("starting");
    try {
      if (!await startMicrophone()) { setError("Persona can’t use the microphone. Allow it in your device or browser settings, then try again."); setState("idle"); return; }
      await recorder.prepareToRecordAsync();
      startedAt.current = new Date().toISOString();
      failure.current = "";
      recorder.record();
      began.current = Date.now();
      setState("recording"); onRecording(true);
    } catch (problem) { setError(`Recording could not start. Check that a microphone is connected and not in use. (${reasonOf(problem)})`); setState("idle"); }
  }
  async function stop() {
    setState("stopping");
    // Android throws a recording away when it ends before the first sound was written, so a quick press waits a moment.
    await new Promise(resolve => { setTimeout(resolve, Math.max(0, shortestMs - (Date.now() - began.current))); });
    const durationMs = Math.round(recorder.getStatus().durationMillis || durationMillis);
    try {
      // Android answers with how it ended, and leaves out the file when the recorder could not finish it.
      const ended = await recorder.stop() as unknown as { url?: string } | undefined;
      if (Platform.OS === "android" && ended && !ended.url) throw new Error("The recorder could not finish the file");
      if (!recorder.uri) throw new Error("No recording");
      const recorded = await readRecording(recorder.uri);
      if (!recorded.audio.length) throw new Error("The recording is empty");
      onAdd({ id: newId(), name: "", recordedAt: startedAt.current, durationMs, ...recorded });
    } catch (problem) { setError(`This recording could not be kept. Please try again. (${reasonOf(failure.current || problem)})`); }
    finally { setState("idle"); onRecording(false); void stopMicrophone().catch(() => undefined); }
  }
  // Leaving the screen must also turn the microphone off.
  const live = useRef(false);
  useEffect(() => { live.current = state === "recording"; }, [state]);
  useEffect(() => () => {
    if (!live.current) return;
    try { void recorder.stop().catch(() => undefined); } catch { /* Already released with the screen. */ }
    void stopMicrophone().catch(() => undefined);
  }, [recorder]);
  const overLimit = state === "recording" && durationMillis >= maxRecordingMs;
  useEffect(() => { if (overLimit) void stop(); });

  return {
    list: <VoiceList notes={notes} onRemove={onRemove} disabled={state !== "idle"} />,
    button: state === "recording" || state === "stopping"
      ? <Button tone="danger" icon="stop" title={state === "stopping" ? "Keeping your recording…" : `Stop recording · ${clock(durationMillis)}`} disabled={state === "stopping"} onPress={() => void stop()} />
      : <Button tone="plain" icon="mic-outline" title={state === "starting" ? "Starting…" : "Record"} disabled={state === "starting"} onPress={() => void start()} />,
    problem: !!error && <Text accessibilityRole="alert" style={text.error}>{error}</Text>,
  };
}
/** Plays one recording at a time. Without `onRemove` the recordings can only be listened to. */
export function VoiceList({ notes, onRemove, disabled = false }: { notes: Props["notes"]; onRemove?: (id: string) => void; disabled?: boolean }) {
  const [playing, setPlaying] = useState<string | null>(null);
  useEffect(() => { if (disabled) setPlaying(null); }, [disabled]);
  return notes.map(note => <NoteRow key={note.id} note={note} active={playing === note.id} onPlay={active => setPlaying(active ? note.id : null)} onRemove={onRemove && (() => { setPlaying(null); onRemove(note.id); })} disabled={disabled} />);
}

function NoteRow({ note, active, onPlay, onRemove, disabled }: { note: VoiceNote | VoiceRecording; active: boolean; onPlay: (active: boolean) => void; onRemove?: () => void; disabled: boolean }) {
  const db = useDatabase();
  const [position, setPosition] = useState(0);
  const [error, setError] = useState("");
  const finished = useRef(onPlay);
  useEffect(() => { finished.current = onPlay; });
  useEffect(() => {
    if (!active) { setPosition(0); return; }
    let stopped = false;
    let player: AudioPlayer | undefined;
    let release: (() => void) | undefined;
    void (async () => {
      try {
        const audio = "audio" in note ? note.audio : await getVoiceAudio(db, note.id);
        if (!audio) throw new Error("Missing audio");
        if (!audio.length) { if (!stopped) { setError("Still arriving from your account. Try again after the next sync."); finished.current(false); } return; }
        const opened = await openAudio(note.id, audio, note.mimeType);
        if (stopped) { opened.release(); return; }
        release = opened.release;
        player = createAudioPlayer(opened.uri, { updateInterval: 250 });
        player.addListener("playbackStatusUpdate", status => {
          if (stopped) return;
          setPosition(status.currentTime * 1000);
          if (status.didJustFinish) finished.current(false);
        });
        player.play();
      } catch { if (!stopped) { setError("This recording could not be played."); finished.current(false); } }
    })();
    return () => { stopped = true; player?.pause(); player?.remove(); release?.(); };
    // A note never changes once it is recorded.
  }, [active, db, note.id]);
  return <View style={[base.card, { flexDirection: "row", alignItems: "center", gap: 12, padding: 10, borderRadius: 14 }]}>
    <IconButton icon={active ? "stop" : "play"} label={active ? "Stop playing" : "Play voice note"} onPress={() => { if (!disabled) { setError(""); onPlay(!active); } }} />
    <View style={{ flex: 1 }}><Text style={text.label}>{active ? `${clock(position)} of ${clock(note.durationMs)}` : clock(note.durationMs)}</Text><Text style={text.small}>{error || momentLabel(note.recordedAt)}</Text></View>
    {onRemove && <IconButton icon="trash-outline" label="Remove voice note" onPress={onRemove} />}
  </View>;
}
