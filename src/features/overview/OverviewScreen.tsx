import { Pressable, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { AppShell } from "@/components/AppShell";
import { ArchiveStatus, EntryList } from "@/components/EntryList";
import { site as wide } from "@/components/Site";
import { Button, Section } from "@/components/ui";
import { MemoryCard } from "@/features/memories/MemoryCard";
import { PassedPlan } from "@/features/overview/PassedPlan";
import { lastAdded, summarise } from "@/features/overview/summary";
import { usePreferences } from "@/features/preferences/Preferences";
import { ReminderCards } from "@/features/reminders/ReminderCards";
import { UnsavedNote } from "@/features/voice/UnsavedNote";
import { UnsortedNote } from "@/features/unsorted/UnsortedNote";
import { useWrappedYears } from "@/features/wrapped/WrappedYears";
import { useArchive } from "@/hooks/useArchive";
import { useNow } from "@/hooks/useNow";
import { useSite } from "@/hooks/useSite";
import { longDate, monthLabel, monthOf, toDateKey } from "@/lib/dates";
import { base, palette, serif, text, themed } from "@/lib/theme";
import { hovered } from "@/lib/web";

export function OverviewScreen() {
  const router = useRouter();
  const { entries, files, loading, error, refresh } = useArchive();
  const { name } = usePreferences();
  const now = useNow();
  const today = toDateKey(now);
  const month = monthOf(today);
  const thisMonth = entries.filter(entry => monthOf(entry.date) === month).length;
  const showTimeline = (show: "all" | "inProgress" | "achievements") => router.navigate({ pathname: "/(tabs)/timeline", params: { show, request: String(Date.now()) } });
  const stats = [
    { label: "Entries", count: entries.length, show: "all" },
    { label: "In progress", count: entries.filter(entry => entry.status === "In progress").length, show: "inProgress" },
    { label: "Reached", count: entries.filter(entry => entry.kind === "Achievement" && entry.status === "Completed").length, show: "achievements" },
  ] as const;
  // Mentioned through January, while the year is fresh. After that it is found in the menu.
  const lastYear = String(Number(today.slice(0, 4)) - 1);
  const wrapped = useWrappedYears().includes(lastYear) && month.endsWith("-01");
  const recent = lastAdded(entries, 4);
  const summary = summarise(entries, today);
  const { site } = useSite();
  const greeting = <>{!name ? "Welcome to " : loading || entries.length ? "Welcome back, " : "Welcome, "}<Text style={{ color: palette.green, fontStyle: "italic" }}>{name || "Persona"}.</Text></>;
  const tagline = "A quiet space for the moments, goals, and little things that make up your life.";
  const parts = {
    wrapped: wrapped && <View style={[styles.month, { marginTop: 0 }]}><Text style={[text.eyebrow, { color: palette.onDeepMuted }]}>Your year in review</Text><Text style={styles.monthTitle}>Your {lastYear} Wrapped is ready</Text><Button tone="plain" title="Open Wrapped" onPress={() => router.navigate("/(tabs)/wrapped")} /></View>,
    month: <View style={[styles.month, { marginTop: 0 }]}><Text style={[text.eyebrow, { color: palette.onDeepMuted }]}>{monthLabel(month)}</Text><Text style={styles.monthTitle}>{thisMonth ? `${thisMonth} ${thisMonth === 1 ? "entry" : "entries"} this month` : "A month to make space in"}</Text><Button tone="plain" title="Open monthly plan" onPress={() => router.push("/monthly-plan")} /></View>,
    reminders: <ReminderCards entries={entries} now={now} />,
    passed: <PassedPlan entries={entries} today={today} onChanged={() => void refresh()} />,
    unsaved: <UnsavedNote entries={entries} />,
    unsorted: <UnsortedNote count={entries.filter(entry => entry.extra.unsorted).length} />,
    upcoming: summary.upcoming.length > 0 && <Section title="Coming up"><EntryList files={files} entries={summary.upcoming} dateFor={entry => entry.targetDate} empty="" /></Section>,
    current: summary.current.length > 0 && <Section title="In progress"><EntryList files={files} entries={summary.current} empty="" /></Section>,
    recent: <Section title="Recent entries"><EntryList files={files} entries={recent} empty="Your archive is ready for its first moment." /><Button tone="plain" title="View timeline" onPress={() => showTimeline("all")} /></Section>,
    memory: <MemoryCard entries={entries} today={today} onChanged={() => void refresh()} />,
  };
  if (site) return <AppShell screen="Overview" hero={<View style={styles.band}><View style={[wide.inner, styles.bandRow]}>
    <View style={{ flex: 1, gap: 14 }}><Text style={text.eyebrow}>{longDate(today)}</Text><Text accessibilityRole="header" style={wide.display}>{greeting}</Text><Text style={[wide.lead, { maxWidth: 480 }]}>{tagline}</Text></View>
    {!loading && !error && <View role="group" aria-label="At a glance" style={{ flexDirection: "row" }}>{stats.map((item, i) => <Pressable key={item.label} accessibilityRole="button" accessibilityLabel={`${item.count} ${item.label}. Show in timeline`} onPress={() => showTimeline(item.show)} style={[styles.bandStat, i > 0 && { borderLeftWidth: 1, borderLeftColor: palette.line }, i === stats.length - 1 && { paddingRight: 0 }]}>{state => <><Text style={styles.bandNumber}>{item.count}</Text><Text style={[text.body, hovered(state) && { color: palette.green, textDecorationLine: "underline" }]}>{item.label}</Text></>}</Pressable>)}</View>}
  </View></View>}>
    <ArchiveStatus loading={loading} error={error} retry={() => void refresh()} />
    {!loading && !error && <View style={wide.columns}>
      <View style={{ flex: 1, minWidth: 0, gap: 28 }}>{parts.recent}{parts.upcoming}{parts.current}</View>
      <View style={styles.aside}>{parts.wrapped}{parts.month}{parts.unsaved}{parts.reminders}{parts.passed}{parts.unsorted}{parts.memory}</View>
    </View>}
  </AppShell>;
  return <AppShell screen="Overview">
    <View style={styles.hero}><Text style={text.eyebrow}>{longDate(today)}</Text><Text accessibilityRole="header" style={text.title}>{greeting}</Text><Text style={text.body}>{tagline}</Text></View>
    <ArchiveStatus loading={loading} error={error} retry={() => void refresh()} />
    {!loading && !error && <>
      {parts.wrapped}{parts.month}{parts.unsaved}{parts.reminders}{parts.passed}{parts.unsorted}
      <Section title="At a glance"><View style={{ flexDirection: "row", gap: 8 }}>{stats.map(item => <Pressable key={item.label} accessibilityRole="button" accessibilityLabel={`${item.count} ${item.label}. Show in timeline`} onPress={() => showTimeline(item.show)} style={[base.card, styles.stat]}><Text style={styles.number}>{item.count}</Text><Text style={text.small}>{item.label}</Text></Pressable>)}</View></Section>
      {parts.upcoming}{parts.current}{parts.recent}{parts.memory}
    </>}
  </AppShell>;
}

const styles = themed(() => ({
  hero: { backgroundColor: palette.wash, borderRadius: 22, padding: 22, gap: 10 },
  band: { backgroundColor: palette.wash, paddingVertical: 60 }, bandRow: { flexDirection: "row", alignItems: "flex-end", gap: 48 },
  bandStat: { paddingHorizontal: 24, gap: 4, alignItems: "flex-start" }, bandNumber: { color: palette.ink, fontSize: 44, lineHeight: 50, fontWeight: "600", fontFamily: serif },
  aside: { width: 340, gap: 20 },
  stat: { flex: 1, padding: 12, gap: 6 }, number: { color: palette.ink, fontSize: 30, fontWeight: "600", fontFamily: serif },
  month: { backgroundColor: palette.deep, borderRadius: 18, padding: 20, gap: 12, marginTop: 10, alignItems: "flex-start" },
  monthTitle: { color: palette.onDeep, fontSize: 27, fontWeight: "600", fontFamily: serif },
}));
