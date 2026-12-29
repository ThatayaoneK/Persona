import { createContext, useCallback, useContext, useEffect, useRef, useState, type ComponentRef, type PropsWithChildren, type ReactNode, type RefObject } from "react";
import { Dimensions, Keyboard, Platform, Pressable, ScrollView, Switch, Text, View, useWindowDimensions, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import { useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Sidebar } from "@/components/Sidebar";
import { SiteFooter, SiteHeader, site as wideStyles, sticky } from "@/components/Site";
import { useMenu } from "@/hooks/useMenu";
import { COLUMN, useSite } from "@/hooks/useSite";
import { choiceKeys, hovered, onWeb } from "@/lib/web";
import { WIDE, base, palette, text, themed } from "@/lib/theme";
import { addMonths, fullDate, isDateKey, longDate, monthGrid, monthLabel, monthNames, monthOf, timeLabel, todayKey } from "@/lib/dates";

export type IconName = keyof typeof Ionicons.glyphMap;

/** On the website a button is as wide as its words. In the app it fills the column. */
export const Fit = createContext(false);
export function Button({ title, label = title, onPress, disabled, icon, tone = "primary" }: { title: string; /** Says more than the title has room for. */ label?: string; onPress: () => void; disabled?: boolean; icon?: IconName; tone?: "primary" | "plain" | "danger" }) {
  const fit = useContext(Fit);
  const color = tone === "plain" ? palette.green : "white";
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!disabled }} disabled={disabled} onPress={onPress}
    style={state => [styles.button, fit && onWeb({ width: "fit-content" }), tone === "plain" && styles.plain, tone === "danger" && styles.danger, !disabled && hovered(state) && (tone === "plain" ? { backgroundColor: palette.wash } : { opacity: 0.88 }), (disabled || state.pressed) && { opacity: 0.6 }]}>
    {icon && <Ionicons name={icon} size={18} color={color} />}<Text style={[styles.buttonText, { color }]}>{title}</Text>
  </Pressable>;
}

function Choice({ label, selected, list, small, onPress, keys }: { label: string; selected: boolean; list?: boolean; small?: boolean; onPress: () => void; keys: object }) {
  return <Pressable {...keys} accessibilityRole="radio" accessibilityLabel={label} accessibilityState={{ checked: selected }} onPress={onPress} style={state => [styles.choice, list && styles.listed, small && { minHeight: 34, paddingHorizontal: 11 }, hovered(state) && { backgroundColor: palette.wash }, selected && styles.choiceSelected, list && selected && { borderColor: "transparent" }]}>
    <Text style={[styles.choiceText, selected && { color: palette.green }]}>{label}</Text>
  </Pressable>;
}
export function Choices<T extends string>({ label, values, selected, onSelect, names, list, small }: { label: string; values: readonly T[]; selected: T; onSelect: (value: T) => void; /** What to show in place of the values themselves. */ names?: Record<T, string>; /** One under another, for the side of a wide page. */ list?: boolean; /** For a mouse. */ small?: boolean }) {
  return <View accessibilityRole="radiogroup" accessibilityLabel={label} style={list ? { gap: 2 } : styles.wrap}>{values.map((value, i) => <Choice key={value} list={list} small={small} label={names?.[value] ?? value} selected={selected === value} onPress={() => onSelect(value)} keys={choiceKeys(i, values.indexOf(selected), values.length, next => onSelect(values[next]))} />)}</View>;
}

/** Asks before something that cannot be undone. Alert.alert does nothing on the web, so this is drawn in the page. */
export function Confirm({ question, detail, action, cancel = "Cancel", onConfirm, onCancel }: { question: string; detail: string; action: string; cancel?: string; onConfirm: () => void; onCancel: () => void }) {
  return <View accessibilityRole="alert" style={[base.card, styles.confirm]}>
    <Text style={text.label}>{question}</Text><Text style={text.body}>{detail}</Text>
    <View style={styles.wrap}><Button title={action} tone="danger" onPress={onConfirm} /><Button title={cancel} tone="plain" onPress={onCancel} /></View>
  </View>;
}

