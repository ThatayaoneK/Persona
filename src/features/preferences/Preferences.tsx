import { createContext, useCallback, useContext, useEffect, useState, type PropsWithChildren } from "react";
import { Appearance, View } from "react-native";
import { usePathname, useRootNavigationState, useRouter, type Href } from "expo-router";
import { useDatabase } from "@/features/archive/DatabaseProvider";
import { StatusBar } from "expo-status-bar";
import { SafeAreaView } from "react-native-safe-area-context";
import { passwordLink } from "@/features/account/passwordLink";
import { Start } from "@/features/preferences/Start";
import { Welcome } from "@/features/preferences/Welcome";
import { useSync } from "@/features/sync/SyncProvider";
import { onOtherTabChange } from "@/lib/tabs";
import { applyScheme, palette, type Scheme } from "@/lib/theme";
import { hasUnsaved } from "@/lib/unsaved";
import { getSetting, setSetting } from "@/services/database";

export type AppearanceChoice = "System" | "Light" | "Dark";
export type PreferenceValues = { name: string; /** YYYY-MM-DD, or empty. */ birthDate: string; appearance: AppearanceChoice; welcomed: boolean };
const defaults: PreferenceValues = { name: "", birthDate: "", appearance: "System", welcomed: false };
const toScheme = (choice: AppearanceChoice): Scheme => choice === "Dark" || (choice === "System" && Appearance.getColorScheme() === "dark") ? "dark" : "light";

type Preferences = PreferenceValues & { save: (next: Partial<PreferenceValues>) => Promise<boolean>; reset: () => void; /** Goes on without an account. */ startAlone: () => void };
const Context = createContext<Preferences | null>(null);
export function usePreferences(): Preferences {
  const value = useContext(Context);
  if (!value) throw new Error("usePreferences must be used inside PreferencesProvider");
  return value;
}

/** Account links can be the first thing a person opens, for example from an email, so they come before the welcome. */
const beforeWelcome = ["/account", "/reset-password"];
/** Opens the screen that comes next, once there is something to open it in. */
function OpenNext({ href }: { href: Href }) {
  const router = useRouter();
  const mounted = !!useRootNavigationState()?.key;
  useEffect(() => { if (mounted) router.navigate(href); }, [href, mounted, router]);
  return null;
}

/** Loads preferences before anything is drawn, then how to begin, the introduction once, and the app after it. */
export function PreferencesProvider({ children }: PropsWithChildren) {
  const db = useDatabase();
  const path = usePathname();
  const { email, profile, ready, welcomed: accountWelcomed, markWelcomed } = useSync();
  const [next, setNext] = useState<Href | null>(passwordLink && path !== "/reset-password" ? "/reset-password" : null);
  const [alone, setAlone] = useState(false);
  const [values, setValues] = useState<PreferenceValues | null>(null);
  // "System" is read when Persona opens or the choice changes. Redrawing later could lose unsaved words.
  const [scheme, setScheme] = useState<Scheme>("light");
  const show = useCallback((next: PreferenceValues) => {
    const wanted = toScheme(next.appearance);
    applyScheme(wanted); setScheme(wanted); setValues(next);
  }, []);
  useEffect(() => {
    // Preferences are not worth blocking the archive for, so a failed read falls back to the defaults.
    getSetting(db, "preferences", defaults).then(found => show({ ...defaults, ...found }), () => show({ ...defaults, welcomed: true }));
  }, [db, show]);
  // Another tab may have changed the name or colours, or erased everything. Unsaved words here come first.
  useEffect(() => onOtherTabChange(() => { if (!hasUnsaved()) getSetting(db, "preferences", defaults).then(found => show({ ...defaults, ...found }), () => undefined); }), [db, show]);
  const starting = !!values && !values.welcomed;
  const returning = starting && !!email && accountWelcomed;
  useEffect(() => {
    // Someone signing in to an account they already use has seen the introduction.
    if (!returning || !values || path === "/reset-password") return;
    const begun = { ...values, name: values.name || profile.name, birthDate: values.birthDate || profile.birthDate, welcomed: true };
    setSetting(db, "preferences", begun).then(() => { show(begun); if (path === "/account") setNext("/"); }, () => undefined);
  }, [db, path, profile, returning, show, values]);
  useEffect(() => { if (email && values?.welcomed && !accountWelcomed) markWelcomed(); }, [accountWelcomed, email, markWelcomed, values?.welcomed]);
  // The chosen screen is on view, so the choice is no longer needed.
  useEffect(() => { if (next && path === String(next).split("?")[0]) setNext(null); }, [next, path]);
  if (!values || (starting && !ready)) return <View style={{ flex: 1, backgroundColor: palette.paper }} />;
  const save = async (next: Partial<PreferenceValues>) => {
    const merged = { ...values, ...next };
    try { await setSetting(db, "preferences", merged); show(merged); return true; } catch { return false; }
  };
  // Choosing a new password after an emailed link comes before the introduction.
  const introduce = starting && !returning && path !== "/reset-password" && (!!email || alone);
  const open = !starting || returning || !!next || beforeWelcome.includes(path);
  return <Context.Provider value={{ ...values, save, startAlone: () => setAlone(true), reset: () => { setAlone(false); show(defaults); } }}>
    <SafeAreaView key={scheme} edges={["top", "left", "right"]} style={{ flex: 1, backgroundColor: palette.paper }}>
      <StatusBar style={scheme === "dark" ? "light" : "dark"} />
      {/* Stays in place under the introduction, because the account page may still be finishing an emailed link. */}
      <View style={{ flex: 1, display: open && !introduce ? "flex" : "none" }}>{open && children}</View>
      {introduce && <Welcome onDone={() => { setAlone(false); if (path === "/account") setNext("/"); }} />}
      {!introduce && !open && <Start onAlone={() => setAlone(true)} />}
      {open && next && <OpenNext href={next} />}
    </SafeAreaView>
  </Context.Provider>;
}
