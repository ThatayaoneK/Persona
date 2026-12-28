import { Text, View } from "react-native";
import { Button, CheckRow } from "@/components/ui";
import { shortDate } from "@/lib/dates";
import { base, text } from "@/lib/theme";
import { kindNames, statusNames, type ArchiveEntry } from "@/types/entry";

/** Nothing leaves the archive unless it is ticked here, so lists always start empty. */
export function RecordPicker({ groups, chosen, onChange }: { groups: { title: string; entries: ArchiveEntry[] }[]; chosen: ReadonlySet<string>; onChange: (chosen: ReadonlySet<string>) => void }) {
  const set = (ids: string[], on: boolean) => { const next = new Set(chosen); for (const id of ids) if (on) next.add(id); else next.delete(id); onChange(next); };
  return <>{groups.map(group => {
    const ids = group.entries.map(entry => entry.id);
    const all = ids.every(id => chosen.has(id));
    return <View key={group.title} style={[base.card, { padding: 14, gap: 4 }]}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}><Text accessibilityRole="header" style={[text.label, { flex: 1 }]}>{group.title}</Text><Button tone="plain" title={all ? "Clear" : "Select all"} onPress={() => set(ids, !all)} /></View>
      {group.entries.map(entry => <CheckRow key={entry.id} title={entry.title} detail={`${kindNames[entry.kind]} · ${statusNames[entry.status]} · ${shortDate(entry.date)}`} checked={chosen.has(entry.id)} onChange={on => set([entry.id], on)} />)}
    </View>;
  })}</>;
}
