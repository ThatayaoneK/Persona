import { useRef, useState } from "react";
import { Text, TextInput, View } from "react-native";
import { ArchiveStatus } from "@/components/EntryList";
import { RecordPicker } from "@/components/RecordPicker";
import { Button, Page, Section } from "@/components/ui";
import { useDatabase } from "@/features/archive/DatabaseProvider";
import { updateEntry } from "@/features/entry/updateEntry";
import { usePreferences } from "@/features/preferences/Preferences";
import { canShow, profilePaper } from "@/features/profile/paper";
import { PaperView } from "@/features/profile/PaperView";
import { useArchive } from "@/hooks/useArchive";
import { useBack } from "@/hooks/useBack";
import { todayKey } from "@/lib/dates";
import { newId } from "@/lib/ids";
import { base, palette, text } from "@/lib/theme";
import { useUnsaved } from "@/lib/unsaved";
import { getEntry, saveEntry } from "@/services/database";
import type { ArchiveDatabase } from "@/types/database";
import { noDetails, type ArchiveEntry } from "@/types/entry";

/** One id everywhere, so two devices share one profile. */
const profileId = "profile";
/** What the record is called while it has no headline. */
const unnamed = "Professional profile";
async function change(db: ArchiveDatabase, next: (profile: ArchiveEntry) => Partial<ArchiveEntry>) {
  if (!await getEntry(db, profileId)) await saveEntry(db, { ...noDetails, extra: { profile: true }, id: profileId, title: unnamed, note: "", area: "Work", kind: "Activity", status: "Completed", progress: 100, date: todayKey(), startDate: "", targetDate: "", completedDate: "", updatedAt: new Date().toISOString(), history: [], plannedMonths: [] }, [{ id: newId(), date: todayKey(), text: "Added" }]);
  await updateEntry(db, profileId, next);
}

/** The person at work, in their words, resting on records they chose. */
export default function ProfileRoute() {
  const db = useDatabase();
  const back = useBack();
  const { name } = usePreferences();
  const { entries, profile, loading, error, refresh } = useArchive();
  const [problem, setProblem] = useState("");
  const [editing, setEditing] = useState(false);
  const [picked, setPicked] = useState<ReadonlySet<string> | null>(null);
  const saving = useRef(Promise.resolve());
  const headline = profile && profile.title !== unnamed ? profile.title : "";
  const about = profile?.note ?? "";
  const chosen = picked ?? new Set(profile?.extra.include);
  const possible = entries.filter(canShow);
  const shown = possible.filter(entry => chosen.has(entry.id));
  const groups = [["Achievements", ["Achievement"]], ["Work you did", ["Activity", "Intention", "Commitment"]], ["Learning", ["Learning"]]].map(([title, kinds]) => ({ title: title as string, entries: possible.filter(entry => kinds.includes(entry.kind)) })).filter(group => group.entries.length);
  function choose(next: ReadonlySet<string>) {
    setPicked(next); setProblem("");
    // One after the other, so the last tick is what stays.
    saving.current = saving.current.then(() => change(db, now => ({ extra: { ...now.extra, include: [...next] } }))).then(refresh).catch(() => setProblem("Your choice could not be saved. Please try again."));
  }
  return <Page backLabel="Back to Work" onBack={back} eyebrow="Work" title="Professional profile" intro="Who you are at work, resting on records you choose. It stays private until you make a PDF and give it to someone. Personal entries are never part of it.">
    <ArchiveStatus loading={loading} error={error} retry={() => void refresh()} />
    {!loading && !error && <>
      {editing ? <Words headline={headline} about={about} onCancel={() => setEditing(false)} onSave={async (title, note) => { await change(db, () => ({ title: title || unnamed, note })); await refresh(); setEditing(false); }} />
        : <View style={[base.card, { padding: 18, gap: 10 }]}>
          <Text style={text.heading}>{headline || "In your own words"}</Text>
          <Text style={text.body}>{about || (headline ? "Add a few lines about your work." : "Add a headline and a few lines about your work.")}</Text>
          {!name && <Text style={text.small}>Your name comes from Settings, where it is empty now.</Text>}
          <View style={{ flexDirection: "row" }}><Button tone="plain" icon="create-outline" title={headline || about ? "Edit your words" : "Write it"} onPress={() => setEditing(true)} /></View>
        </View>}
      <Section title="Records to show">
        {groups.length ? <RecordPicker groups={groups} chosen={chosen} onChange={choose} /> : <Text style={text.body}>Finished Work entries can be shown here. You have none yet.</Text>}
        {possible.length > 0 && <Text style={text.small}>Skills come from the records you tick. Add them to an entry under More details.</Text>}
      </Section>
      {!!problem && <Text accessibilityRole="alert" style={text.error}>{problem}</Text>}
      {(shown.length > 0 || !!headline || !!about) && <PaperView make={options => profilePaper({ name, headline, about }, shown, options)} />}
    </>}
  </Page>;
}
function Words({ headline: was, about: wrote, onSave, onCancel }: { headline: string; about: string; onSave: (headline: string, about: string) => Promise<void>; onCancel: () => void }) {
  const [headline, setHeadline] = useState(was);
  const [about, setAbout] = useState(wrote);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  useUnsaved(headline !== was || about !== wrote);
  async function save() {
    setSaving(true); setError("");
    try { await onSave(headline.trim(), about.trim()); }
    catch { setError("That could not be saved. Your words are still here."); setSaving(false); }
  }
  return <View style={[base.card, { padding: 16, gap: 10 }]}>
    <Text style={text.label}>Headline</Text>
    <TextInput accessibilityLabel="Headline" autoFocus value={headline} onChangeText={setHeadline} maxLength={200} placeholder="What you do, in a line" placeholderTextColor={palette.muted} style={base.field} />
    <Text style={text.label}>About your work</Text>
    <TextInput accessibilityLabel="About your work" value={about} onChangeText={setAbout} multiline textAlignVertical="top" placeholder="Optional" placeholderTextColor={palette.muted} style={[base.field, { minHeight: 120, paddingVertical: 12 }]} />
    {!!error && <Text accessibilityRole="alert" style={text.error}>{error}</Text>}
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}><Button title="Save" disabled={saving} onPress={() => void save()} /><Button tone="plain" title="Cancel" onPress={onCancel} /></View>
  </View>;
}
