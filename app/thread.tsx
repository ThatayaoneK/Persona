import { useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ArchiveStatus } from "@/components/EntryList";
import { Button, CheckRow, Confirm, Page } from "@/components/ui";
import { useDatabase } from "@/features/archive/DatabaseProvider";
import { filterEntries, noFilters } from "@/features/archive/filters";
import { updateEntry } from "@/features/entry/updateEntry";
import { inThread, stepsOf, type Step } from "@/features/threads/thread";
import { ThreadForm } from "@/features/threads/ThreadForm";
import { useArchive } from "@/hooks/useArchive";
import { useBack } from "@/hooks/useBack";
import { fullDate, shortDate } from "@/lib/dates";
import { base, palette, serif, text, themed } from "@/lib/theme";
import { deleteEntry } from "@/services/database";
import { kindOf, type ArchiveEntry } from "@/types/entry";

export default function ThreadRoute() {
  const { id = "" } = useLocalSearchParams<{ id?: string }>();
  return <Thread key={id} id={id} />;
}
/** One life thread, told from its beginning. */
function Thread({ id }: { id: string }) {
  const db = useDatabase();
  const router = useRouter();
  const back = useBack();
  const { entries, threads, loading, error, refresh } = useArchive();
  const [open, setOpen] = useState<"" | "words" | "entries" | "delete">("");
  const [problem, setProblem] = useState("");
  const thread = threads.find(item => item.id === id);
  if (!thread) return <Page backLabel="Back" onBack={back} title={loading || error ? "Life thread" : "This thread is gone"}><ArchiveStatus loading={loading} error={error} retry={() => void refresh()} />{!loading && !error && <Text style={text.body}>It was deleted, or it is on another device that has not synced yet.</Text>}</Page>;
  const steps = stepsOf(inThread(entries, id));
  const belongs = (entry: ArchiveEntry) => !!entry.extra.threads?.includes(id);
  async function place(entry: ArchiveEntry, on: boolean) {
    setProblem("");
    try { await updateEntry(db, entry.id, now => ({ extra: { ...now.extra, threads: on ? [...now.extra.threads ?? [], id] : now.extra.threads?.filter(item => item !== id) } })); await refresh(); }
    catch { setProblem("That could not be saved. Please try again."); }
  }
  async function remove() {
    try { await deleteEntry(db, id); back(); } catch { setOpen(""); setProblem("This thread could not be deleted."); }
  }
  return <Page backLabel="Back" onBack={back} eyebrow="Life thread" title={thread.title} tabTitle="Life thread">
    {open === "words" ? <ThreadForm title={thread.title} note={thread.note} action="Save changes" onCancel={() => setOpen("")} onSave={async (title, note) => { await updateEntry(db, id, () => ({ title, note })); setOpen(""); await refresh(); }} />
      : !!thread.note && <Text selectable style={{ color: palette.ink, fontFamily: serif, fontSize: 19, lineHeight: 29 }}>{thread.note}</Text>}
    {steps.length ? <View style={{ marginTop: 6 }}>{steps.map((step, i) => <StepRow key={step.key} step={step} first={!i} last={i === steps.length - 1} onPress={() => router.push({ pathname: "/entry/[id]", params: { id: step.entry.id } })} />)}</View>
      : <Text style={text.body}>Add entries you already have, or write the first one. Any entry can belong: a wish, a small step, a change of mind.</Text>}
    {!!problem && <Text accessibilityRole="alert" style={text.error}>{problem}</Text>}
    {open === "entries" ? <ChooseEntries entries={entries} belongs={belongs} onChange={(entry, on) => void place(entry, on)} onDone={() => setOpen("")} />
      : <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        <Button icon="add" title="Write something new" onPress={() => router.push({ pathname: "/entry/[id]", params: { id: "new", thread: id } })} />
        <Button tone="plain" icon="list-outline" title="Choose entries" disabled={!entries.length} onPress={() => setOpen("entries")} />
        {open !== "words" && <Button tone="plain" icon="create-outline" title="Edit the name" onPress={() => setOpen("words")} />}
      </View>}
    {open === "delete" ? <Confirm question="Delete this thread?" detail="Its entries stay in your archive. Only the thread that joins them goes." action="Delete thread" cancel="Keep it" onConfirm={() => void remove()} onCancel={() => setOpen("")} />
      : <Button tone="plain" icon="trash-outline" title="Delete thread" onPress={() => setOpen("delete")} />}
  </Page>;
}

function StepRow({ step: { entry, date, text: words }, first, last, onPress }: { step: Step; first: boolean; last: boolean; onPress: () => void }) {
  const milestone = !!entry.extra.milestone && !words;
  const about = words ? `${words}. ${entry.title}` : `${milestone ? "Milestone. " : ""}${entry.title}. ${kindOf(entry)}`;
  return <Pressable accessibilityRole="button" accessibilityLabel={`${fullDate(date)}. ${about}`} onPress={onPress} style={({ pressed }) => [{ flexDirection: "row", gap: 14 }, pressed && { opacity: 0.65 }]}>
    <View style={{ width: 18, alignItems: "center" }}>
      <View style={[styles.line, { height: 8 }, first && { backgroundColor: "transparent" }]} />
      <View style={milestone ? styles.big : words ? styles.small : styles.dot} />
      <View style={[styles.line, { flex: 1 }, last && { backgroundColor: "transparent" }]} />
    </View>
    <View style={{ flex: 1, gap: 3, paddingBottom: 22 }}>
      <Text style={text.small}>{milestone ? "Milestone · " : ""}{shortDate(date)}</Text>
      {words ? <><Text style={{ color: palette.ink, fontSize: 15, lineHeight: 22 }}>{words}</Text><Text style={text.small}>{entry.title}</Text></>
        : <><Text style={[text.label, milestone && { fontFamily: serif, fontSize: 20, lineHeight: 26 }]}>{entry.title}</Text><Text style={text.small}>{kindOf(entry)}</Text>{!!entry.note && entry.note !== entry.title && <Text numberOfLines={3} style={text.body}>{entry.note}</Text>}</>}
    </View>
  </Pressable>;
}

function ChooseEntries({ entries, belongs, onChange, onDone }: { entries: ArchiveEntry[]; belongs: (entry: ArchiveEntry) => boolean; onChange: (entry: ArchiveEntry, on: boolean) => void; onDone: () => void }) {
  const [query, setQuery] = useState("");
  const found = filterEntries(entries, { ...noFilters, query });
  const shown = 12;
  return <View style={[base.card, { padding: 14, gap: 8 }]}>
    <TextInput accessibilityLabel="Find entries for this thread" value={query} onChangeText={setQuery} placeholder="Search your archive" placeholderTextColor={palette.muted} style={base.field} />
    {found.slice(0, shown).map(entry => <CheckRow key={entry.id} title={entry.title} detail={`${kindOf(entry)} · ${shortDate(entry.date)}`} checked={belongs(entry)} onChange={on => onChange(entry, on)} />)}
    {!found.length && <Text style={text.body}>No entries found.</Text>}
    {found.length > shown && <Text style={text.small}>Search to find the other {found.length - shown}.</Text>}
    <Button title="Done" onPress={onDone} />
  </View>;
}
const styles = themed(() => ({
  line: { width: 2, backgroundColor: palette.line },
  dot: { width: 12, height: 12, borderRadius: 6, borderWidth: 2, borderColor: palette.green, backgroundColor: palette.paper },
  small: { width: 7, height: 7, borderRadius: 4, backgroundColor: palette.muted },
  big: { width: 18, height: 18, borderRadius: 9, backgroundColor: palette.green },
}));
