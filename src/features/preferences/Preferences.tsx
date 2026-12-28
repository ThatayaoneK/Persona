import { createContext, useCallback, useContext, useEffect, useState, type PropsWithChildren } from "react";
import { Appearance, View } from "react-native";
import { usePathname, useRootNavigationState, useRouter, type Href } from "expo-router";
import { useDatabase } from "@/features/archive/DatabaseProvider";
import { StatusBar } from "expo-status-bar";
import { SafeAreaView } from "react-native-safe-area-context";
import { Welcome } from "@/features/preferences/Welcome";
import { useSync } from "@/features/sync/SyncProvider";
import { onOtherTabChange } from "@/lib/tabs";
import { applyScheme, palette, type Scheme } from "@/lib/theme";
import { hasUnsaved } from "@/lib/unsaved";
import { getSetting, setSetting } from "@/services/database";

export type AppearanceChoice = "System" | "Light" | "Dark";
export type PreferenceValues = { name: string; appearance: AppearanceChoice; welcomed: boolean };
const defaults: PreferenceValues = { name: "", appearance: "System", welcomed: false };
const toScheme = (choice: AppearanceChoice): Scheme => choice === "Dark" || (choice === "System" && Appearance.getColorScheme() === "dark") ? "dark" : "light";

type Preferences = PreferenceValues & { save: (next: Partial<PreferenceValues>) => Promise<boolean>; reset: () => void };
const Context = createContext<Preferences | null>(null);
export function usePreferences(): Preferences {
  const value = useContext(Context);
  if (!value) throw new Error("usePreferences must be used inside PreferencesProvider");
  return value;
}

/** Account links can be the first thing a person opens, for example from an email, so they come before the welcome. */
const beforeWelcome = ["/account", "/reset-password"];
/** Opens the screen a person chose on the welcome, once there is something to open it in. */
function OpenNext({ href, onOpened }: { href: Href; onOpened: () => void }) {
  const router = useRouter();
  const mounted = !!useRootNavigationState()?.key;
  useEffect(() => { if (mounted) { router.push(href); onOpened(); } }, [href, mounted, onOpened, router]);
  return null;
}

/** Loads preferences before anything is drawn, then shows the welcome once and the app after it. */
export function PreferencesProvider({ children }: PropsWithChildren) {
  const db = useDatabase();
  const path = usePathname();
  const { email } = useSync();
  const [next, setNext] = useState<Href | null>(null);
  const opened = useCallback(() => setNext(null), []);
  const [values, setValues] = useState<PreferenceValues | null>(null);
  // "System" is read when Persona opens or the choice changes. Redrawing later could lose unsaved words.
  const [scheme, setScheme] = useState<Scheme>("light");
  const show = useCallback((next: PreferenceValues) => {
    const wanted = toScheme(next.appearance);
    applyScheme(wanted); setScheme(wanted); setValues(next);
  }, []);
  useEffect(() => {
    // Preferences are not worth blocking the archive for, so a failed read falls back to the defaults.
    getSetting(db, "preferences", defaults).then(show, () => show({ ...defaults, welcomed: true }));
  }, [db, show]);
  // Another tab may have changed the name or colours, or erased everything. Unsaved words here come first.
  useEffect(() => onOtherTabChange(() => { if (!hasUnsaved()) getSetting(db, "preferences", defaults).then(show, () => undefined); }), [db, show]);
  const signedInFirst = !!email && !!values && !values.welcomed;
  useEffect(() => {
    // Someone who signed in has already begun. They are not welcomed again.
    if (!signedInFirst || !values) return;
    const begun = { ...values, welcomed: true };
    setSetting(db, "preferences", begun).then(() => show(begun), () => undefined);
  }, [db, show, signedInFirst, values]);
  if (!values) return <View style={{ flex: 1, backgroundColor: palette.paper }} />;
  const save = async (next: Partial<PreferenceValues>) => {
    const merged = { ...values, ...next };
    try { await setSetting(db, "preferences", merged); show(merged); return true; } catch { return false; }
  };
  return <Context.Provider value={{ ...values, save, reset: () => show(defaults) }}>
    <SafeAreaView key={scheme} edges={["top", "left", "right"]} style={{ flex: 1, backgroundColor: palette.paper }}>
      <StatusBar style={scheme === "dark" ? "light" : "dark"} />
      {values.welcomed || signedInFirst || beforeWelcome.includes(path) ? children : <Welcome onStart={setNext} />}
      {values.welcomed && next && <OpenNext href={next} onOpened={opened} />}
    </SafeAreaView>
  </Context.Provider>;
}
