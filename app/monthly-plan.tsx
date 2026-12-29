import { useState } from "react";
import { Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useDatabase } from "@/features/archive/DatabaseProvider";
import { ArchiveStatus, EntryList } from "@/components/EntryList";
import { MonthlyReflection } from "@/components/MonthlyReflection";
import { Button, MonthSwitcher, Page, Section } from "@/components/ui";
import { viewMonth } from "@/features/monthly/plan";
import { useArchive } from "@/hooks/useArchive";
import { useBack } from "@/hooks/useBack";
import { useSite } from "@/hooks/useSite";
import { addMonths, monthLabel, monthOf, todayKey } from "@/lib/dates";
import { newId } from "@/lib/ids";
import { base, text } from "@/lib/theme";
import { carryForward } from "@/services/database";
import type { ArchiveEntry, EntryKind } from "@/types/entry";

export default function MonthlyPlanRoute() {
  const db = useDatabase();
  const router = useRouter();
  const back = useBack();
  const { site } = useSite();
  const { month: asked = "" } = useLocalSearchParams<{ month?: string }>();
  const [month, setMonth] = useState(/^\d{4}-(0[1-9]|1[0-2])$/.test(asked) ? asked : monthOf(todayKey()));
  const [carrying, setCarrying] = useState(false);
  const [problem, setProblem] = useState("");
  const { entries, files, loading, error, refresh } = useArchive();
  const previous = addMonths(month, -1);
  const view = viewMonth(entries, month, previous);
  const add = (kind: EntryKind) => router.push({ pathname: "/entry/[id]", params: { id: "new", kind, month } });

  async function carry(items: ArchiveEntry[]) {
    setCarrying(true); setProblem("");
    try {
      await carryForward(db, items.map(({ id }) => ({ id, update: { id: newId(), date: todayKey(), text: `Carried forward from ${monthLabel(previous)} to ${monthLabel(month)}` } })), month);
      await refresh();
    } catch { setProblem("These could not be carried forward. Nothing was changed."); }
    finally { setCarrying(false); }
  }

  const switcher = <MonthSwitcher month={month} onChange={next => { setProblem(""); setMonth(next); }} />;
  const review = month <= monthOf(todayKey()) && <Button tone="plain" icon="sparkles-outline" title={`See ${monthLabel(month)} in review`} onPress={() => router.push({ pathname: "/review", params: { period: month } })} />;
  return <Page side={<>{switcher}{!loading && !error && review}</>} backLabel="Back to archive" onBack={back} eyebrow="Your month" title="Monthly plan" intro="What you would like to make space for. These are intentions, not deadlines.">
    {!site && switcher}
    <ArchiveStatus loading={loading} error={error} retry={() => void refresh()} />
    {!loading && !error && <>
      {view.toCarry.length > 0 && <View style={[base.card, { padding: 16, gap: 10 }]}>
        <Text style={text.label}>Still open from {monthLabel(previous)}</Text>
        <Text style={text.body}>Bring these into {monthLabel(month)} if they still matter. They also stay in the earlier month.</Text>
        {view.toCarry.map(entry => <View key={entry.id} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}><Text style={[text.body, { flex: 1 }]}>{entry.title}</Text><Button tone="plain" title="Carry forward" disabled={carrying} onPress={() => void carry([entry])} /></View>)}
        {view.toCarry.length > 1 && <Button title={`Carry all ${view.toCarry.length} forward`} disabled={carrying} onPress={() => void carry(view.toCarry)} />}
      </View>}
      {!!problem && <Text accessibilityRole="alert" style={text.error}>{problem}</Text>}
      <Section title="What I want to do">
        <EntryList files={files} entries={view.plans} empty="Nothing planned for this month. A curiosity can stay a curiosity. It does not need to become a plan." />
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}><Button icon="add" title="Add something I want to do" onPress={() => add("Intention")} /><Button tone="plain" icon="add" title="Add a commitment" onPress={() => add("Commitment")} /></View>
      </Section>
      {view.activities.length > 0 && <Section title="What I did and learned"><EntryList files={files} entries={view.activities} empty="" /></Section>}
      <Section title="What I reached"><EntryList files={files} entries={view.achievements} empty="Planned or unexpected, anything you are glad you reached belongs here." /><Button tone="plain" icon="add" title="Add something I reached" onPress={() => add("Achievement")} /></Section>
      <MonthlyReflection month={month} />
      {!site && review}
    </>}
  </Page>;
}
