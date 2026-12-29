import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from "react";
import { Pressable, Text, View, type GestureResponderEvent, type TextStyle, type ViewStyle } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useSync } from "@/features/sync/SyncProvider";
import type { Menu, Place } from "@/hooks/useMenu";
import { useSite } from "@/hooks/useSite";
import { base, palette, serif, text, themed } from "@/lib/theme";
import { hovered, onWeb } from "@/lib/web";
import type { Workspace } from "@/types/entry";

/** A real link, so it can be opened in a new tab. A plain click stays in the page that is already open. */
function SiteLink({ menu, label, style, children, onOpen }: { menu: Menu; label: Place; style: (over: boolean) => ViewStyle | (ViewStyle | false)[]; children: (over: boolean) => ReactNode; onOpen?: () => void }) {
  const item = menu.items.find(place => place.label === label);
  if (!item) return null;
  return <Pressable accessibilityRole="link" {...onWeb({ href: item.href, "aria-current": menu.current === label ? "page" : undefined })} style={state => style(hovered(state))} onPress={event => {
    const click = event as GestureResponderEvent & Partial<MouseEvent>;
    if (click.metaKey || click.ctrlKey || click.shiftKey) return;
    event.preventDefault(); onOpen?.(); menu.open(label);
  }}>{state => children(hovered(state))}</Pressable>;
}

function TopLink({ menu, label }: { menu: Menu; label: Place }) {
  const on = menu.current === label;
  return <SiteLink menu={menu} label={label} style={() => [styles.topLink, on && { borderBottomColor: palette.green }]}>{over => <Text style={[styles.topText, (on || over) && { color: palette.green }]}>{label}</Text>}</SiteLink>;
}

