import { createContext, useCallback, useContext, useEffect, useState, type PropsWithChildren } from "react";
import { Appearance, View } from "react-native";
import { useSQLiteContext } from "expo-sqlite";
import { StatusBar } from "expo-status-bar";
import { SafeAreaView } from "react-native-safe-area-context";
import { Welcome } from "@/features/preferences/Welcome";
import { applyScheme, palette, type Scheme } from "@/lib/theme";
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

/** Loads preferences before anything is drawn, then shows the welcome once and the app after it. */
export function PreferencesProvider({ children }: PropsWithChildren) {
  const db = useSQLiteContext();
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
  if (!values) return <View style={{ flex: 1, backgroundColor: palette.paper }} />;
  const save = async (next: Partial<PreferenceValues>) => {
    const merged = { ...values, ...next };
    try { await setSetting(db, "preferences", merged); show(merged); return true; } catch { return false; }
  };
  return <Context.Provider value={{ ...values, save, reset: () => show(defaults) }}>
    <SafeAreaView key={scheme} edges={["top", "left", "right"]} style={{ flex: 1, backgroundColor: palette.paper }}>
      <StatusBar style={scheme === "dark" ? "light" : "dark"} />
      {values.welcomed ? children : <Welcome />}
    </SafeAreaView>
  </Context.Provider>;
}
