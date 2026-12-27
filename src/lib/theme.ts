import { Platform, StyleSheet } from "react-native";

export const palette = {
  paper: "#f8f7f2", panel: "#fdfcf8", rail: "#f3f2ec", ink: "#222821",
  muted: "#5f665b", line: "#e7e6dd", green: "#244633", wash: "#e6efe1",
  danger: "#a43e32", deep: "#294936", onDeep: "#faf8ed", onDeepMuted: "#e0e8dc",
} as const;
export type Palette = { [K in keyof typeof palette]: string };

/** The display face is only loaded on the web. Native falls back to the system font. */
export const serif = Platform.OS === "web" ? "Source Serif 4" : undefined;
export const WIDE = 900;

export const card = { backgroundColor: palette.panel, borderColor: palette.line, borderWidth: 1, borderRadius: 18 } as const;
export const text = StyleSheet.create({
  eyebrow: { color: palette.green, fontSize: 12, fontWeight: "700", letterSpacing: 1.4, textTransform: "uppercase" },
  title: { color: palette.ink, fontSize: 38, lineHeight: 44, fontWeight: "600", letterSpacing: -1, fontFamily: serif },
  heading: { color: palette.ink, fontSize: 24, fontWeight: "600", fontFamily: serif },
  body: { color: palette.muted, fontSize: 14, lineHeight: 21 },
  small: { color: palette.muted, fontSize: 12, lineHeight: 18 },
  label: { color: palette.ink, fontWeight: "700", fontSize: 14 },
  link: { color: palette.green, fontWeight: "700" },
  error: { color: palette.danger, fontSize: 14, lineHeight: 20 },
});
