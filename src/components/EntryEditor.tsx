import { useState, type ReactNode, type RefObject } from "react";
import { Pressable, Text, TextInput, View, type TextStyle } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useAttachments } from "@/components/Attachments";
import { ScheduleFields, SkillsField, StatusFields, WorkFields } from "@/components/EntryFields";
import { LinkedEntries } from "@/components/LinkedEntries";
import { Links } from "@/components/Links";
import { site as wide } from "@/components/Site";
import { Button, CheckRow, Choices, DateField, ToggleRow } from "@/components/ui";
import { useVoiceNotes } from "@/components/VoiceNotes";
import { skillsUsed } from "@/features/growth/growth";
import { hasSchedule, kindHints, type Draft } from "@/features/archive/draft";
import { useSite } from "@/hooks/useSite";
import { fromDateKey, toDateKey, todayKey } from "@/lib/dates";
import { base, palette, serif, text } from "@/lib/theme";
import { onWeb } from "@/lib/web";
import { entryKinds, kindNames, type ArchiveEntry, type VoiceNote, type VoiceRecording } from "@/types/entry";

const days = ["Today", "Yesterday", "Another day"] as const;
const yesterdayKey = () => { const day = fromDateKey(todayKey()); day.setDate(day.getDate() - 1); return toDateKey(day); };

const types = [...entryKinds, "Unsorted"] as const;
const typeNames = { ...kindNames, Unsorted: "Not sure yet" };

