import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { ArchiveStatus } from "@/components/EntryList";
import { Button, Page } from "@/components/ui";
import { useDatabase } from "@/features/archive/DatabaseProvider";
import { inThread } from "@/features/threads/thread";
import { ThreadForm } from "@/features/threads/ThreadForm";
import { useArchive } from "@/hooks/useArchive";
import { useBack } from "@/hooks/useBack";
import { monthLabel, monthOf, todayKey } from "@/lib/dates";
import { newId } from "@/lib/ids";
import { base, text } from "@/lib/theme";
import { saveEntry } from "@/services/database";
import { noDetails, type ArchiveEntry } from "@/types/entry";

function span(entries: ArchiveEntry[]): string {
  if (!entries.length) return "Nothing in it yet";
  const [first, last] = [monthOf(entries[0].date), monthOf(entries[entries.length - 1].date)];
  return `${entries.length} ${entries.length === 1 ? "entry" : "entries"} · ${monthLabel(first)}${first === last ? "" : ` to ${monthLabel(last)}`}`;
}
/** Every life thread, the one that moved last first. */
export default function ThreadsRoute() {
  const db = useDatabase();
  const router = useRouter();
  const back = useBack();
  const { entries, threads, loading, error, refresh } = useArchive();
  const [adding, setAdding] = useState(false);
  async function add(title: string, note: string) {
    const id = newId();
    await saveEntry(db, { ...noDetails, extra: { thread: true }, id, title, note, area: "Personal", kind: "Activity", status: "Completed", progress: 100, date: todayKey(), startDate: "", targetDate: "", completedDate: "", updatedAt: new Date().toISOString(), history: [], plannedMonths: [] }, [{ id: newId(), date: todayKey(), text: "Added" }]);
    setAdding(false);
    router.push({ pathname: "/thread", params: { id } });
  }
  const rows = threads.map(thread => ({ thread, members: inThread(entries, thread.id) })).sort((a, b) => (b.members.at(-1)?.date ?? b.thread.date).localeCompare(a.members.at(-1)?.date ?? a.thread.date));
  return <Page backLabel="Back" onBack={back} eyebrow="Your archive" title="Life threads" intro="A thread follows one part of your life across time: how it began, what you tried, where it changed, and where it led.">
    <ArchiveStatus loading={loading} error={error} retry={() => void refresh()} />
    {!loading && !error && <>
      {rows.map(({ thread, members }) => <Pressable key={thread.id} accessibilityRole="button" accessibilityLabel={`${thread.title}. ${span(members)}`} onPress={() => router.push({ pathname: "/thread", params: { id: thread.id } })} style={({ pressed }) => [base.card, { padding: 16, gap: 6 }, pressed && { opacity: 0.65 }]}>
        <Text style={text.heading}>{thread.title}</Text>
        {!!thread.note && <Text numberOfLines={2} style={text.body}>{thread.note}</Text>}
        <Text style={text.small}>{span(members)}</Text>
      </Pressable>)}
      {adding ? <ThreadForm action="Start it" onSave={add} onCancel={() => setAdding(false)} /> : <Button tone={rows.length ? "plain" : "primary"} icon="add" title="Start a life thread" onPress={() => setAdding(true)} />}
    </>}
  </Page>;
}