/** Names the browser tab after the screen in view. Entry titles stay out of it, because browsers keep a history. */
export function usePageTitle(title: string) {
  useFocusEffect(useCallback(() => { if (Platform.OS === "web") document.title = title === "Persona" ? title : `${title} · Persona`; }, [title]));
}
type Opened = ComponentRef<typeof View>;
/** Scrolls the page just enough to show something that opened below the edge of the screen. */
export const Reveal = createContext<(opened: Opened) => void>(() => undefined);
/** `covered` is how much of the bottom of the screen the menu takes. */
export function useReveal(frame: RefObject<ComponentRef<typeof ScrollView> | null>, covered = 0) {
  const offset = useRef(0);
  const reveal = useCallback((opened: Opened) => opened.measureInWindow((_x, y, _width, height) => {
    const hidden = y + height + 16 + covered - Dimensions.get("window").height;
    // Something taller than the screen is shown from its top.
    if (hidden > 0) frame.current?.scrollTo({ y: offset.current + Math.min(hidden, y - 90), animated: true });
  }), [covered, frame]);
  const onScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => { offset.current = event.nativeEvent.contentOffset.y; }, []);
  return { reveal, onScroll };
}
/** Page frame for screens opened on top of the tabs. */
export function Page({ backLabel, onBack, eyebrow, title, intro, tabTitle = title, bar, ownFocus, card, writing, side, article, children }: PropsWithChildren<{ backLabel: string; onBack: () => void; eyebrow?: string; title: string; intro?: string; /** For the browser tab, when the title itself is private. */ tabTitle?: string; /** Takes the place of the back link and stays in view while the rest scrolls. */ bar?: ReactNode; /** Set when a field on the page takes the focus itself. */ ownFocus?: boolean; /** Draws a short message as a card. */ card?: boolean; /** The menu leaves out Capture while an entry is being written. */ writing?: boolean; /** On the website, sits under the title at the side. Phones never draw it. */ side?: ReactNode; /** On the website, the title runs across the page and the page lays out the rest itself. */ article?: boolean }>) {
  usePageTitle(tabTitle);
  const { site, medium } = useSite();
  const menu = useMenu(tabTitle);
  const wide = useWindowDimensions().width >= WIDE;
  const frame = useRef<ComponentRef<typeof ScrollView>>(null);
  // A browser keeps the focus on the button that was pressed, which is now gone. Moving it here makes a screen reader say where it is.
  useEffect(() => { if (Platform.OS === "web" && !ownFocus) (frame.current?.getScrollableNode() as HTMLElement | undefined)?.focus({ preventScroll: true }); }, [ownFocus]);
  const { reveal, onScroll } = useReveal(frame);
  if (site) {
    const back = !bar && <Pressable accessibilityRole="button" accessibilityLabel={backLabel} onPress={onBack} style={styles.back}><Ionicons name="chevron-back" size={19} color={palette.green} /><Text style={text.link}>{backLabel}</Text></Pressable>;
    const heading = <>{!!eyebrow && <Text style={text.eyebrow}>{eyebrow}</Text>}<Text accessibilityRole="header" style={[text.title, article && wideStyles.article]}>{title}</Text>{!!intro && <Text style={[text.body, { fontSize: 15, lineHeight: 24 }]}>{intro}</Text>}</>;
    const content = <Fit.Provider value><Reveal.Provider value={reveal}>{children}</Reveal.Provider></Fit.Provider>;
    return <View style={{ flex: 1, backgroundColor: palette.paper }}>
      <SiteHeader menu={menu} writing={writing} />
      {bar && <View style={styles.siteBar}><View style={[wideStyles.inner, { gap: 8 }]}>{bar}</View></View>}
      <ScrollView ref={frame} onScroll={onScroll} scrollEventThrottle={50} role="main" aria-label={bar ? tabTitle : title} tabIndex={-1} style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled">
        {card ? <View style={{ flexGrow: 1 }}><View style={[styles.page, styles.pageCard, { alignSelf: "center", width: "100%" }]}>{heading}{content}</View></View>
          : article ? <View style={[wideStyles.inner, wideStyles.main, { gap: 16 }]}>{back}{heading}{content}</View>
          : <View style={[wideStyles.inner, wideStyles.main, wideStyles.columns]}>
            <View style={[styles.siteSide, sticky()]}>{back}{heading}{side}</View>
            <View style={styles.siteBody}>{content}</View>
          </View>}
        {!writing && <SiteFooter menu={menu} />}
      </ScrollView>
    </View>;
  }
  const page = <ScrollView ref={frame} onScroll={onScroll} scrollEventThrottle={50} role="main" aria-label={bar ? tabTitle : title} tabIndex={-1} style={{ flex: 1, backgroundColor: palette.paper }} contentContainerStyle={[styles.page, wide && styles.pageWide, medium && styles.pageMedium, card && styles.pageCard, card && medium && { alignSelf: "center", width: "100%" }]} keyboardShouldPersistTaps="handled">
    {!bar && <Pressable accessibilityRole="button" accessibilityLabel={backLabel} onPress={onBack} style={styles.back}><Ionicons name="chevron-back" size={19} color={palette.green} /><Text style={text.link}>{backLabel}</Text></Pressable>}
    {!!eyebrow && <Text style={text.eyebrow}>{eyebrow}</Text>}
    <Text accessibilityRole="header" style={text.title}>{title}</Text>
    {!!intro && <Text style={text.body}>{intro}</Text>}
    <Fit.Provider value={medium}><Reveal.Provider value={reveal}>{children}</Reveal.Provider></Fit.Provider>
  </ScrollView>;
  const body = bar ? <View style={{ flex: 1, minWidth: 0, backgroundColor: palette.paper }}><View style={[styles.bar, wide && styles.barWide, medium && styles.pageMedium]}>{bar}</View>{page}</View> : page;
  return wide ? <View style={{ flex: 1, flexDirection: "row", backgroundColor: palette.paper }}><Sidebar current={tabTitle} writing={writing} />{body}</View> : body;
}
export function Section({ title, children }: { title: string; children: ReactNode }) {
  return <View style={{ gap: 10, marginTop: 10 }}><Text accessibilityRole="header" style={text.heading}>{title}</Text>{children}</View>;
}

