import { useCallback, useEffect, useRef, useState, type ComponentRef, type PropsWithChildren, type ReactNode } from "react";
import { Platform, Pressable, ScrollView, Switch, Text, View, useWindowDimensions } from "react-native";
import { useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Sidebar } from "@/components/Sidebar";
import { choiceKeys } from "@/lib/web";
import { WIDE, base, palette, text, themed } from "@/lib/theme";
import { addMonths, isDateKey, longDate, monthGrid, monthLabel, monthOf, timeLabel, todayKey } from "@/lib/dates";

export type IconName = keyof typeof Ionicons.glyphMap;

export function Button({ title, label = title, onPress, disabled, icon, tone = "primary" }: { title: string; /** Says more than the title has room for. */ label?: string; onPress: () => void; disabled?: boolean; icon?: IconName; tone?: "primary" | "plain" | "danger" }) {
  const color = tone === "plain" ? palette.green : "white";
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!disabled }} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [styles.button, tone === "plain" && styles.plain, tone === "danger" && styles.danger, (disabled || pressed) && { opacity: 0.6 }]}>
    {icon && <Ionicons name={icon} size={18} color={color} />}<Text style={[styles.buttonText, { color }]}>{title}</Text>
  </Pressable>;
}

function Choice({ label, selected, onPress, keys }: { label: string; selected: boolean; onPress: () => void; keys: object }) {
  return <Pressable {...keys} accessibilityRole="radio" accessibilityLabel={label} accessibilityState={{ checked: selected }} onPress={onPress} style={[styles.choice, selected && styles.choiceSelected]}>
    <Text style={[styles.choiceText, selected && { color: palette.green }]}>{label}</Text>
  </Pressable>;
}
export function Choices<T extends string>({ label, values, selected, onSelect, names }: { label: string; values: readonly T[]; selected: T; onSelect: (value: T) => void; /** What to show in place of the values themselves. */ names?: Record<T, string> }) {
  return <View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.wrap}>{values.map((value, i) => <Choice key={value} label={names?.[value] ?? value} selected={selected === value} onPress={() => onSelect(value)} keys={choiceKeys(i, values.indexOf(selected), values.length, next => onSelect(values[next]))} />)}</View>;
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
/** Page frame for screens opened on top of the tabs. */
export function Page({ backLabel, onBack, eyebrow, title, intro, tabTitle = title, bar, ownFocus, card, writing, children }: PropsWithChildren<{ backLabel: string; onBack: () => void; eyebrow?: string; title: string; intro?: string; /** For the browser tab, when the title itself is private. */ tabTitle?: string; /** Takes the place of the back link and stays in view while the rest scrolls. */ bar?: ReactNode; /** Set when a field on the page takes the focus itself. */ ownFocus?: boolean; /** Draws a short message as a card. */ card?: boolean; /** The menu leaves out Capture while an entry is being written. */ writing?: boolean }>) {
  usePageTitle(tabTitle);
  const wide = useWindowDimensions().width >= WIDE;
  const frame = useRef<ComponentRef<typeof ScrollView>>(null);
  // A browser keeps the focus on the button that was pressed, which is now gone. Moving it here makes a screen reader say where it is.
  useEffect(() => { if (Platform.OS === "web" && !ownFocus) (frame.current?.getScrollableNode() as HTMLElement | undefined)?.focus({ preventScroll: true }); }, [ownFocus]);
  const page = <ScrollView ref={frame} role="main" aria-label={bar ? tabTitle : title} tabIndex={-1} style={{ flex: 1, backgroundColor: palette.paper }} contentContainerStyle={[styles.page, wide && styles.pageWide, card && styles.pageCard]} keyboardShouldPersistTaps="handled">
    {!bar && <Pressable accessibilityRole="button" accessibilityLabel={backLabel} onPress={onBack} style={styles.back}><Ionicons name="chevron-back" size={19} color={palette.green} /><Text style={text.link}>{backLabel}</Text></Pressable>}
    {!!eyebrow && <Text style={text.eyebrow}>{eyebrow}</Text>}
    <Text accessibilityRole="header" style={text.title}>{title}</Text>
    {!!intro && <Text style={text.body}>{intro}</Text>}
    {children}
  </ScrollView>;
  const body = bar ? <View style={{ flex: 1, minWidth: 0, backgroundColor: palette.paper }}><View style={[styles.bar, wide && styles.barWide]}>{bar}</View>{page}</View> : page;
  return wide ? <View style={{ flex: 1, flexDirection: "row", backgroundColor: palette.paper }}><Sidebar current={tabTitle} writing={writing} />{body}</View> : body;
}
export function Section({ title, children }: { title: string; children: ReactNode }) {
  return <View style={{ gap: 10, marginTop: 10 }}><Text accessibilityRole="header" style={text.heading}>{title}</Text>{children}</View>;
}

