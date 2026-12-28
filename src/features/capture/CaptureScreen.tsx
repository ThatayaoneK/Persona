import { useState } from "react";
import { Pressable, Text, TextInput, View, type TextStyle } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAttachments } from "@/components/Attachments";
import { ScheduleFields, StatusFields, WorkFields } from "@/components/EntryFields";
import { LinkedEntries } from "@/components/LinkedEntries";
import { Links } from "@/components/Links";
import { Button, Choices, Confirm, DateField, Page } from "@/components/ui";
import { useVoiceNotes } from "@/components/VoiceNotes";
import type { EntryFields as SavedFields } from "@/features/archive/changes";
import { useDatabase } from "@/features/archive/DatabaseProvider";
import { hasSchedule, kindHints, toFields, type Draft } from "@/features/archive/draft";
import { linkLabel } from "@/features/archive/links";
import { validateEntryDraft } from "@/features/archive/validation";
import { maxTitle, nameFromKept, nameFromWords } from "@/features/capture/naming";
import { useSync } from "@/features/sync/SyncProvider";
import { useArchive } from "@/hooks/useArchive";
import { useBack } from "@/hooks/useBack";
import { useKeptDraft } from "@/hooks/useKeptDraft";
import { fromDateKey, shortDate, toDateKey, todayKey } from "@/lib/dates";
import { newId } from "@/lib/ids";
import { keepStorage } from "@/lib/storage";
import { base, palette, serif, text } from "@/lib/theme";
import { useUnsaved } from "@/lib/unsaved";
import { onWeb } from "@/lib/web";
import { saveEntry } from "@/services/database";
import { entryKinds, noDetails, type EntryKind, type VoiceRecording } from "@/types/entry";

const kindOrder: readonly EntryKind[] = ["Activity", "Achievement", "Learning", "Reflection", "Intention", "Commitment", "Interest"];
const kindNames: Record<EntryKind, string> = {
  Activity: "Something I did", Achievement: "Something I reached", Learning: "Something I learned", Reflection: "Something I noticed",
  Intention: "Something I want to do", Commitment: "A commitment", Interest: "A curiosity",
};
const questions: Partial<Record<EntryKind, string>> = {
  Achievement: "What did you reach?", Reflection: "What did you notice?", Intention: "What would you like to do?", Commitment: "What are you committing to?",
};
const days = ["Today", "Yesterday", "Another day"] as const;
const yesterdayKey = () => { const day = fromDateKey(todayKey()); day.setDate(day.getDate() - 1); return toDateKey(day); };

/** Something that already happened is done. Something ahead, or something to be done over time, is not. */
function startingStatus(kind: EntryKind, date: string): Pick<Draft, "status" | "progress"> {
  const done = kind === "Achievement" || kind === "Reflection" || ((kind === "Activity" || kind === "Learning") && date <= todayKey());
  return done ? { status: "Completed", progress: "100" } : { status: "Planned", progress: "0" };
}
function blankDraft(area: string | undefined, kind: EntryKind, about?: string): Draft {
  const date = todayKey();
  return { ...noDetails, related: about ? [about] : [], link: "", title: "", note: "", area: area === "Work" ? "Work" : "Personal", kind, ...startingStatus(kind, date), date, startDate: "", targetDate: "", completedDate: "" };
}

