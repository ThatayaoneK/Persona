import { useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { useRouter } from "expo-router";
import { Button, IconButton } from "@/components/ui";
import { filterEntries, noFilters } from "@/features/archive/filters";
import { shortDate } from "@/lib/dates";
import { base, palette, text } from "@/lib/theme";
import { kindNames, type ArchiveEntry } from "@/types/entry";

const detail = (entry: ArchiveEntry) => `${entry.area} · ${kindNames[entry.kind]} · ${shortDate(entry.date)}`;
/** What this entry is about, and what was written about it, such as a reflection on an activity. */
export function LinkedEntries({ id, entries, related, onChange }: { id: string; entries: ArchiveEntry[]; related: string[]; onChange?: (related: string[]) => void }) {
  const router = useRouter();
  const [choosing, setChoosing] = useState(false);
  const [query, setQuery] = useState("");
  const others = entries.filter(entry => entry.id !== id);
  const linked = others.filter(entry => related.includes(entry.id));
  const from = others.filter(entry => entry.related.includes(id) && !related.includes(entry.id));
  const found = filterEntries(others.filter(entry => !related.includes(entry.id)), { ...noFilters, query }).slice(0, 6);
  const open = (entry: ArchiveEntry) => router.push({ pathname: "/entry/[id]", params: { id: entry.id } });
  if (!others.length || (!onChange && !linked.length && !from.length)) return null;
  return <View style={{ gap: 10 }}>
    <Text style={text.label}>Linked entries</Text>
    {[...linked, ...from].map(entry => <View key={entry.id} style={[base.card, { flexDirection: "row", alignItems: "center", gap: 12, padding: 10, borderRadius: 14 }]}>
      <Pressable accessibilityRole="link" accessibilityLabel={`Open ${entry.title}`} onPress={() => open(entry)} style={{ flex: 1, minWidth: 0, minHeight: 44, justifyContent: "center" }}><Text numberOfLines={2} style={text.link}>{entry.title}</Text><Text style={text.small}>{detail(entry)}</Text></Pressable>
      {onChange && related.includes(entry.id) && <IconButton icon="close" label={`Unlink ${entry.title}`} onPress={() => onChange(related.filter(item => item !== entry.id))} />}
    </View>)}
    {!onChange ? null : choosing ? <View style={[base.card, { padding: 12, gap: 8 }]}>
      <TextInput accessibilityLabel="Find an entry to link" value={query} onChangeText={setQuery} placeholder="Search your archive" placeholderTextColor={palette.muted} style={base.field} />
      {found.map(entry => <Pressable key={entry.id} accessibilityRole="button" accessibilityLabel={`Link ${entry.title}`} onPress={() => { onChange([...related, entry.id]); setChoosing(false); setQuery(""); }} style={{ minHeight: 44, justifyContent: "center" }}><Text numberOfLines={2} style={{ color: palette.ink, fontWeight: "600" }}>{entry.title}</Text><Text style={text.small}>{detail(entry)}</Text></Pressable>)}
      {!found.length && <Text style={text.body}>No entries found.</Text>}
      <Button tone="plain" title="Cancel linking" onPress={() => { setChoosing(false); setQuery(""); }} />
    </View> : related.length < 50 && <Button tone="plain" icon="link-outline" title="Link an entry" onPress={() => setChoosing(true)} />}
  </View>;
}