/** The top of the website on a computer. `writing` leaves out Capture while an entry is being written. */
export function SiteHeader({ menu, area = "Personal", writing }: { menu: Menu; area?: Workspace; writing?: boolean }) {
  const router = useRouter();
  const { roomy } = useSite();
  const [more, setMore] = useState(false);
  const box = useRef<ComponentRef<typeof View>>(null);
  const inMore: Place[] = roomy ? ["Life threads", "Growth map"] : ["Monthly plan", "Life threads", "Growth map"];
  useEffect(() => {
    if (!more) return;
    const outside = (event: Event) => { if (!(box.current as unknown as HTMLElement | null)?.contains(event.target as Node)) setMore(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") setMore(false); };
    document.addEventListener("pointerdown", outside); document.addEventListener("focusin", outside); document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("focusin", outside); document.removeEventListener("keydown", escape); };
  }, [more]);
  const moreOn = inMore.some(label => label === menu.current);
  return <View role="banner" style={styles.header}>
    <View style={[site.inner, styles.headerRow]}>
      <SiteLink menu={menu} label="Overview" style={() => styles.brand}>{() => <><View style={styles.logo}><Ionicons name="leaf-outline" size={19} color="white" /></View><Text style={styles.brandText}>Persona.</Text></>}</SiteLink>
      <View role="navigation" aria-label="Main" style={styles.links}>
        {(["Overview", "Personal", "Work", "Timeline", "Wrapped"] as const).map(label => <TopLink key={label} menu={menu} label={label} />)}
        {roomy && <TopLink menu={menu} label="Monthly plan" />}
        <View ref={box}>
          <Pressable accessibilityRole="button" accessibilityLabel="More pages" accessibilityState={{ expanded: more }} onPress={() => setMore(!more)} style={[styles.topLink, moreOn && { borderBottomColor: palette.green }]}>{state => <><Text style={[styles.topText, (more || moreOn || hovered(state)) && { color: palette.green }]}>More</Text><Ionicons name={more ? "chevron-up" : "chevron-down"} size={14} color={palette.muted} /></>}</Pressable>
          {more && <View style={styles.menu}>{inMore.map(label => <SiteLink key={label} menu={menu} label={label} onOpen={() => setMore(false)} style={over => [styles.menuItem, over && { backgroundColor: palette.wash }]}>{() => <><Ionicons name={menu.items.find(item => item.label === label)?.icon} size={17} color={palette.green} /><Text style={text.label}>{label}</Text></>}</SiteLink>)}</View>}
        </View>
      </View>
      <TopLink menu={menu} label="Settings" />
      {!writing && <Pressable accessibilityRole="button" accessibilityLabel="Capture a moment" onPress={() => router.push({ pathname: "/entry/[id]", params: { id: "new", area } })} style={state => [styles.capture, hovered(state) && { opacity: 0.88 }]}><Ionicons name="add" size={18} color="white" /><Text style={styles.captureText}>{roomy ? "Capture a moment" : "Capture"}</Text></Pressable>}
    </View>
    {menu.asking && <View accessibilityRole="alert" style={styles.asking}><View style={[site.inner, styles.askingRow]}>
      <Text style={[text.body, { flex: 1 }]}><Text style={text.label}>Leave without saving?</Text> What you have not saved here will be lost.</Text>
      <Pressable accessibilityRole="button" onPress={() => menu.answer(true)} style={styles.answer}><Text style={[text.link, { color: palette.danger }]}>Leave</Text></Pressable>
      <Pressable accessibilityRole="button" onPress={() => menu.answer(false)} style={styles.answer}><Text style={text.link}>Stay here</Text></Pressable>
    </View></View>}
  </View>;
}

const columns: { title: string; places: Place[] }[] = [
  { title: "Your archive", places: ["Overview", "Personal", "Work", "Timeline"] },
  { title: "Look back", places: ["Wrapped", "Monthly plan", "Life threads", "Growth map"] },
  { title: "Your data", places: ["Settings", "Reminders and memories", "Backup and restore"] },
];
export function SiteFooter({ menu }: { menu: Menu }) {
  const { email, state } = useSync();
  return <View role="contentinfo" style={styles.footer}><View style={[site.inner, { gap: 32 }]}>
    <View style={{ flexDirection: "row", gap: 48 }}>
      <View style={{ flex: 1.6, gap: 10 }}><Text style={styles.brandText}>Persona.</Text><Text style={[text.body, { maxWidth: 280 }]}>A quiet space for the moments, goals, and little things that make up your life.</Text></View>
      {columns.map(({ title, places }) => <View key={title} role="navigation" aria-label={title} style={{ flex: 1, gap: 2 }}>
        <Text style={[text.label, { marginBottom: 6 }]}>{title}</Text>
        {places.map(label => <SiteLink key={label} menu={menu} label={label} style={() => styles.footLink}>{over => <Text style={[text.body, over && { color: palette.green, textDecorationLine: "underline" }]}>{label}</Text>}</SiteLink>)}
      </View>)}
    </View>
    <Text style={[text.small, styles.status]}>Private by default · {email ? state : "Stored on this device"}</Text>
  </View></View>;
}

/** The website's column, and the two sizes of type only a wide page has room for. */
export const site = themed(() => ({
  inner: { width: "100%", maxWidth: 1200, alignSelf: "center", paddingHorizontal: 40 },
  main: { flexGrow: 1, paddingTop: 40, paddingBottom: 72, gap: 28 },
  columns: { flexDirection: "row", alignItems: "flex-start", gap: 48 },
  display: { color: palette.ink, fontSize: 60, lineHeight: 66, fontWeight: "600", letterSpacing: -1.8, fontFamily: serif },
  lead: { color: palette.muted, fontSize: 18, lineHeight: 28 },
  article: { fontSize: 48, lineHeight: 55, letterSpacing: -1.3 },
}));
/** Stays in view beside a longer column. */
export const sticky = () => onWeb({ position: "sticky", top: 32, maxHeight: "calc(100vh - 136px)", overflowY: "auto" }) as ViewStyle & TextStyle;

const styles = themed(() => ({
  header: { zIndex: 10, backgroundColor: palette.paper, borderBottomWidth: 1, borderBottomColor: palette.line },
  headerRow: { height: 72, flexDirection: "row", alignItems: "center", gap: 28 },
  brand: { flexDirection: "row", alignItems: "center", gap: 9, minHeight: 44 },
  logo: { width: 34, height: 34, borderRadius: 10, backgroundColor: palette.fill, alignItems: "center", justifyContent: "center" },
  brandText: { color: palette.ink, fontSize: 24, fontWeight: "600", letterSpacing: -1, fontFamily: serif },
  links: { flex: 1, flexDirection: "row", gap: 24, marginLeft: 8 },
  topLink: { height: 72, flexDirection: "row", alignItems: "center", gap: 5, borderBottomWidth: 2, borderBottomColor: "transparent", paddingTop: 2 },
  topText: { color: palette.muted, fontSize: 15, fontWeight: "600" },
  menu: { ...base.card, position: "absolute", top: 64, left: -16, width: 210, padding: 8, borderRadius: 14, boxShadow: "0 12px 32px rgba(0, 0, 0, 0.14)" },
  menuItem: { minHeight: 44, borderRadius: 9, paddingHorizontal: 12, flexDirection: "row", alignItems: "center", gap: 10 },
  capture: { minHeight: 42, borderRadius: 21, paddingHorizontal: 18, backgroundColor: palette.fill, flexDirection: "row", alignItems: "center", gap: 6 },
  captureText: { color: "white", fontWeight: "700", fontSize: 14 },
  asking: { borderTopWidth: 1, borderTopColor: palette.line, backgroundColor: palette.wash },
  askingRow: { flexDirection: "row", alignItems: "center", gap: 24, minHeight: 56 },
  answer: { minHeight: 44, justifyContent: "center" },
  footer: { backgroundColor: palette.rail, borderTopWidth: 1, borderTopColor: palette.line, paddingTop: 48, paddingBottom: 28 },
  footLink: { minHeight: 30, justifyContent: "center" },
  status: { borderTopWidth: 1, borderTopColor: palette.line, paddingTop: 20 },
}));
