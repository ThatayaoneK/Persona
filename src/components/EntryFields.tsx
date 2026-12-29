import { useState } from "react";
import { Text, TextInput, View } from "react-native";
import { Button, Choices, DateField } from "@/components/ui";
import { isFinishedOnADay, withProgress, withStatus, type Draft } from "@/features/archive/draft";
import { namesUsed } from "@/features/archive/filters";
import { base, palette, text } from "@/lib/theme";
import { entryStatuses, statusNames, type ArchiveEntry } from "@/types/entry";

type Props = { draft: Draft; onChange: (next: Partial<Draft>) => void };

export function ScheduleFields({ draft, onChange }: Props) {
  return <>
    <DateField optional label="Start date" value={draft.startDate} onChange={startDate => onChange({ startDate })} />
    <DateField optional label="Target date" value={draft.targetDate} onChange={targetDate => onChange({ targetDate })} />
  </>;
}
export function WorkFields({ draft, onChange, entries }: Props & { entries: ArchiveEntry[] }) {
  return <>
    <NameField label="Project" value={draft.project} used={namesUsed(entries, "project")} onChange={project => onChange({ project })} />
    <NameField label="Client" value={draft.client} used={namesUsed(entries, "client")} onChange={client => onChange({ client })} />
  </>;
}
export function StatusFields({ draft, onChange }: Props) {
  return <>
    <Text style={text.label}>Status</Text>
    <Choices label="Status" values={entryStatuses} names={statusNames} selected={draft.status} onSelect={status => onChange(withStatus(draft, status))} />
    {isFinishedOnADay(draft) && <DateField optional label="Completed on" value={draft.completedDate} onChange={completedDate => onChange({ completedDate })} />}
    <Text style={text.label}>Progress percentage</Text>
    <TextInput accessibilityLabel="Progress percentage" value={draft.progress} onChangeText={value => onChange(withProgress(draft, value))} keyboardType="number-pad" inputMode="numeric" style={base.field} />
  </>;
}

/** Skills in the person's own words, one at a time, with the ones used before to pick from. */
export function SkillsField({ skills, used, onChange }: { skills: string[]; used: string[]; onChange: (skills: string[]) => void }) {
  const [typed, setTyped] = useState("");
  const has = (name: string) => skills.some(item => item.toLowerCase() === name.toLowerCase());
  const words = typed.trim();
  const add = (name: string) => { if (name && !has(name)) onChange([...skills, name]); setTyped(""); };
  const matches = used.filter(name => !has(name) && name.toLowerCase().includes(words.toLowerCase())).slice(0, 5);
  return <View style={{ gap: 8 }}>
    <Text style={text.label}>Skills</Text>
    {skills.length > 0 && <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{skills.map(name => <Button key={name} tone="plain" icon="close" title={name} label={`Remove skill ${name}`} onPress={() => onChange(skills.filter(item => item !== name))} />)}</View>}
    {skills.length < 20 && <View style={{ flexDirection: "row", gap: 8 }}>
      <TextInput accessibilityLabel="Add a skill" value={typed} onChangeText={setTyped} onSubmitEditing={() => add(words)} submitBehavior="submit" maxLength={60} placeholder="Something you practised or learned" placeholderTextColor={palette.muted} style={[base.field, { flex: 1, minWidth: 0 }]} />
      <Button tone="plain" title="Add" label="Add skill" disabled={!words} onPress={() => add(words)} />
    </View>}
    {matches.length > 0 && <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{matches.map(name => <Button key={name} tone="plain" title={name} label={`Add skill ${name}`} onPress={() => add(name)} />)}</View>}
  </View>;
}
/** A free name, with the ones used before to pick from, so one project is not written two ways. */
function NameField({ label, value, used, onChange }: { label: string; value: string; used: string[]; onChange: (value: string) => void }) {
  const typed = value.trim().toLowerCase();
  const matches = used.filter(name => name !== value && name.toLowerCase().includes(typed)).slice(0, 5);
  return <View style={{ gap: 8 }}>
    <Text style={text.label}>{label}</Text>
    <TextInput accessibilityLabel={label} value={value} onChangeText={onChange} maxLength={100} placeholder="Optional" placeholderTextColor={palette.muted} style={base.field} />
    {matches.length > 0 && <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{matches.map(name => <Button key={name} tone="plain" title={name} onPress={() => onChange(name)} />)}</View>}
  </View>;
}