export function MonthSwitcher({ month, onChange }: { month: string; onChange: (month: string) => void }) {
  const [choosing, setChoosing] = useState(false);
  return <View style={{ gap: 8 }}><View style={styles.switcher}>
    <IconButton icon="chevron-back" label="Previous month" onPress={() => onChange(addMonths(month, -1))} />
    <Pressable accessibilityRole="button" accessibilityLabel={`${monthLabel(month)}. Choose another month`} accessibilityState={{ expanded: choosing }} onPress={() => setChoosing(!choosing)} style={styles.monthButton}>
      <Text style={text.label}>{monthLabel(month)}</Text><Ionicons name={choosing ? "chevron-up" : "chevron-down"} size={15} color={palette.muted} />
    </Pressable>
    <IconButton icon="chevron-forward" label="Next month" onPress={() => onChange(addMonths(month, 1))} />
  </View>
  {choosing && <MonthPicker month={month} onPick={next => { setChoosing(false); onChange(next); }} />}
  </View>;
}
const yearsShown = 12;
/** Goes straight to any month, however long ago. The year opens a list of years. */
function MonthPicker({ month, onPick }: { month: string; onPick: (month: string) => void }) {
  const [year, setYear] = useState(Number(month.slice(0, 4)));
  const [years, setYears] = useState(false);
  const step = (by: number) => setYear(now => Math.min(9999, Math.max(1000, now + by * (years ? yearsShown : 1))));
  // Ends a little after the year in view, because most people look back.
  const list = Array.from({ length: yearsShown }, (_, i) => year - yearsShown + 2 + i);
  const cell = (label: string, name: string, on: boolean, press: () => void) => <Pressable key={name} accessibilityRole="button" accessibilityLabel={on ? `${name}, chosen` : name} onPress={press} style={[styles.pick, on && { backgroundColor: palette.fill }]}><Text style={{ color: on ? "white" : palette.ink, fontWeight: "600" }}>{label}</Text></Pressable>;
  return <View style={{ gap: 6 }}>
    <View style={styles.switcher}>
      <IconButton icon="chevron-back" label={years ? "Earlier years" : "Previous year"} onPress={() => step(-1)} />
      <Pressable accessibilityRole="button" accessibilityLabel={`${year}. Choose another year`} accessibilityState={{ expanded: years }} onPress={() => setYears(!years)} style={styles.monthButton}><Text style={text.label}>{years ? `${list[0]} to ${list.at(-1)}` : year}</Text><Ionicons name={years ? "chevron-up" : "chevron-down"} size={15} color={palette.muted} /></Pressable>
      <IconButton icon="chevron-forward" label={years ? "Later years" : "Next year"} onPress={() => step(1)} />
    </View>
    <View style={styles.picks}>{years
      ? list.map(item => cell(String(item), String(item), item === year, () => { setYear(item); setYears(false); }))
      : monthNames.map((name, i) => { const key = `${year}-${String(i + 1).padStart(2, "0")}`; return cell(name.slice(0, 3), monthLabel(key), key === month, () => onPick(key)); })}</View>
  </View>;
}
export function IconButton({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.iconButton}><Ionicons name={icon} size={19} color={palette.ink} /></Pressable>;
}