type Props = {
  id: string; draft: Draft; entries: ArchiveEntry[]; threads: ArchiveEntry[]; onChange: (next: Partial<Draft>) => void;
  /** For the type and the day, which a new entry's status follows. */
  onPlace: (next: Partial<Pick<Draft, "kind" | "date" | "extra">>) => void;
  kept: (VoiceNote | VoiceRecording)[]; onAdd: (items: VoiceRecording[]) => void; onRemove: (id: string) => void; recording: boolean; onRecording: (active: boolean) => void;
  /** Where recordings are kept until the entry is saved, and whether they may go. */
  keptAs: string; letGo: RefObject<boolean>;
  /** What was said in the recordings. */
  spoken?: ReactNode;
  /** Names the writing box. */
  question: string; autoFocus?: boolean;
  /** The title is suggested from the words when this is set, and waits under More details. */
  suggestedTitle?: string; maxTitle: number;
  details: boolean; onDetails: (open: boolean) => void;
};
/** Writing an entry, new or old. Writing comes first, and what is rarely needed waits under More details. */
export function EntryEditor({ id, draft, entries, threads, onChange, onPlace, kept, onAdd, onRemove, recording, onRecording, keptAs, letGo, spoken, question, autoFocus, suggestedTitle, maxTitle, details, onDetails }: Props) {
  const [linking, setLinking] = useState(false);
  const [otherDay, setOtherDay] = useState(false);
  const voice = useVoiceNotes({ notes: kept.filter(item => !item.name), onAdd: note => onAdd([note]), onRemove, onRecording, draft: keptAs, letGo });
  const files = useAttachments({ files: kept.filter(item => item.name), onAdd, onRemove });
  const day = otherDay ? "Another day" : draft.date === todayKey() ? "Today" : draft.date === yesterdayKey() ? "Yesterday" : "Another day";
  function pickDay(next: typeof days[number]) {
    setOtherDay(next === "Another day");
    if (next !== "Another day") onPlace({ date: next === "Today" ? todayKey() : yesterdayKey() });
  }
  function pickType(type: typeof types[number]) {
    const { unsorted: _unsorted, ...extra } = draft.extra;
    onPlace(type === "Unsorted" ? { kind: "Activity", extra: { ...extra, unsorted: true } } : { kind: type, extra });
  }
  const { site } = useSite();
  const isNew = suggestedTitle !== undefined;
  const showLinks = linking || !!draft.links.length || !!draft.link;
  const title = <>
    <Text style={text.label}>Title</Text>
    <TextInput accessibilityLabel="Title" value={draft.title} onChangeText={value => onChange({ title: value })} maxLength={maxTitle} placeholder={isNew ? suggestedTitle || "Taken from your first words" : "Give this moment a name"} placeholderTextColor={palette.muted} style={base.field} />
  </>;
  const words = <>
    {!isNew && title}
    <TextInput accessibilityLabel={question} autoFocus={autoFocus} value={draft.note} onChangeText={note => onChange({ note })} multiline textAlignVertical="top" placeholder="Write as much or as little as you like…" placeholderTextColor={palette.muted} style={[writing(), site && { minHeight: 300 }, onWeb({ fieldSizing: "content", outlineStyle: "none" }) as TextStyle]} />
    {voice.list}{spoken}{files.list}
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      {voice.button}{!recording && <>{files.buttons}{!showLinks && <Button tone="plain" icon="link-outline" title="Link" onPress={() => setLinking(true)} />}</>}
    </View>
    {voice.problem}{files.problem}
    {showLinks && <Links links={draft.links} typed={draft.link} onChange={onChange} />}
  </>;
  const place = <>
    <Text style={[text.label, { marginTop: 8 }]}>This is…</Text>
    <Choices label="Record type" values={types} names={typeNames} selected={draft.extra.unsorted ? "Unsorted" : draft.kind} onSelect={pickType} />
    {draft.extra.unsorted && <Text accessibilityLiveRegion="polite" style={text.small}>It is kept as it is. You can choose a type whenever you like, or never.</Text>}
    <Text style={[text.label, { marginTop: 8 }]}>When and where</Text>
    <Choices label="Day" values={days} selected={day} onSelect={pickDay} />
    {day === "Another day" && <DateField startOpen={otherDay} label="Date" value={draft.date} onChange={date => onPlace({ date })} />}
    {draft.kind === "Achievement" && draft.date > todayKey() && <View accessibilityLiveRegion="polite" style={[base.card, { padding: 14, gap: 10, alignItems: "flex-start" }]}>
      <Text style={text.body}>This day is still ahead. Is it something you want to do?</Text>
      <Button tone="plain" title="Yes, make it something I want to do" onPress={() => onPlace({ kind: "Intention" })} />
    </View>}
    <Choices label="Workspace" values={["Personal", "Work"]} selected={draft.area} onSelect={value => onChange({ area: value })} />
    <Pressable accessibilityRole="button" accessibilityLabel="More details" accessibilityState={{ expanded: details }} onPress={() => onDetails(!details)} style={{ minHeight: 52, marginTop: 8, borderTopWidth: 1, borderTopColor: palette.line, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
      <Text style={text.link}>More details</Text><Ionicons name={details ? "chevron-up" : "chevron-down"} size={18} color={palette.green} />
    </Pressable>
    {details && <>
      {isNew && title}
      {!draft.extra.unsorted && <><Text style={text.small}>{kindHints[draft.kind]}</Text><StatusFields draft={draft} onChange={onChange} /></>}
      {((hasSchedule(draft.kind) && !draft.extra.unsorted) || !!draft.startDate || !!draft.targetDate) && <ScheduleFields draft={draft} onChange={onChange} />}
      {(draft.area === "Work" || !!draft.project || !!draft.client) && <WorkFields draft={draft} onChange={onChange} entries={entries} />}
      <View style={[base.card, { paddingHorizontal: 16 }]}>
        <ToggleRow title="A milestone" detail="A moment that mattered to you, big or small." value={!!draft.extra.milestone} onChange={on => onChange({ extra: { ...draft.extra, milestone: on || undefined } })} />
        {!isNew && <ToggleRow title="Can come back as a memory" detail="Persona sometimes shows an earlier moment on Overview." value={!draft.extra.quiet} onChange={on => onChange({ extra: { ...draft.extra, quiet: on ? undefined : true } })} />}
        {threads.map(thread => <CheckRow key={thread.id} title={thread.title} detail="Life thread" checked={!!draft.extra.threads?.includes(thread.id)} onChange={on => onChange({ extra: { ...draft.extra, threads: on ? [...draft.extra.threads ?? [], thread.id] : draft.extra.threads?.filter(item => item !== thread.id) } })} />)}
      </View>
      <SkillsField skills={draft.extra.skills ?? []} used={skillsUsed(entries)} onChange={skills => onChange({ extra: { ...draft.extra, skills } })} />
      <LinkedEntries id={id} entries={entries} related={draft.related} onChange={related => onChange({ related })} />
    </>}
  </>;
  // On a wide page the words have the room, and what describes them stands beside.
  return site ? <View style={[wide.columns, { gap: 56 }]}><View style={{ flex: 1, minWidth: 0, gap: 14 }}>{words}</View><View style={[base.card, { width: 400, padding: 22, paddingTop: 12, gap: 14 }]}>{place}</View></View> : <>{words}{place}</>;
}
const writing = (): TextStyle => ({ minHeight: 104, fontFamily: serif, fontSize: 20, lineHeight: 30, color: palette.ink, padding: 0 });
