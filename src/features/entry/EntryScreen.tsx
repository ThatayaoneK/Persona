import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { FileList } from "@/components/Attachments";
import { LinkedEntries } from "@/components/LinkedEntries";
import { Links } from "@/components/Links";
import { site as wide } from "@/components/Site";
import { Button, Confirm, Page, Section } from "@/components/ui";
import { VoiceList } from "@/components/VoiceNotes";
import { isAutomatic } from "@/features/archive/changes";
import { useDatabase } from "@/features/archive/DatabaseProvider";
import { AddUpdate, updateKey } from "@/features/entry/AddUpdate";
import { EditEntry, draftKey, filesKey } from "@/features/entry/EditEntry";
import { SortInto } from "@/features/unsorted/SortInto";
import { isUnfinished } from "@/features/monthly/plan";
import { useSync } from "@/features/sync/SyncProvider";
import { useArchive } from "@/hooks/useArchive";
import { useBack } from "@/hooks/useBack";
import { useSite } from "@/hooks/useSite";
import { fullDate, shortDate } from "@/lib/dates";
import { base, palette, serif, text } from "@/lib/theme";
import { clearDraftFiles } from "@/services/captures";
import { deleteEntry, getEntry, listVoiceNotes, setSetting } from "@/services/database";
import { getEntrySync, type EntrySync } from "@/services/sync";
import { kindOf, statusNames, type ArchiveEntry, type VoiceNote } from "@/types/entry";

type Loaded = { entry: ArchiveEntry; notes: VoiceNote[]; synced: EntrySync | null };
/** An entry opens as something to read. Changing it is a step of its own. */
export function EntryScreen({ id, edit = false }: { id: string; edit?: boolean }) {
  const db = useDatabase();
  const goBack = useBack();
  const { revision } = useSync();
  const { entries, threads } = useArchive();
  const [loaded, setLoaded] = useState<Loaded>();
  const [load, setLoad] = useState<"loading" | "ready" | "missing" | "failed">("loading");
  const [editing, setEditing] = useState(edit);
  const [saved, setSaved] = useState(false);
  const typed = useRef(false);
  const shown = useRef(-1);

  useEffect(() => {
    // Loads when asked to, and again when the archive changed elsewhere, unless something was typed here.
    if (load === "missing" || load === "failed" || (load === "ready" && (shown.current === revision || typed.current))) return;
    shown.current = revision;
    let active = true;
    Promise.all([getEntry(db, id), listVoiceNotes(db, id), getEntrySync(db, id)]).then(([entry, notes, synced]) => {
      if (!active || (load === "ready" && typed.current)) return;
      if (!entry) { setLoad("missing"); return; }
      setLoaded({ entry, notes, synced }); setLoad("ready");
    }).catch(() => { if (active) setLoad("failed"); });
    return () => { active = false; };
  }, [db, id, load, revision, editing]);

  if (load === "missing" || load === "failed" || !loaded) return <Page backLabel="Back" onBack={goBack} title={load === "missing" ? "Entry not found" : load === "failed" ? "Entry not loaded" : "Opening entry"}>
    {load === "loading" ? <ActivityIndicator color={palette.green} /> : <Text accessibilityRole="alert" style={text.body}>{load === "missing" ? "This entry is not on this device. It may have been deleted." : "This entry could not be loaded. It is still on this device."}</Text>}
    {load === "failed" && <Button title="Try again" onPress={() => setLoad("loading")} />}
  </Page>;
  const { entry, notes, synced } = loaded;
  const close = (changed: boolean) => {
    typed.current = false; setSaved(changed); setEditing(false);
    if (changed) setLoad("loading");
  };
  // Starts over when the entry changed elsewhere and nothing was typed yet.
  if (editing) return <EditEntry key={`${entry.updatedAt} ${synced?.changeId}`} entry={entry} notes={notes} changeId={synced?.changeId} entries={entries} threads={threads} onTyped={value => { typed.current = value; }} onClose={close} />;
  return <ReadEntry entry={entry} notes={notes} conflict={synced?.state === "conflict"} entries={entries} threads={threads} saved={saved} onEdit={() => { setSaved(false); setEditing(true); }} onUpdated={() => { setSaved(true); setLoad("loading"); }} onBack={goBack} />;
}