type Props = { area?: string; kind?: string; month?: string; about?: string; onAnother: () => void };
/** Writing comes first. Everything else about the entry can wait, here or after it is saved. */
export function CaptureScreen({ area, kind: asked, month, about, onAnother }: Props) {
  const db = useDatabase();
  const goBack = useBack();
  const router = useRouter();
  const { email } = useSync();
  const { entries } = useArchive();
  const kind = entryKinds.find(value => value === asked) ?? "Activity";
  const [initial] = useState(() => blankDraft(area, kind, about));
  const [draft, setDraft] = useState(initial);
  const [added, setAdded] = useState<VoiceRecording[]>([]);
  const [recording, setRecording] = useState(false);
  const [linking, setLinking] = useState(false);
  const [otherDay, setOtherDay] = useState(false);
  const [details, setDetails] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [asking, setAsking] = useState(false);
  const [saved, setSaved] = useState<{ id: string; title: string; date: string } | null>(null);
  const change = (next: Partial<Draft>) => { setError(""); setDraft(now => ({ ...now, ...next })); };
  const dirty = !saved && (JSON.stringify(draft) !== JSON.stringify(initial) || added.length > 0 || recording);
  useUnsaved(dirty);
  // The device's own Back button, a reload or a closed app never asks first, so words are kept until they are saved or let go.
  const keptDraft = useKeptDraft(`draft:${asked ?? ""}:${about ?? ""}:${month ?? ""}`, initial, draft, found => {
    setDraft(now => now === initial ? { ...now, ...found } : now);
    if (found.title) setDetails(true);
  });

  const remove = (id: string) => setAdded(now => now.filter(item => item.id !== id));
  const add = (items: VoiceRecording[]) => { setError(""); setAdded(now => [...now, ...items]); };
  const voice = useVoiceNotes({ notes: added.filter(item => !item.name), onAdd: note => add([note]), onRemove: remove, onRecording: setRecording }, "Record");
  const files = useAttachments({ files: added.filter(item => item.name), onAdd: add, onRemove: remove }, { photos: "Photo", files: "File", both: "Photo", bothLabel: "Photo or file" });

  /** Follows the type and the day, until a status is chosen. */
  function place(next: Partial<Pick<Draft, "kind" | "date">>) {
    const usual = startingStatus(draft.kind, draft.date);
    const chosen = draft.status !== usual.status || draft.progress !== usual.progress;
    change(chosen ? next : { ...next, ...startingStatus(next.kind ?? draft.kind, next.date ?? draft.date) });
  }
  const day = otherDay ? "Another day" : draft.date === todayKey() ? "Today" : draft.date === yesterdayKey() ? "Yesterday" : "Another day";
  function pickDay(next: typeof days[number]) {
    setOtherDay(next === "Another day");
    if (next !== "Another day") place({ date: next === "Today" ? todayKey() : yesterdayKey() });
  }
  function named(fields: SavedFields): SavedFields {
    if (fields.title) return fields;
    return fields.note ? { ...fields, ...nameFromWords(fields.note) } : { ...fields, title: nameFromKept(added, fields.links[0] ? linkLabel(fields.links[0]) : "") };
  }
  async function save() {
    const typed = toFields(draft, draft.date);
    if (typeof typed === "string") { setLinking(true); setError(typed); return; }
    const fields = named(typed);
    const problem = validateEntryDraft(fields);
    if (problem) { setDetails(true); setError(problem); return; }
    setSaving(true); setError("");
    const id = newId();
    try {
      await saveEntry(db, { ...fields, id, updatedAt: new Date().toISOString(), history: [], plannedMonths: month && /^\d{4}-\d{2}$/.test(month) ? [month] : [] }, [{ id: newId(), date: todayKey(), text: `Added as ${fields.kind.toLowerCase()} · ${fields.status}` }], { added, removedIds: [] });
      keptDraft.forget();
      keepStorage();
      setSaved({ id, title: fields.title, date: fields.date });
    } catch {
      setError("This entry could not be saved. Your words are still on this screen.");
      setSaving(false);
    }
  }

  if (saved) return <Page key="kept" card backLabel="Back" onBack={goBack} bar={<View style={{ minHeight: 46 }} />} eyebrow="Kept" title={saved.title} tabTitle="Kept">
    <Text style={text.body}>{email ? "Saved privately" : "Saved privately on this device"}, {saved.date === todayKey() ? "today" : `for ${shortDate(saved.date)}`}.</Text>
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 6 }}>
      <Button title="Done" onPress={goBack} />
      <Button tone="plain" icon="add" title="Add another" onPress={onAnother} />
      <Button tone="plain" title="Open it to add details" onPress={() => router.replace({ pathname: "/entry/[id]", params: { id: saved.id } })} />
    </View>
  </Page>;

  const question = questions[kind] ?? "What would you like to remember?";
  const something = !!(draft.note.trim() || draft.title.trim() || draft.link.trim() || draft.links.length || added.length);
  const subject = entries.find(entry => entry.id === about);
  const leave = () => { if (dirty && !asking) setAsking(true); else goBack(); };
  return <Page key="write" ownFocus backLabel="Cancel" onBack={leave} title={question} tabTitle="Capture a moment" bar={<>
    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Cancel" onPress={leave} style={{ minHeight: 44, justifyContent: "center", paddingRight: 16 }}><Text style={text.link}>Cancel</Text></Pressable>
      <Button title={saving ? "Saving…" : "Save"} disabled={!something || saving || recording} onPress={() => void save()} />
    </View>
    {!!error && <Text accessibilityRole="alert" style={text.error}>{error}</Text>}
    {asking && <Confirm question="Leave without saving?" detail="Anything you wrote, recorded or added here will be lost." action="Discard" cancel="Keep writing" onConfirm={() => { keptDraft.forget(); goBack(); }} onCancel={() => setAsking(false)} />}
  </>}>
    {!!subject && <Text style={text.body}>About “{subject.title}”</Text>}
    {keptDraft.restored && <View style={[base.card, { padding: 14, gap: 10, alignItems: "flex-start" }]}><Text accessibilityRole="alert" style={text.body}>These are words you started earlier and did not save.</Text><Button tone="plain" title="Start fresh" onPress={() => { keptDraft.forget(); setDraft(initial); }} /></View>}
    <TextInput accessibilityLabel={question} autoFocus value={draft.note} onChangeText={note => change({ note })} multiline textAlignVertical="top" placeholder="Write as much or as little as you like…" placeholderTextColor={palette.muted} style={[writing(), onWeb({ fieldSizing: "content", outlineStyle: "none" }) as TextStyle]} />
    {voice.list}{files.list}
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      {voice.button}{!recording && <>{files.buttons}{!linking && !draft.links.length && !draft.link && <Button tone="plain" icon="link-outline" title="Link" onPress={() => setLinking(true)} />}</>}
    </View>
    {voice.problem}{files.problem}
    {(linking || !!draft.links.length || !!draft.link) && <Links links={draft.links} typed={draft.link} onChange={change} />}
    <Text style={[text.label, { marginTop: 8 }]}>This is…</Text>
    <Choices label="Record type" values={kindOrder} names={kindNames} selected={draft.kind} onSelect={next => place({ kind: next })} />
    <Text style={[text.label, { marginTop: 8 }]}>When and where</Text>
    <Choices label="Day" values={days} selected={day} onSelect={pickDay} />
    {day === "Another day" && <DateField startOpen={otherDay} label="Date" value={draft.date} onChange={date => place({ date })} />}
    <Choices label="Workspace" values={["Personal", "Work"]} selected={draft.area} onSelect={value => change({ area: value })} />
    <Pressable accessibilityRole="button" accessibilityLabel="More details" accessibilityState={{ expanded: details }} onPress={() => setDetails(!details)} style={{ minHeight: 52, marginTop: 8, borderTopWidth: 1, borderTopColor: palette.line, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
      <Text style={text.link}>More details</Text><Ionicons name={details ? "chevron-up" : "chevron-down"} size={18} color={palette.green} />
    </Pressable>
    {details && <>
      <Text style={text.label}>Title</Text>
      <TextInput accessibilityLabel="Title" value={draft.title} onChangeText={title => change({ title })} maxLength={maxTitle} placeholder={nameFromWords(draft.note).title || "Taken from your first words"} placeholderTextColor={palette.muted} style={base.field} />
      <Text style={text.small}>{draft.kind}: {kindHints[draft.kind]}</Text>
      <StatusFields draft={draft} onChange={change} />
      {(hasSchedule(draft.kind) || !!draft.startDate || !!draft.targetDate) && <ScheduleFields draft={draft} onChange={change} />}
      {(draft.area === "Work" || !!draft.project || !!draft.client) && <WorkFields draft={draft} onChange={change} entries={entries} />}
      <LinkedEntries id="new" entries={entries} related={draft.related} onChange={related => change({ related })} />
    </>}
  </Page>;
}

const writing = (): TextStyle => ({ minHeight: 104, fontFamily: serif, fontSize: 20, lineHeight: 30, color: palette.ink, padding: 0 });