export function MonthSwitcher({ month, onChange }: { month: string; onChange: (month: string) => void }) {
  return <View style={styles.switcher}>
    <IconButton icon="chevron-back" label="Previous month" onPress={() => onChange(addMonths(month, -1))} />
    <Text style={[text.label, { flex: 1, textAlign: "center" }]}>{monthLabel(month)}</Text>
    <IconButton icon="chevron-forward" label="Next month" onPress={() => onChange(addMonths(month, 1))} />
  </View>;
}
export function IconButton({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.iconButton}><Ionicons name={icon} size={19} color={palette.ink} /></Pressable>;
}

/** A calendar built from native views, so it behaves the same on phones and the web. */
export function DateField({ label, value, onChange, optional, startOpen = false }: { label: string; value: string; onChange: (value: string) => void; optional?: boolean; startOpen?: boolean }) {
  const [open, setOpen] = useState(startOpen);
  const [month, setMonth] = useState(monthOf(value || todayKey()));
  const pick = (next: string) => { onChange(next); setOpen(false); };
  return <View style={{ gap: 8 }}>
    <Text style={text.label}>{label}</Text>
    <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${value ? `${longDate(value)}, ${value.slice(0, 4)}` : "not set"}. Change`} accessibilityState={{ expanded: open }} onPress={() => { setMonth(monthOf(value || todayKey())); setOpen(!open); }} style={styles.dateButton}>
      <Ionicons name="calendar-outline" size={18} color={palette.green} />
      <Text style={{ color: value ? palette.ink : palette.muted, flex: 1 }}>{value && isDateKey(value) ? `${longDate(value)}, ${value.slice(0, 4)}` : "Not set"}</Text>
      <Ionicons name={open ? "chevron-up" : "chevron-down"} size={16} color={palette.muted} />
    </Pressable>
    {open && <View style={[base.card, { padding: 12, gap: 8 }]}>
      <MonthSwitcher month={month} onChange={setMonth} />
      {monthGrid(month).map((week, i) => <View key={i} style={{ flexDirection: "row" }}>{week.map((day, j) => day
        ? <Pressable key={day} accessibilityRole="button" accessibilityLabel={day === value ? `${longDate(day)}, chosen` : longDate(day)} onPress={() => pick(day)} style={[styles.day, day === value && { backgroundColor: palette.fill }]}><Text style={{ color: day === value ? "white" : day === todayKey() ? palette.green : palette.ink, fontWeight: day === todayKey() ? "700" : "400" }}>{Number(day.slice(8))}</Text></Pressable>
        : <View key={j} style={styles.day} />)}</View>)}
      <View style={styles.wrap}><Button title="Today" tone="plain" onPress={() => pick(todayKey())} />{optional && !!value && <Button title="Clear date" tone="plain" onPress={() => pick("")} />}</View>
    </View>}
  </View>;
}

const styles = themed(() => ({
  button: { minHeight: 46, borderRadius: 13, paddingHorizontal: 16, backgroundColor: palette.fill, flexDirection: "row", gap: 8, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "transparent" },
  plain: { backgroundColor: palette.panel, borderColor: palette.line }, danger: { backgroundColor: palette.dangerFill },
  buttonText: { fontWeight: "700", fontSize: 14 },
  choice: { borderWidth: 1, borderColor: palette.line, borderRadius: 20, minHeight: 38, justifyContent: "center", paddingHorizontal: 13 },
  choiceSelected: { backgroundColor: palette.wash, borderColor: palette.green }, choiceText: { color: palette.muted, fontSize: 13, fontWeight: "600" },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  confirm: { padding: 16, gap: 10, borderColor: palette.danger },
  page: { width: "100%", padding: 20, gap: 14, paddingBottom: 48 },
  pageWide: { maxWidth: 820, alignSelf: "center", paddingHorizontal: 36, paddingTop: 32, paddingBottom: 64 },
  pageCard: { width: "auto", alignSelf: "stretch", maxWidth: 560, margin: 20, marginTop: 48, padding: 24, paddingHorizontal: 24, paddingTop: 24, paddingBottom: 24, borderRadius: 22, backgroundColor: palette.wash },
  bar: { width: "100%", paddingHorizontal: 20, paddingVertical: 10, gap: 8 },
  barWide: { maxWidth: 820, alignSelf: "center", paddingHorizontal: 36, paddingTop: 24 },
  back: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start" },
  switcher: { flexDirection: "row", alignItems: "center", gap: 8 },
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
