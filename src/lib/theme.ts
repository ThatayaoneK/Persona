import { Platform, StyleSheet } from "react-native";

const light = {
  paper: "#f8f7f2", panel: "#fdfcf8", rail: "#f3f2ec", ink: "#222821", muted: "#5f665b", line: "#e7e6dd",
  /** `green` is for text and icons, `fill` for solid areas with white on them. */
  green: "#244633", fill: "#244633", wash: "#e6efe1", danger: "#a43e32", dangerFill: "#a43e32",
  deep: "#294936", onDeep: "#faf8ed", onDeepMuted: "#e0e8dc",
};
const dark: typeof light = {
  paper: "#1c211d", panel: "#222923", rail: "#202620", ink: "#f4f1e6", muted: "#b8c2b4", line: "#3b463d",
  green: "#c2dfbd", fill: "#315542", wash: "#303e32", danger: "#f0a195", dangerFill: "#a43e32",
  deep: "#294936", onDeep: "#faf8ed", onDeepMuted: "#e0e8dc",
};
export type Scheme = "light" | "dark";
let scheme: Scheme = "light";

/** The colours in use. Changing scheme redraws the app, so read these while rendering, not when a file loads. */
export const palette = { ...light };
export function applyScheme(next: Scheme) {
  scheme = next;
  Object.assign(palette, next === "dark" ? dark : light);
  if (Platform.OS === "web" && typeof document !== "undefined") {
    document.documentElement.style.colorScheme = next;
    document.documentElement.style.backgroundColor = document.body.style.backgroundColor = palette.paper;
  }
}
/** Like StyleSheet.create, but built once for each scheme. */
export function themed<const T extends Parameters<typeof StyleSheet.create>[0]>(create: () => T): T {
  const built: Partial<Record<Scheme, T>> = {};
  const styles = {} as T;
  for (const key of Object.keys(create()) as (keyof T)[]) Object.defineProperty(styles, key, { enumerable: true, get: () => (built[scheme] ??= StyleSheet.create(create()) as T)[key] });
  return styles;
}

/** The display face is only loaded on the web. Native falls back to the system font. */
export const serif = Platform.OS === "web" ? "'Source Serif 4', Georgia, serif" : undefined;
export const WIDE = 900;

export const base = themed(() => ({
  card: { backgroundColor: palette.panel, borderColor: palette.line, borderWidth: 1, borderRadius: 18 },
  field: { minHeight: 48, borderWidth: 1, borderColor: palette.line, borderRadius: 12, paddingHorizontal: 12, fontSize: 16, color: palette.ink, backgroundColor: palette.panel },
}));
export const text = themed(() => ({
  eyebrow: { color: palette.green, fontSize: 12, fontWeight: "700", letterSpacing: 1.4, textTransform: "uppercase" },
  title: { color: palette.ink, fontSize: 38, lineHeight: 44, fontWeight: "600", letterSpacing: -1, fontFamily: serif },
  heading: { color: palette.ink, fontSize: 24, fontWeight: "600", fontFamily: serif },
  body: { color: palette.muted, fontSize: 14, lineHeight: 21 },
  small: { color: palette.muted, fontSize: 12, lineHeight: 18 },
  label: { color: palette.ink, fontWeight: "700", fontSize: 14 },
  link: { color: palette.green, fontWeight: "700" },
  error: { color: palette.danger, fontSize: 14, lineHeight: 20 },
}));
