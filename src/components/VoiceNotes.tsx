import { useEffect, useRef, useState, type RefObject } from "react";
import { Text, View } from "react-native";
import { createAudioPlayer, type AudioPlayer } from "expo-audio";
import { useDatabase } from "@/features/archive/DatabaseProvider";
import { Button, IconButton } from "@/components/ui";
import { momentLabel } from "@/lib/dates";
import { newId } from "@/lib/ids";
import { base, text } from "@/lib/theme";
import { useUnsaved } from "@/lib/unsaved";
import { maxRecordingMs, openAudio, startMicrophone, stopMicrophone } from "@/services/audio";
import { beginRecording, keepDraftFile, keepPiece, removeDraftFile, wholeRecording } from "@/services/captures";
import { getVoiceAudio } from "@/services/database";
import { startRecorder } from "@/services/recorder";
import { MicrophoneError, type MicrophoneProblem, type Recorder, type StopReason } from "@/services/recording";
import type { VoiceNote, VoiceRecording } from "@/types/entry";

/** What the device said, short enough to read out or send. */
const reasonOf = (problem: unknown) => (problem instanceof Error ? problem.message : String(problem)).split("\n")[0].slice(0, 160);
const clock = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`;
const microphoneHelp: Record<MicrophoneProblem, string> = {
  denied: "Persona can’t use the microphone. Allow it in your device or browser settings, then try again. You can also write instead.",
  missing: "No microphone was found. Connect one and try again, or write instead.",
  busy: "The microphone could not be used. Another app may be using it, for example a call. Close it and try again.",
  unsupported: "This browser cannot record sound. You can write instead, or attach a recording as a file.",
};
/** After this long with nothing but silence, it says so while there is still time to do something about it. */
const silenceMs = 5000;

type Session = { id: string; recorder: Recorder; pieces: Uint8Array[]; recordedAt: string; writing: Promise<unknown>; unsafe: boolean; over: boolean; tick: ReturnType<typeof setInterval> };
type Props = { notes: (VoiceNote | VoiceRecording)[]; /** The form it belongs to, where it is kept while someone speaks. */ draft: string; onAdd: (note: VoiceRecording) => void; onRemove: (id: string) => void; onRecording: (active: boolean) => void; /** True once the person chose to lose what is on this form. */ letGo: RefObject<boolean> };
/** The recordings, the button and any problem, for a screen to place where it needs them. */
export function useVoiceNotes({ notes, draft, onAdd, onRemove, onRecording, letGo }: Props) {
  const db = useDatabase();
  const [state, setState] = useState<"idle" | "starting" | "recording" | "stopping">("idle");
  const [elapsed, setElapsed] = useState(0);
  const [hint, setHint] = useState("");
  const [error, setError] = useState("");
  const session = useRef<Session | null>(null);
  const mounted = useRef(true);
  const calls = useRef({ onAdd, onRecording });
  calls.current = { onAdd, onRecording };
  useUnsaved(state !== "idle");

  async function start() {
    if (session.current || state !== "idle") return;
    setError(""); setHint(""); setState("starting");
    const id = newId(), pieces: Uint8Array[] = [];
    let made: Session | undefined, early: StopReason | undefined;
    try {
      if (!await startMicrophone()) throw new MicrophoneError("denied");
      const recordedAt = new Date().toISOString();
      const recorder = await startRecorder({
        onPiece: (data, durationMs) => {
          const n = pieces.push(data) - 1;
          if (!made) return;
          const current = made;
          current.writing = current.writing.then(() => keepPiece(db, id, n, data, durationMs)).catch(() => {
            // Most likely there is no storage left. What was said is still in memory, so it ends here, while it can still be saved.
            if (!current.unsafe && !current.over) { current.unsafe = true; void finish("full"); }
          });
        },
        onStopped: reason => { if (made) void finish(reason); else early = reason; },
      });
      const tick = setInterval(() => {
        const ms = recorder.elapsedMs();
        setElapsed(ms);
        setHint(made?.unsafe ? "This device could not start keeping the recording. You can go on, but do not close Persona before you save." : ms > silenceMs && !recorder.heardSomething() ? "Persona can’t hear anything. Check that the microphone is not muted or blocked." : "");
        if (ms >= maxRecordingMs) void finish("long");
      }, 250);
      made = { id, recorder, pieces, recordedAt, unsafe: false, over: false, tick, writing: beginRecording(db, draft, { id, recordedAt, mimeType: recorder.mimeType }).then(async () => {
        for (const [n, data] of pieces.entries()) await keepPiece(db, id, n, data, recorder.elapsedMs());
      }).catch(() => { if (made) made.unsafe = true; }) };
      session.current = made;
      // The screen was left while the phone was still asking for permission.
      if (!mounted.current) { await finish("left"); return; }
      setElapsed(0); setState("recording"); calls.current.onRecording(true);
      if (early) void finish(early);
    } catch (problem) {
      void stopMicrophone().catch(() => undefined);
      if (!mounted.current) return;
      setError(problem instanceof MicrophoneError ? `${microphoneHelp[problem.problem]}${problem.problem === "busy" && problem.reason ? ` (${problem.reason.slice(0, 160)})` : ""}` : `${microphoneHelp.busy} (${reasonOf(problem)})`); setState("idle");
    }
  }
  /** Ends a recording, whoever ended it. What was heard until then is always kept. */
  async function finish(why: "pressed" | "left" | "full" | "long" | StopReason) {
    const current = session.current;
    if (!current || current.over) return;
    current.over = true; clearInterval(current.tick);
    if (mounted.current) { setState("stopping"); setHint(""); }
    let problem = "";
    try {
      await current.recorder.stop();
      await current.writing;
      if (!current.pieces.length) throw new Error("No sound arrived");
      const durationMs = Math.max(1, current.recorder.elapsedMs());
      const { mimeType } = current.recorder;
      const recording: VoiceRecording = { id: current.id, name: "", recordedAt: current.recordedAt, durationMs, mimeType, audio: wholeRecording(current.pieces, mimeType) };
      if (mounted.current) calls.current.onAdd(recording);
      // The form is gone, so it waits there until the form opens again.
      else await keepDraftFile(db, draft, { ...recording, transcript: "", keep: true });
      if (why === "full") problem = "This device is out of storage, so recording stopped. What you said so far is here. Save the entry before you close Persona.";
      if (why === "taken") problem = "Your device stopped the recording, for example for a call. What you said until then is kept here.";
      if (why === "long") problem = `A recording can be ${maxRecordingMs / 60000} minutes long. This one is kept, and you can start another.`;
    } catch (failure) {
      if (current.pieces.length === 0) void removeDraftFile(db, current.id).catch(() => undefined);
      problem = `No sound reached Persona, so there is nothing to keep. Check that another app is not using the microphone, then try again. (${reasonOf(failure)})`;
    } finally {
      session.current = null;
      void stopMicrophone().catch(() => undefined);
      if (mounted.current) { setError(problem); setState("idle"); calls.current.onRecording(false); }
    }
  }
  /** Ends a recording without keeping it. */
  async function discard() {
    const current = session.current;
    if (!current || current.over) return;
    current.over = true; clearInterval(current.tick); session.current = null;
    await current.recorder.stop().catch(() => undefined);
    await current.writing.catch(() => undefined);
    await removeDraftFile(db, current.id).catch(() => undefined);
    void stopMicrophone().catch(() => undefined);
  }
  // Leaving the screen turns the microphone off and keeps what was said.
  const ending = useRef(() => {});
  ending.current = () => void (letGo.current ? discard() : finish("left"));
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; ending.current(); }; }, []);

  return {
    list: <VoiceList notes={notes} onRemove={onRemove} disabled={state !== "idle"} />,
    button: state === "recording" || state === "stopping"
      ? <Button tone="danger" icon="stop" title={state === "stopping" ? "Keeping your recording…" : `Stop recording · ${clock(elapsed)}`} disabled={state === "stopping"} onPress={() => void finish("pressed")} />
      : <Button tone="plain" icon="mic-outline" title={state === "starting" ? "Starting…" : "Record"} disabled={state === "starting"} onPress={() => void start()} />,
    problem: <>
      {state === "recording" && !hint && <Text style={text.small}>Just talk. What you say is kept on this device as you speak.</Text>}
      {!!hint && <Text accessibilityRole="alert" style={text.error}>{hint}</Text>}
      {!!error && <Text accessibilityRole="alert" style={text.error}>{error}</Text>}
    </>,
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
