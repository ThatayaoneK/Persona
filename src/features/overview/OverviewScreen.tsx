import { Pressable, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { AppShell } from "@/components/AppShell";
import { ArchiveStatus, EntryList } from "@/components/EntryList";
import { Button, Section } from "@/components/ui";
import { PassedPlan } from "@/features/overview/PassedPlan";
import { lastAdded, summarise } from "@/features/overview/summary";
import { usePreferences } from "@/features/preferences/Preferences";
import { ReminderCards } from "@/features/reminders/ReminderCards";
import { UnsortedNote } from "@/features/unsorted/UnsortedNote";
import { useWrappedYears } from "@/features/wrapped/WrappedYears";
import { useArchive } from "@/hooks/useArchive";
import { useNow } from "@/hooks/useNow";
import { longDate, monthLabel, monthOf, toDateKey } from "@/lib/dates";
import { base, palette, serif, text, themed } from "@/lib/theme";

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
  const summary = summarise(entries, today, recent);
  return <AppShell screen="Overview">
    <View style={styles.hero}><Text style={text.eyebrow}>{longDate(today)}</Text><Text accessibilityRole="header" style={text.title}>{!name ? "Welcome to " : loading || entries.length ? "Welcome back, " : "Welcome, "}<Text style={{ color: palette.green, fontStyle: "italic" }}>{name || "Persona"}.</Text></Text><Text style={text.body}>A quiet space for the moments, goals, and little things that make up your life.</Text></View>
    <ArchiveStatus loading={loading} error={error} retry={() => void refresh()} />
    {!loading && !error && <>
      {wrapped && <View style={[styles.month, { marginTop: 0 }]}><Text style={[text.eyebrow, { color: palette.onDeepMuted }]}>Your year in review</Text><Text style={styles.monthTitle}>Your {lastYear} Wrapped is ready</Text><Button tone="plain" title="Open Wrapped" onPress={() => router.navigate("/(tabs)/wrapped")} /></View>}
      <View style={[styles.month, { marginTop: 0 }]}><Text style={[text.eyebrow, { color: palette.onDeepMuted }]}>{monthLabel(month)}</Text><Text style={styles.monthTitle}>{thisMonth ? `${thisMonth} ${thisMonth === 1 ? "entry" : "entries"} this month` : "A month to make space in"}</Text><Button tone="plain" title="Open monthly plan" onPress={() => router.push("/monthly-plan")} /></View>
      <ReminderCards entries={entries} now={now} />
      <PassedPlan entries={entries} today={today} onChanged={() => void refresh()} />
      <UnsortedNote count={entries.filter(entry => entry.extra.unsorted).length} />
      <Section title="At a glance"><View style={{ flexDirection: "row", gap: 8 }}>{stats.map(item => <Pressable key={item.label} accessibilityRole="button" accessibilityLabel={`${item.count} ${item.label}. Show in timeline`} onPress={() => showTimeline(item.show)} style={[base.card, styles.stat]}><Text style={styles.number}>{item.count}</Text><Text style={text.small}>{item.label}</Text></Pressable>)}</View></Section>
      {summary.upcoming.length > 0 && <Section title="Coming up"><EntryList files={files} entries={summary.upcoming} dateFor={entry => entry.targetDate} empty="" /></Section>}
      {summary.current.length > 0 && <Section title="In progress"><EntryList files={files} entries={summary.current} empty="" /></Section>}
      <Section title="Recent entries"><EntryList files={files} entries={recent} empty="Your archive is ready for its first moment." /><Button tone="plain" title="View timeline" onPress={() => showTimeline("all")} /></Section>
      {summary.remembered.length > 0 && <Section title="Worth remembering"><EntryList files={files} entries={summary.remembered} empty="" /></Section>}
    </>}
  </AppShell>;
}

const styles = themed(() => ({
  hero: { backgroundColor: palette.wash, borderRadius: 22, padding: 22, gap: 10 },
  stat: { flex: 1, padding: 12, gap: 6 }, number: { color: palette.ink, fontSize: 30, fontWeight: "600", fontFamily: serif },
  month: { backgroundColor: palette.deep, borderRadius: 18, padding: 20, gap: 12, marginTop: 10, alignItems: "flex-start" },
  monthTitle: { color: palette.onDeep, fontSize: 27, fontWeight: "600", fontFamily: serif },
}));
