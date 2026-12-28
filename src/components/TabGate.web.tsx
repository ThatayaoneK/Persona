import { useCallback, useEffect, useRef, useState, type PropsWithChildren } from "react";
import { Text, View } from "react-native";
import { Button } from "@/components/ui";
import { palette, text } from "@/lib/theme";
import { hasUnsaved } from "@/lib/unsaved";

const lock = "persona-archive";
const channelName = "persona-tabs";
type State = "checking" | "here" | "elsewhere" | "moving" | "busy" | "stuck";
const words: Record<Exclude<State, "checking" | "here">, string> = {
  elsewhere: "Your archive can be used in one tab at a time, so nothing is written twice.",
  moving: "Moving Persona to this tab…",
  busy: "The other tab has something that is not saved yet. Save or discard it there, then try again.",
  stuck: "The other tab did not answer. Close it, then try again.",
};

/** The browser gives the archive to one tab at a time. This lets a person move it to the tab they are looking at. */
export function TabGate({ children }: PropsWithChildren) {
  const [state, setState] = useState<State>("checking");
  const channel = useRef<BroadcastChannel | null>(null);
  const waiting = useRef<AbortController | null>(null);

  /** Holds the archive until this tab closes. Gives up after a while if another tab keeps it. */
  const claim = useCallback((patience: number, otherwise: State) => {
    const controller = new AbortController();
    waiting.current = controller;
    const timer = setTimeout(() => controller.abort(), patience);
    navigator.locks.request(lock, { signal: controller.signal }, () => {
      clearTimeout(timer);
      setState("here");
      return new Promise<never>(() => undefined);
    }).catch(() => { clearTimeout(timer); setState(now => now === "busy" ? now : otherwise); });
  }, []);

  useEffect(() => {
    if (!("locks" in navigator) || !("BroadcastChannel" in window)) { setState("here"); return; }
    channel.current = new BroadcastChannel(channelName);
    // A page that was just reloaded needs a moment to let go.
    claim(600, "elsewhere");
    return () => { waiting.current?.abort(); channel.current?.close(); };
  }, [claim]);
  useEffect(() => {
    const tabs = channel.current;
    if (!tabs) return;
    tabs.onmessage = ({ data }: MessageEvent<unknown>) => {
      if (data === "take" && state === "here") {
        if (hasUnsaved()) tabs.postMessage("busy");
        // Reloading closes the archive completely. This tab then finds it in use and says so.
        else window.location.reload();
      }
      if (data === "busy" && state === "moving") { setState("busy"); waiting.current?.abort(); }
    };
  }, [state]);

  if (state === "here") return children;
  if (state === "checking") return <View style={{ flex: 1, backgroundColor: palette.paper }} />;
  return <View role="main" style={{ flex: 1, justifyContent: "center", alignSelf: "center", maxWidth: 420, padding: 24, gap: 14 }}>
    <Text accessibilityRole="header" style={text.heading}>Persona is open in another tab</Text>
    <Text accessibilityLiveRegion="polite" style={text.body}>{words[state]}</Text>
    <Button title={state === "moving" ? "One moment…" : "Use it here"} disabled={state === "moving"} onPress={() => { setState("moving"); claim(5000, "stuck"); channel.current?.postMessage("take"); }} />
  </View>;
}