/** A calendar built from native views, so it behaves the same on phones and the web. */
export function DateField({ label, value, onChange, optional, startOpen = false }: { label: string; value: string; onChange: (value: string) => void; optional?: boolean; startOpen?: boolean }) {
  const [open, setOpen] = useState(startOpen);
  const [month, setMonth] = useState(monthOf(value || todayKey()));
  const reveal = useContext(Reveal);
  const calendar = useRef<Opened>(null);
  useEffect(() => {
    if (!open) return;
    Keyboard.dismiss();
    // Measured once it is drawn and the keyboard has gone.
    const timer = setTimeout(() => { if (calendar.current) reveal(calendar.current); }, 250);
    return () => clearTimeout(timer);
  }, [open, reveal]);
  const pick = (next: string) => { onChange(next); setOpen(false); };
  return <View style={{ gap: 8 }}>
    <Text style={text.label}>{label}</Text>
    <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${value ? fullDate(value) : "not set"}. Change`} accessibilityState={{ expanded: open }} onPress={() => { setMonth(monthOf(value || todayKey())); setOpen(!open); }} style={styles.dateButton}>
      <Ionicons name="calendar-outline" size={18} color={palette.green} />
      <Text style={{ color: value ? palette.ink : palette.muted, flex: 1 }}>{value && isDateKey(value) ? fullDate(value) : "Not set"}</Text>
      <Ionicons name={open ? "chevron-up" : "chevron-down"} size={16} color={palette.muted} />
    </Pressable>
    {open && <View ref={calendar} style={[base.card, { padding: 12, gap: 8 }]}>
      <MonthSwitcher month={month} onChange={setMonth} />
      {monthGrid(month).map((week, i) => <View key={i} style={{ flexDirection: "row" }}>{week.map((day, j) => day
        ? <Pressable key={day} accessibilityRole="button" accessibilityLabel={day === value ? `${longDate(day)}, chosen` : longDate(day)} onPress={() => pick(day)} style={[styles.day, day === value && { backgroundColor: palette.fill }]}><Text style={{ color: day === value ? "white" : day === todayKey() ? palette.green : palette.ink, fontWeight: day === todayKey() ? "700" : "400" }}>{Number(day.slice(8))}</Text></Pressable>
        : <View key={j} style={styles.day} />)}</View>)}
      <View style={styles.wrap}><Button title="Today" tone="plain" onPress={() => pick(todayKey())} />{optional && !!value && <Button title="Clear date" tone="plain" onPress={() => pick("")} />}</View>
    </View>}
  </View>;
}

const styles = themed(() => ({
  button: { minHeight: 48, maxWidth: "100%", borderRadius: 13, paddingHorizontal: 16, paddingVertical: 8, backgroundColor: palette.fill, flexDirection: "row", gap: 8, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "transparent" },
  plain: { backgroundColor: palette.panel, borderColor: palette.line }, danger: { backgroundColor: palette.dangerFill },
  buttonText: { flexShrink: 1, textAlign: "center", fontWeight: "700", fontSize: 14 },
  choice: { borderWidth: 1, borderColor: palette.line, borderRadius: 24, minHeight: 48, maxWidth: "100%", justifyContent: "center", paddingHorizontal: 13, paddingVertical: 6 },
  choiceSelected: { backgroundColor: palette.wash, borderColor: palette.green }, choiceText: { color: palette.muted, fontSize: 13, fontWeight: "600" },
  listed: { minHeight: 36, borderRadius: 10, borderColor: "transparent" },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  confirm: { padding: 16, gap: 10, borderColor: palette.danger },
  page: { width: "100%", padding: 20, gap: 14, paddingBottom: 48 },
  pageWide: { maxWidth: 820, alignSelf: "center", paddingHorizontal: 36, paddingTop: 32, paddingBottom: 64 },
  pageMedium: { maxWidth: COLUMN, alignSelf: "center" },
  pageCard: { width: "auto", alignSelf: "stretch", maxWidth: 560, margin: 20, marginTop: 48, padding: 24, paddingHorizontal: 24, paddingTop: 24, paddingBottom: 24, borderRadius: 22, backgroundColor: palette.wash },
  bar: { width: "100%", paddingHorizontal: 20, paddingVertical: 10, gap: 8 },
  barWide: { maxWidth: 820, alignSelf: "center", paddingHorizontal: 36, paddingTop: 24 },
  siteBar: { paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: palette.line },
  siteSide: { width: 300, gap: 14 }, siteBody: { flex: 1, minWidth: 0, maxWidth: 760, gap: 16 },
  back: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start" },
  switcher: { flexDirection: "row", alignItems: "center", gap: 8 },
  monthButton: { flex: 1, minHeight: 44, flexDirection: "row", gap: 6, alignItems: "center", justifyContent: "center" },
  picks: { flexDirection: "row", flexWrap: "wrap" }, pick: { width: "25%", height: 46, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  iconButton: { width: 44, height: 44, borderRadius: 14, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.panel, alignItems: "center", justifyContent: "center" },
  dateButton: { ...base.field, flexDirection: "row", alignItems: "center", gap: 10 },
  day: { flex: 1, height: 42, borderRadius: 10, alignItems: "center", justifyContent: "center" },
}));

export function ToggleRow({ title, detail, value, onChange }: { title: string; detail?: string; value: boolean; onChange: (value: boolean) => void }) {
  return <View style={{ flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 12 }}>
    <View style={{ flex: 1, gap: 3 }}><Text style={text.label}>{title}</Text>{!!detail && <Text style={text.small}>{detail}</Text>}</View>
    <Switch accessibilityLabel={title} value={value} onValueChange={onChange} trackColor={{ true: palette.fill, false: palette.line }} thumbColor="white" />
  </View>;
}
/** Steps through the day in half hours. `value` is minutes after midnight. */
export function TimeStepper({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) {
  const step = (by: number) => onChange((value + by + 1440) % 1440);
  return <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
    <Text style={[text.label, { flex: 1 }]}>{label}</Text>
    <IconButton icon="remove" label={`${label} earlier`} onPress={() => step(-30)} />
    <Text accessibilityLiveRegion="polite" style={[text.label, { width: 76, textAlign: "center" }]}>{timeLabel(value)}</Text>
    <IconButton icon="add" label={`${label} later`} onPress={() => step(30)} />
  </View>;
}

export function CheckRow({ title, detail, checked, onChange }: { title: string; detail?: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return <Pressable accessibilityRole="checkbox" accessibilityLabel={detail ? `${title}. ${detail}` : title} accessibilityState={{ checked }} onPress={() => onChange(!checked)} style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 48, paddingVertical: 8 }}>
    <Ionicons name={checked ? "checkbox" : "square-outline"} size={23} color={checked ? palette.green : palette.muted} />
    <View style={{ flex: 1, gap: 2 }}><Text style={text.label}>{title}</Text>{!!detail && <Text style={text.small}>{detail}</Text>}</View>
  </Pressable>;
}
