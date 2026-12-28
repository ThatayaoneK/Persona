import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { ArchiveStatus, EntryList } from "@/components/EntryList";
import { Page, Section } from "@/components/ui";
import { growthMap, stages, type Skill, type Stage } from "@/features/growth/growth";
import { useArchive } from "@/hooks/useArchive";
import { useBack } from "@/hooks/useBack";
import { base, palette, text } from "@/lib/theme";

const names: Record<Stage, { title: string; detail: string }> = {
  curious: { title: "Curious about", detail: "Things you noted an interest in or would like to do." },
  learning: { title: "Learning", detail: "Things you are learning, or have begun." },
  shown: { title: "Shown in what you did", detail: "Skills behind something you finished or reached." },
};
/** Interests, learning and what was done, side by side. It has no levels, scores or targets. */
export default function GrowthRoute() {
  const back = useBack();
  const { entries, files, loading, error, refresh } = useArchive();
  const [open, setOpen] = useState("");
  const map = growthMap(entries);
  return <Page backLabel="Back" onBack={back} eyebrow="Your archive" title="Growth map" intro="What you are curious about, what you are learning, and what you have done, drawn from the skills you add to entries. It describes your archive and does not grade it.">
    <ArchiveStatus loading={loading} error={error} retry={() => void refresh()} />
    {!loading && !error && (map.length ? stages.filter(stage => map.some(skill => skill.stage === stage)).map(stage => <Section key={stage} title={names[stage].title}>
      <Text style={text.body}>{names[stage].detail}</Text>
      {map.filter(skill => skill.stage === stage).map(skill => <SkillRow key={skill.name} skill={skill} open={open === skill.name} onToggle={() => setOpen(now => now === skill.name ? "" : skill.name)} files={files} />)}
    </Section>) : <View style={[base.card, { padding: 20, gap: 12 }]}><Text style={text.heading}>Nothing here yet</Text><Text style={text.body}>Open any entry, choose Edit, and add a skill under More details. It can be anything: a language, baking, listening well.</Text></View>)}
  </Page>;
}
function SkillRow({ skill, open, onToggle, files }: { skill: Skill; open: boolean; onToggle: () => void; files: Parameters<typeof EntryList>[0]["files"] }) {
  const count = `${skill.entries.length} ${skill.entries.length === 1 ? "entry" : "entries"}`;
  return <View style={{ gap: 8 }}>
    <Pressable accessibilityRole="button" accessibilityLabel={`${skill.name}. ${count}`} accessibilityState={{ expanded: open }} onPress={onToggle} style={[base.card, { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, minHeight: 56 }]}>
      <Text style={[text.label, { flex: 1 }]}>{skill.name}</Text><Text style={text.small}>{count}</Text><Ionicons name={open ? "chevron-up" : "chevron-down"} size={16} color={palette.muted} />
    </Pressable>
    {open && <EntryList files={files} entries={skill.entries} empty="" />}
  </View>;
}
