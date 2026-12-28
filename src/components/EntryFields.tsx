import { Text, TextInput, View } from "react-native";
import { Button, Choices, DateField } from "@/components/ui";
import { withProgress, withStatus, type Draft } from "@/features/archive/draft";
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
    <Text style={text.label}>Progress percentage</Text>
    <TextInput accessibilityLabel="Progress percentage" value={draft.progress} onChangeText={value => onChange(withProgress(draft, value))} keyboardType="number-pad" inputMode="numeric" style={base.field} />
  </>;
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