function ReadEntry({ entry, notes, conflict, entries, threads, saved, onEdit, onUpdated, onBack }: { entry: ArchiveEntry; notes: VoiceNote[]; conflict: boolean; entries: ArchiveEntry[]; threads: ArchiveEntry[]; saved: boolean; onEdit: () => void; onUpdated: () => void; onBack: () => void }) {
  const db = useDatabase();
  const router = useRouter();
  const { email } = useSync();
  const [deleting, setDeleting] = useState(false);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState("");
  async function remove() {
    try { await deleteEntry(db, entry.id); for (const key of [draftKey(entry), updateKey(entry.id)]) void setSetting(db, key, "").catch(() => undefined); void clearDraftFiles(db, filesKey(entry)).catch(() => undefined); onBack(); }
    catch { setDeleting(false); setError("This entry could not be deleted. It is still in your archive."); }
  }
  const progress = entry.progress > 0 && entry.progress < 100 ? ` · ${entry.progress}%` : "";
  const facts = [
    ["Status", entry.extra.unsorted || (entry.kind === "Interest" && entry.status === "Planned") ? "" : `${statusNames[entry.status]}${progress}`],
    ["Started", entry.startDate && fullDate(entry.startDate)], ["Target date", entry.targetDate && fullDate(entry.targetDate)],
    ["Completed", entry.completedDate && entry.completedDate !== entry.date ? fullDate(entry.completedDate) : ""],
    ["Project", entry.project], ["Skills", entry.extra.skills?.join(", ") ?? ""], ["Client", entry.client],
  ].filter(([, value]) => value);
  const { site } = useSite();
  const about = facts.length > 0 && <View style={[base.card, { paddingHorizontal: 16, paddingVertical: 6 }]}>{facts.map(([label, value]) => <View key={label} style={{ flexDirection: "row", gap: 12, paddingVertical: 8 }}><Text style={[text.body, { width: 96 }]}>{label}</Text><Text style={[text.label, { flex: 1, lineHeight: 21 }]}>{value}</Text></View>)}</View>;
  const partOf = threads.filter(thread => entry.extra.threads?.includes(thread.id)).map(thread => <Button key={thread.id} tone="plain" icon="git-commit-outline" title={`Part of “${thread.title}”`} onPress={() => router.push({ pathname: "/thread", params: { id: thread.id } })} />);
  const reflect = entry.kind !== "Reflection" && <Button tone="plain" icon="create-outline" title="Write a reflection about this" onPress={() => router.push({ pathname: "/entry/[id]", params: { id: "new", kind: "Reflection", area: entry.area, about: entry.id } })} />;
  const history = <Section title="History"><View style={base.card}>{entry.history.map((item, i) => <Text key={item.id} style={[text.body, { padding: 12, borderTopWidth: i ? 1 : 0, borderTopColor: palette.line }]}><Text style={text.label}>{shortDate(item.date)}</Text> · <Text style={!isAutomatic(item.text) && { color: palette.ink }}>{item.text}</Text></Text>)}</View></Section>;
  const main = <>
    <Text style={text.body}>{fullDate(entry.date)}</Text>
    {saved && <Text accessibilityRole="alert" style={text.link}>Changes saved.</Text>}
    {conflict && <View accessibilityRole="alert" style={[base.card, { padding: 16, gap: 10 }]}><Text style={text.body}>This entry was also changed on another device. You can choose which version to keep.</Text><Button tone="plain" title="Choose versions" onPress={() => router.push("/sync-review")} /></View>}
    {!!entry.note && <Text selectable style={{ color: palette.ink, fontFamily: serif, fontSize: 20, lineHeight: 31, marginVertical: 6 }}>{entry.note}</Text>}
    <FileList files={notes.filter(note => note.name)} />
    <VoiceList notes={notes.filter(note => !note.name)} />
    {!!entry.extra.transcript && <View style={{ gap: 6, alignItems: "flex-start" }}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: reading }} onPress={() => setReading(!reading)} style={{ minHeight: 44, justifyContent: "center" }}><Text style={text.link}>{reading ? "Hide what was said" : "Read what was said"}</Text></Pressable>
      {reading && <Text selectable style={text.body}>{entry.extra.transcript}</Text>}
    </View>}
    {entry.links.length > 0 && <Links links={entry.links} />}
    {!site && about}
    {entry.extra.unsorted && <Section title="What is this?"><SortInto entry={entry} onSorted={onUpdated} /></Section>}
    {isUnfinished(entry) && entry.kind !== "Reflection" && <AddUpdate entry={entry} onSaved={onUpdated} />}
    {!site && partOf}
    <LinkedEntries id={entry.id} entries={entries} related={entry.related} />
    {!site && reflect}
    {!site && history}
    {!!error && <Text accessibilityRole="alert" style={text.error}>{error}</Text>}
    {deleting
      ? <Confirm question="Delete this entry?" detail={email ? "This also removes its history, voice notes and files, here and on your other devices. It can’t be undone." : "This also removes its history, voice notes and files from this device. It can’t be undone."} action="Delete entry" cancel="Keep it" onConfirm={() => void remove()} onCancel={() => setDeleting(false)} />
      : <Button tone="plain" icon="trash-outline" title="Delete entry" onPress={() => setDeleting(true)} />}
  </>;
  return <Page key="read" backLabel="Back" onBack={onBack} eyebrow={`${entry.extra.milestone ? "Milestone · " : ""}${kindOf(entry)} · ${entry.area}`} title={entry.title} article tabTitle="Entry" bar={<View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
    <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={onBack} style={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 6, paddingRight: 16 }}><Ionicons name="chevron-back" size={19} color={palette.green} /><Text style={text.link}>Back</Text></Pressable>
    <Button tone="plain" icon="create-outline" title="Edit" onPress={onEdit} />
  </View>}>
    {site ? <View style={[wide.columns, { gap: 64 }]}><View style={{ flex: 1, minWidth: 0, maxWidth: 720, gap: 16 }}>{main}</View><View style={{ width: 340, gap: 16 }}>{about}{partOf}{reflect}{history}</View></View> : main}
  </Page>;
}
